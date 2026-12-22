// background.js の素材の取得を確かめる。chrome と fetch は代わりのものを渡して読み込む
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

function load(body, contentType) {
  const event = { addListener() {} };
  const context = {
    chrome: { action: { onClicked: event }, runtime: { onMessage: event } },
    fetch: async () => new Response(body, { headers: { "content-type": contentType } }),
    btoa,
  };
  vm.runInNewContext(readFileSync(new URL("../background.js", import.meta.url), "utf8"), context);
  return context.fetchResource;
}

test("素材の代わりに HTML が返ったら、取れなかったことにする", async () => {
  const fetchResource = load("<!doctype html><title>ログイン</title>", "Text/HTML; charset=utf-8");
  for (const as of ["data", "text"]) {
    await assert.rejects(fetchResource("https://example.com/a.png", as), /HTMLが返った/);
  }
});

test("HTML でない素材は、そのまま返す", async () => {
  assert.equal(await load("a {}", "text/css")("https://example.com/a.css", "text"), "a {}");
  assert.equal(await load("abc", "image/png")("https://example.com/a.png", "data"), "data:image/png;base64,YWJj");
});
