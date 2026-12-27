// 別のファイルの図形を指す <use>（アイコンを並べた SVG など）を確かめる。
// 保存したファイルからは別のファイルの図形を表示できないので、使っている図形だけを中に写す
import assert from "node:assert/strict";
import { test } from "node:test";
import { h, savePage } from "./fake-dom.mjs";

const SVG = "http://www.w3.org/2000/svg";
const s = (...args) => Object.assign(h(...args), { namespaceURI: SVG });
const url = "https://example.com/icons.svg";

/** body を保存し、保存した <body> の中身を返す。sprite は、icons.svg を読んだ結果の <svg> */
async function save(sprite, body, options = {}) {
  const find = (el, id) => [el, ...el.querySelectorAll("*")].find((e) => e.getAttribute("id") === id) ?? null;
  class DOMParser {
    parseFromString = () => ({ getElementById: (id) => find(sprite, id) });
  }
  const page = { documentElement: h("html", {}, h("head"), h("body", {}, body)) };
  const html = await savePage(page, { resources: { [url]: "<svg/>" }, globals: { DOMParser }, ...options });
  return html.match(/<body>([\s\S]*)<\/body>/)[1];
}

test("指している図形を <use> の前に写し、そちらを指す。使っていない図形は写さない", async () => {
  const sprite = s("svg", {}, s("symbol", { id: "home", viewBox: "0 0 24 24" }, s("path", { d: "M1 1h2" })), s("symbol", { id: "mail" }));
  const expected =
    '<svg><defs><symbol id="save-page-html-1-home" viewBox="0 0 24 24"><path d="M1 1h2"></path></symbol></defs><use href="#save-page-html-1-home"></use></svg>';
  assert.equal(await save(sprite, h("svg", {}, h("use", { href: "/icons.svg#home" }))), expected);
  assert.equal(await save(sprite, h("svg", {}, h("use", { "xlink:href": "../icons.svg#home" }))), expected);
});

test("図形が使うグラデーションやほかの図形も、一緒に写す", async () => {
  const sprite = s(
    "svg",
    {},
    s("linearGradient", { id: "g" }),
    s("path", { id: "p" }),
    s("symbol", { id: "home" }, s("path", { fill: "url(#g)" }), s("use", { "xlink:href": "#p" })),
  );
  const html = await save(sprite, h("svg", {}, h("use", { href: "/icons.svg#home" })));
  assert.match(html, /<path fill="url\(#save-page-html-1-g\)"><\/path><use xlink:href="#save-page-html-1-p">/);
  assert.match(html, /<linearGradient id="save-page-html-1-g">/);
  assert.match(html, /<path id="save-page-html-1-p">/);
});

test("スクリプト、on* の属性、<style>、SVG でない要素は写さない", async () => {
  const sprite = s("svg", {}, s("symbol", { id: "home", onload: "a()" }, s("script", {}, "b()"), s("style", {}, "p{}"), h("xmp", {}, "c"), s("path")));
  const html = await save(sprite, h("svg", {}, h("use", { href: "/icons.svg#home" })));
  assert.match(html, /<symbol id="save-page-html-1-home"><path><\/path><\/symbol>/);
});

test("読めないファイルとない図形は、絶対 URL のままにする。同じページの図形は変えない", async () => {
  const use = (href) => h("svg", {}, h("use", { href }));
  assert.equal(await save(s("svg"), use("/icons.svg#none")), `<svg><use href="${url}#none"></use></svg>`);
  assert.equal(await save(s("svg"), use("/icons.svg#home"), { resources: {} }), `<svg><use href="${url}#home"></use></svg>`);
  assert.equal(await save(s("svg"), use("#local")), '<svg><use href="#local"></use></svg>');
});
