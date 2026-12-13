// sanitize.js の、文字列だけを扱う処理を確かめる。ページに差し込むのと同じく、普通のスクリプトとして読み込む
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const context = {};
vm.runInNewContext(readFileSync(new URL("../sanitize.js", import.meta.url), "utf8"), context);
const { CSP, escapeStyleText, isScriptUrl, isScriptAttribute } = context.savePageHtmlSanitize;

test("CSP はスクリプトをすべて止める", () => {
  assert.match(CSP, /(^|;)\s*script-src 'none'\s*(;|$)/);
});

test("CSS の中の </style を、<style> を閉じない形にする", () => {
  const css = 'a::after { content: "</style><script>alert(1)</script>"; } b { color: red } </STYLE ><img src=x onerror=alert(1)>';
  const escaped = escapeStyleText(css);
  assert.doesNotMatch(escaped, /<\/style/i);
  assert.equal(escaped, css.replace("</style", "<\\/style").replace("</STYLE", "<\\/STYLE"));
});

test("</style を含まない CSS は変えない", () => {
  const css = '@media (min-width: 600px) { a[href^="/"]::before { content: "<"; } }';
  assert.equal(escapeStyleText(css), css);
});

test("javascript: の URL を、大文字小文字や空白、タブを混ぜても見分ける", () => {
  for (const url of ["javascript:alert(1)", "JavaScript:alert(1)", "  javascript:alert(1)", "\u0001javascript:x", "java\tscript:x", "jav\nascript:x"]) {
    assert.equal(isScriptUrl(url), true, JSON.stringify(url));
  }
  for (const url of ["https://example.com/javascript:x", "#javascript:", "data:image/png;base64,AAAA", "/js/app.js", "mailto:a@example.com"]) {
    assert.equal(isScriptUrl(url), false, JSON.stringify(url));
  }
});

test("on* の属性と、URL の属性で javascript: のものを外す", () => {
  const removed = [
    ["onclick", "x()"],
    ["ONLOAD", "x()"],
    ["href", "javascript:alert(1)"],
    ["xlink:href", "javascript:alert(1)"],
    ["action", "javascript:alert(1)"],
    ["formaction", " javascript:alert(1)"],
    ["src", "javascript:alert(1)"],
    ["data", "javascript:alert(1)"],
    ["to", "javascript:alert(1)"],
    ["values", "#a; javascript:alert(1)"],
  ];
  for (const [name, value] of removed) assert.equal(isScriptAttribute(name, value), true, `${name}=${value}`);

  const kept = [
    ["href", "https://example.com/"],
    ["alt", "JavaScript: 入門"],
    ["title", "javascript:の使い方"],
    ["value", "javascript:alert(1)"],
    ["values", "0;1;0"],
    ["class", "button"],
  ];
  for (const [name, value] of kept) assert.equal(isScriptAttribute(name, value), false, `${name}=${value}`);
});
