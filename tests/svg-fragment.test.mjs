// 絵を重ねた SVG（icons.svg#home など）を確かめる。# の後ろで見せる絵を選ぶので、data: URL にしても残す
import assert from "node:assert/strict";
import { test } from "node:test";
import { h, savePage } from "./fake-dom.mjs";

const svg = "data:image/svg+xml;base64,AA";

async function save(head, body, resources) {
  const requests = [];
  const html = await savePage({ documentElement: h("html", {}, h("head", {}, ...head), h("body", {}, ...body)) }, { requests, resources });
  return { html, requests };
}

test("<img> と CSS の SVG は、# の後ろを残す。同じファイルは1回だけ取る", async () => {
  const url = "https://example.com/icons.svg";
  const { html, requests } = await save(
    [h("style", {}, "i { background: url(/icons.svg#mail) }")],
    [h("img", { src: "/icons.svg#home" }), h("img", { src: "/icons.svg#mail" })],
    { [url]: svg },
  );
  assert.ok(html.includes(`<img src="${svg}#home"><img src="${svg}#mail">`));
  assert.ok(html.includes(`url("${svg}#mail")`));
  assert.deepEqual(requests, [url]);
});

test("SVG でない素材には、# の後ろを付けない。取れなかった素材は、元の URL のまま残す", async () => {
  const { html } = await save([], [h("img", { src: "/a.png#x" }), h("img", { src: "/none.svg#x" })], {
    "https://example.com/a.png": "data:image/png;base64,AA",
  });
  assert.ok(html.includes('<img src="data:image/png;base64,AA"><img src="https://example.com/none.svg#x">'));
});
