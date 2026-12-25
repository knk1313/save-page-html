// CSS の @import と url() の読み取りを確かめる。コメントの中のものは使われていないので触らず、
// ミニファイした書き方（空白なし、最後の「;」なし）は、ふつうの書き方と同じに扱う
import assert from "node:assert/strict";
import { test } from "node:test";
import { h, savePage } from "./fake-dom.mjs";

/** css を <style> に持つページを保存し、保存した <style> の中身と、取りにいった素材の名前を返す */
async function save(css, resources = {}) {
  const requests = [];
  const base = "https://example.com/dir/";
  const html = await savePage(
    { documentElement: h("html", {}, h("head", {}, h("style", {}, css)), h("body", {})) },
    { requests, resources: Object.fromEntries(Object.entries(resources).map(([name, value]) => [base + name, value])) },
  );
  return { css: html.match(/<style>([\s\S]*?)<\/style>/)[1], names: requests.map((url) => url.replace(base, "")) };
}

test("コメントの中の @import は取りにいかず、コメントのまま残す", async () => {
  const css = '/* @import url("old.css"); */\nbody { color: red }';
  const saved = await save(css, { "old.css": "/* 見出し */ h1 { color: blue }" });
  assert.equal(saved.css, css);
  assert.deepEqual(saved.names, []);
});

test("コメントの中の url() は取りにいかない", async () => {
  const saved = await save("/* a { background: url(old.png) } */ b { background: url(new.png) }", { "new.png": "data:image/png;base64,AA" });
  assert.deepEqual(saved.names, ["new.png"]);
  assert.match(saved.css, /url\(old\.png\).*url\("data:image\/png;base64,AA"\)/);
});

test("空白のない @import と、終わりの「;」を省いた @import も、中身を入れる", async () => {
  const resources = { "a.css": "a { color: red }", "b.css": "b { color: blue }" };
  for (const css of ['@import"a.css";@import\'b.css\' print;', '@import"a.css";@import url(b.css)print']) {
    const saved = await save(css, resources);
    assert.deepEqual(saved.names, ["a.css", "b.css"]);
    assert.match(saved.css, /^a \{ color: red \}@media print \{\nb \{ color: blue \}\n\}$/);
  }
});

test("文字列や url() の中の /* は、コメントの始まりとみなさない", async () => {
  const css = `a::before { content: "/*" } b { background: url(data:image/*;base64,AA) } c { background: url(new.png) } /* 終わり */`;
  assert.deepEqual((await save(css)).names, ["new.png"]);
  assert.deepEqual((await save(css)).css, css.replace("new.png", '"https://example.com/dir/new.png"'));
});

test("文字列の中の url() と @import は、文字のまま残す", async () => {
  const css = `a::before { content: 'It\\'s url(x.png)' } b::before { content: '@import "x.css";' }`;
  assert.deepEqual(await save(css), { css, names: [] });
});
