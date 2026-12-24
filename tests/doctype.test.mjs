// 保存したファイルが、ページと同じ表示のモード（標準・互換）で開かれるよう、doctype を保つことを確かめる
import assert from "node:assert/strict";
import { test } from "node:test";
import { h, savePage } from "./fake-dom.mjs";

const save = async (doctype) => {
  const html = await savePage({ doctype, documentElement: h("html", {}, h("head"), h("body")) });
  return html.slice(0, html.indexOf("\n"));
};
const STRICT = "-//W3C//DTD XHTML 1.0 Strict//EN";
const TRANSITIONAL = "-//W3C//DTD HTML 4.01 Transitional//EN";

test("HTML5 の doctype と、doctype なしのページ", async () => {
  assert.equal(await save({ name: "html", publicId: "", systemId: "" }), "<!DOCTYPE html>");
  assert.match(await save(null), /^<!-- 保存元/);
});

test("古い書き方の doctype は、識別子も残す", async () => {
  assert.equal(await save({ name: "html", publicId: TRANSITIONAL, systemId: "" }), `<!DOCTYPE html PUBLIC "${TRANSITIONAL}">`);
  const systemId = "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd";
  assert.equal(await save({ name: "html", publicId: STRICT, systemId }), `<!DOCTYPE html PUBLIC "${STRICT}" "${systemId}">`);
  assert.equal(await save({ name: "html", publicId: "", systemId: "about:legacy-compat" }), '<!DOCTYPE html SYSTEM "about:legacy-compat">');
});

test("識別子に引用符や山かっこがあれば、名前だけにする", async () => {
  for (const id of ['"><script>alert(1)</script>', "a>b"]) {
    assert.equal(await save({ name: "html", publicId: id, systemId: "" }), "<!DOCTYPE html>");
    assert.equal(await save({ name: "html", publicId: "", systemId: id }), "<!DOCTYPE html>");
  }
});
