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
    TextDecoder,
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

// 「h1 { font-family: "メイリオ", "表" }」。「表」の2バイト目は \ と同じ値なので、UTF-8 として読むと、閉じる引用符まで壊れる
const CSS = 'h1 { font-family: "メイリオ", "表" }';
const cssIn = (names) => Buffer.concat(["h1 { font-family: \"", names[0], "\", \"", names[1], "\" }"].map((v) => Buffer.from(v)));
const SHIFT_JIS = cssIn([[0x83, 0x81, 0x83, 0x43, 0x83, 0x8a, 0x83, 0x49], [0x95, 0x5c]]);
const EUC_JP = cssIn([[0xa5, 0xe1, 0xa5, 0xa4, 0xa5, 0xea, 0xa5, 0xaa], [0xc9, 0xbd]]);
const url = "https://example.com/a.css";

test("CSS の文字コードを、Content-Type、@charset、ページの文字コードの順に決める", async () => {
  assert.equal(await load(SHIFT_JIS, "text/css; charset=Shift_JIS")(url, "text", "UTF-8"), CSS);
  const charset = Buffer.from('@charset "euc-jp";');
  assert.equal(await load(Buffer.concat([charset, EUC_JP]), "text/css")(url, "text", "UTF-8"), charset + CSS);
  assert.equal(await load(SHIFT_JIS, "text/css")(url, "text", "Shift_JIS"), CSS);
});

test("UTF-8 の CSS は、手がかりがなくても、知らない文字コードの名前でも、そのまま読む", async () => {
  assert.equal(await load(CSS, "text/css")(url, "text"), CSS);
  assert.equal(await load(CSS, "text/css; charset=unknown")(url, "text", "UTF-8"), CSS);
  assert.equal(await load("\ufeff" + CSS, "text/css")(url, "text", "Shift_JIS"), CSS); // BOM が先
});
