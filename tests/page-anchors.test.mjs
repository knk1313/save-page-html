// 同じページの中へのリンク（目次、脚注など）を確かめる。保存したファイルの中で移れるようにする
import assert from "node:assert/strict";
import { test } from "node:test";
import { h, savePage } from "./fake-dom.mjs";

const page = "https://example.com/dir/page.html";

/** href のリンクを保存し、保存した href を返す。ids は、ページにある id */
async function saveLink(href, { ids = [], names = {}, ...rest } = {}) {
  const html = await savePage({
    documentElement: h("html", {}, h("head"), h("body", {}, h("a", { href }))),
    getElementById: (id) => (ids.includes(id) ? {} : null),
    getElementsByName: (name) => (names[name] ? [{ localName: names[name] }] : []),
    ...rest,
  });
  return html.match(/<a href="([^"]*)">/)[1];
}

test("行き先がこのページにあるリンクは、# から後ろだけにする", async () => {
  assert.equal(await saveLink("#sec", { ids: ["sec"] }), "#sec");
  assert.equal(await saveLink("/dir/page.html#sec", { ids: ["sec"] }), "#sec");
  assert.equal(await saveLink("#章", { ids: ["章"] }), "#%E7%AB%A0");
  assert.equal(await saveLink("#old", { names: { old: "a" } }), "#old");
});

test("ページの先頭へのリンクも、# から後ろだけにする", async () => {
  assert.equal(await saveLink("#"), "#");
  assert.equal(await saveLink("#top"), "#top");
});

test("行き先がこのページにないものと、ほかのページへのリンクは、絶対 URL にする", async () => {
  assert.equal(await saveLink("#/settings"), `${page}#/settings`);
  assert.equal(await saveLink("#q", { names: { q: "input" } }), `${page}#q`);
  assert.equal(await saveLink("other.html#sec", { ids: ["sec"] }), "https://example.com/dir/other.html#sec");
  assert.equal(await saveLink("page.html"), page);
  assert.equal(await saveLink("#sec", { ids: ["sec"], baseURI: "https://example.com/" }), "https://example.com/#sec");
});
