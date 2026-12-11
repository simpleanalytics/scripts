const { expect } = require("chai");
const { createDOM } = require("./helpers/dom");

describe("pageview query", function () {
  it("keeps accepting numeric manual paths and path-overwriter results", function () {
    const dom = createDOM({ settings: { autoCollect: false } });
    dom.window.sa_pageview(123);
    expect(new URL(dom.sent[0].url).searchParams.get("path")).to.equal("123");
    dom.window.close();

    const rewritten = createDOM({
      settings: { autoCollect: false, pathOverwriter: "rewrite" },
      beforeRun(context) {
        context.rewrite = () => 456;
      },
    });
    rewritten.window.sa_pageview("/product?product-id=1");
    expect(new URL(rewritten.sent[0].url).searchParams.get("path")).to.equal(
      "456"
    );
    rewritten.window.close();
  });

  it("keeps ignore-pages active for manual query paths", function () {
    const dom = createDOM({
      settings: { autoCollect: false, ignorePages: "/product" },
    });
    dom.window.sa_pageview("/product?product-id=1");
    expect(dom.sent).to.deep.equal([]);
    dom.window.close();
  });

  it("keeps the hash route when stripping a manual query", function () {
    const dom = createDOM({
      url: "https://example.com/#/deep",
      settings: { autoCollect: false, mode: "hash" },
    });
    dom.window.sa_pageview("/product?product-id=1");
    const url = new URL(dom.sent[0].url);
    expect(url.searchParams.get("path")).to.equal("/product#/deep");
    dom.window.close();
  });

  it("keeps manual pageviews that differ only in their query", function () {
    const dom = createDOM({ settings: { autoCollect: false } });
    dom.window.sa_pageview("/product?product-id=1");
    dom.window.sa_pageview("/product?product-id=2");
    dom.window.sa_pageview("/product?product-id=2");
    const paths = dom.sent
      .filter((request) => request.type === "image")
      .map((request) => new URL(request.url).searchParams.get("path"));
    expect(paths).to.deep.equal(["/product", "/product"]);
    dom.window.close();
  });

  it("passes manual paths without the query to the path overwriter", function () {
    const paths = [];
    const dom = createDOM({
      settings: { autoCollect: false, pathOverwriter: "rewrite" },
      beforeRun(context) {
        context.rewrite = ({ path }) => {
          paths.push(path);
          return path === "/product" ? "/rewritten" : path;
        };
      },
    });
    dom.window.sa_pageview("/product?product-id=1");
    expect(paths[0]).to.equal("/product");
    const url = new URL(dom.sent[0].url);
    expect(url.searchParams.get("path")).to.equal("/rewritten");
    dom.window.close();
  });

  it("sends query params from manual path", function (done) {
    const dom = createDOM({
      settings: { autoCollect: false, allowParams: "foo" },
    });

    dom.window.sa_pageview("/manual?foo=bar");

    setTimeout(() => {
      const req = dom.sent.find(
        (r) => r.type === "image" && /path=%2Fmanual/.test(r.url)
      );
      expect(req, "pageview request").to.exist;
      const url = new URL(req.url);
      expect(url.searchParams.get("query")).to.equal("foo=bar");
      done();
    }, 10);
  });

  it("matches allowed params case insensitively", function (done) {
    const dom = createDOM({
      settings: { autoCollect: false, allowParams: "foo" },
    });

    dom.window.sa_pageview("/manual?FOO=bar");

    setTimeout(() => {
      const req = dom.sent.find(
        (r) => r.type === "image" && /path=%2Fmanual/.test(r.url)
      );
      expect(req, "pageview request").to.exist;
      const url = new URL(req.url);
      expect(url.searchParams.get("query")).to.equal("FOO=bar");
      done();
    }, 10);
  });

  it("sends non-empty parameter names without their values", function (done) {
    const dom = createDOM({
      settings: { autoCollect: false },
    });

    dom.window.sa_pageview("/manual?gclid=secret&foo=another&empty=&flag");

    setTimeout(() => {
      const req = dom.sent.find(
        (r) => r.type === "image" && /path=%2Fmanual/.test(r.url)
      );
      expect(req, "pageview request").to.exist;
      const url = new URL(req.url);
      expect(url.searchParams.get("k")).to.equal("gclid,foo");
      expect(req.url).not.to.include("secret");
      expect(req.url).not.to.include("another");
      done();
    }, 10);
  });

  it("sends the googsrc value like UTM codes, also with strictUtm", function () {
    const query = (settings) => {
      const dom = createDOM({ settings: { autoCollect: false, ...settings } });
      dom.window.sa_pageview("/manual?googsrc=ai-uk&utm_source=news&foo=bar");
      const url = new URL(dom.sent[0].url);
      dom.window.close();
      return url.searchParams.get("query");
    };

    expect(query({})).to.equal("googsrc=ai-uk&utm_source=news");
    expect(query({ strictUtm: true })).to.equal(
      "googsrc=ai-uk&utm_source=news"
    );
    expect(query({ ignoreMetrics: "utm" })).to.equal(null);
    expect(query({ ignoreMetrics: "referrer" })).to.equal(null);
  });

  it("allows parameter name collection to be ignored", function (done) {
    const dom = createDOM({
      settings: { autoCollect: false, ignoreMetrics: "querykeys" },
    });

    dom.window.sa_pageview("/manual?gclid=secret");

    setTimeout(() => {
      const req = dom.sent.find(
        (r) => r.type === "image" && /path=%2Fmanual/.test(r.url)
      );
      expect(req, "pageview request").to.exist;
      const url = new URL(req.url);
      expect(url.searchParams.has("k")).to.equal(false);
      done();
    }, 10);
  });
});
