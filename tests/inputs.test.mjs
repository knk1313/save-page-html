// 保存したファイルに残す入力欄の値を確かめる。画面に見えている値は残し、見えない値と秘密の値は残さない
import assert from "node:assert/strict";
import { test } from "node:test";
import { h, savePage } from "./fake-dom.mjs";

const save = (...body) => savePage({ documentElement: h("html", {}, h("head"), h("body", {}, ...body)) });

test("画面に見えている入力欄は、いま入っている値を残す", async () => {
  const typed = h("input", { name: "q", value: "はじめの値" });
  typed.value = "打ち込んだ値";
  const html = await save(typed, h("input", { type: "submit", value: "検索" }));
  assert.match(html, /<input name="q" value="打ち込んだ値">/);
  assert.match(html, /<input type="submit" value="検索">/);
});

test("画面に出ない欄とパスワードの欄は、欄だけを残し、値は残さない", async () => {
  for (const type of ["hidden", "HIDDEN", "password"]) {
    const input = h("input", { type, name: "field", value: "属性の値" });
    input.value = "いまの値";
    const html = await save(h("form", {}, input));
    assert.match(html, new RegExp(`<input type="${type}" name="field">`));
    assert.doesNotMatch(html, /属性の値|いまの値/);
  }
});

test("<template> の中の欄も、同じように扱う", async () => {
  const inner = h("template", {}, h("input", { type: "hidden", value: "内側の値" }));
  const html = await save(h("template", {}, h("p", {}, h("input", { type: "hidden", value: "外側の値" })), h("input", { value: "見える値" }), inner));
  assert.doesNotMatch(html, /外側の値|内側の値/);
  assert.match(html, /value="見える値"/);
});
