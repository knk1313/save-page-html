// 文字の範囲ごとに分かれたフォントのうち、ページで使っているものだけを埋め込むことを確かめる
import assert from "node:assert/strict";
import { test } from "node:test";
import { h, savePage } from "./fake-dom.mjs";

const face = (file, range = "") => `@font-face { font-family: "F"; src: url(${file}.woff2) format("woff2"); ${range && `unicode-range: ${range};`} }`;
const CSS = [
  face("whole"),
  face("latin", "U+0000-00FF, U+0131"),
  face("hiragana", "U+304?"),
  face("kanji", "U+6f22, U+5b57"),
  face("arrow", "U+2192, U+2190-2191"),
  face("emoji", "U+1F600-1F64F"),
  "body { background: url(bg.png) }",
].join("\n");

/** ページを保存し、取りにいった素材の名前と、保存したファイルを返す */
async function save({ body = [], fonts = [], css = CSS }) {
  const requests = [];
  const html = await savePage(
    { documentElement: h("html", {}, h("head", {}, h("style", {}, css)), h("body", {}, ...body)), fonts },
    { requests },
  );
  return { html, names: requests.map((url) => url.split("/").pop().split(".")[0]).sort() };
}

test("ページにある文字の範囲のフォントと、範囲の指定がないフォントだけを取る", async () => {
  const { html, names } = await save({ body: [h("p", {}, "あ漢")] });
  assert.deepEqual(names, ["bg", "hiragana", "kanji", "whole"]);
  assert.match(html, /url\("https:\/\/example\.com\/dir\/emoji\.woff2"\) format/); // 使っていないものも、URL は残す
});

test("属性、入力欄の値、Shadow DOM、iframe の中の文字も見る", async () => {
  assert.ok((await save({ body: [h("input", { placeholder: "字" })] })).names.includes("kanji"));
  assert.ok((await save({ body: [Object.assign(h("textarea", {}), { value: "😀" })] })).names.includes("emoji"));
  const host = Object.assign(h("x-card", {}), { shadowRoot: { mode: "open", childNodes: [h("p", {}, "漢")] } });
  assert.ok((await save({ body: [host] })).names.includes("kanji"));
  const frame = Object.assign(h("iframe", {}), {
    contentDocument: { baseURI: "https://example.com/", documentElement: h("html", {}, h("body", {}, "漢")) },
  });
  assert.ok((await save({ body: [frame] })).names.includes("kanji"));
});

test("CSS で足した文字のように、ページの文字にはなくても、ブラウザが読み込み済みの範囲のフォントは取る", async () => {
  const fonts = [
    { status: "loaded", unicodeRange: "U+2190-2192" }, // 書き方が違っても、同じ範囲
    { status: "unloaded", unicodeRange: "U+1F600-1F64F" },
  ];
  assert.deepEqual((await save({ fonts })).names, ["arrow", "bg", "whole"]);
});

test("範囲を読めないフォントは、これまでどおり取る", async () => {
  assert.deepEqual((await save({ css: face("odd", "var(--range)") })).names, ["odd"]);
});
