// save.js を Node で動かすための、最小の DOM。保存したファイルの文字列を確かめるのに要る所だけを持つ
import { readFileSync } from "node:fs";
import vm from "node:vm";

const VOID = new Set(["meta", "link", "img", "input", "br"]);
const escape = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

class Text {
  nodeType = 3;
  constructor(data) {
    this.data = data;
  }
  get outerHTML() {
    return escape(this.data);
  }
}

class Element {
  nodeType = 1;
  childNodes = [];
  shadowRoot = null;
  namespaceURI = null;
  style = {};
  dataset = {};
  constructor(name, attributes = {}) {
    this.localName = name;
    this.map = new Map(Object.entries(attributes));
  }
  get attributes() {
    return [...this.map].map(([name, value]) => ({ name, value }));
  }
  getAttribute(name) {
    return this.map.get(name) ?? null;
  }
  setAttribute(name, value) {
    this.map.set(name, String(value));
  }
  hasAttribute(name) {
    return this.map.has(name);
  }
  // 名前空間つきの属性は、xlink: のものだけを扱う
  getAttributeNS(_, name) {
    return this.getAttribute(`xlink:${name}`);
  }
  setAttributeNS(_, name, value) {
    this.setAttribute(name, value);
  }
  hasAttributeNS(_, name) {
    return this.hasAttribute(`xlink:${name}`);
  }
  removeAttributeNS(_, name) {
    this.removeAttribute(`xlink:${name}`);
  }
  removeAttribute(name) {
    this.map.delete(name);
  }
  removeAttributeNode({ name }) {
    this.map.delete(name);
  }
  append(...nodes) {
    this.childNodes.push(...nodes);
    for (const node of nodes) node.parent = this;
  }
  before(node) {
    this.parent.childNodes.splice(this.parent.childNodes.indexOf(this), 0, node);
  }
  contains(node) {
    return node === this || this.childNodes.some((n) => n.contains?.(node));
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  appendChild(node) {
    this.append(node);
  }
  prepend(node) {
    this.childNodes = [node, ...this.childNodes.filter((n) => n !== node)];
  }
  // 要素の名前だけのセレクターと「*」を受ける
  querySelectorAll(name) {
    return this.childNodes.flatMap((n) => [...(n.localName && (name === "*" || n.localName === name) ? [n] : []), ...(n.querySelectorAll?.(name) ?? [])]);
  }
  querySelector() {
    return this.childNodes.find((n) => n.localName === "head") ?? null;
  }
  get textContent() {
    return this.childNodes.map((n) => n.data ?? n.textContent).join("");
  }
  set textContent(text) {
    this.childNodes = text ? [new Text(text)] : [];
  }
  get outerHTML() {
    const attributes = this.attributes.map((a) => ` ${a.name}="${escape(a.value)}"`).join("");
    if (VOID.has(this.localName)) return `<${this.localName}${attributes}>`;
    const inner = this.localName === "style" ? this.textContent : this.childNodes.map((n) => n.outerHTML).join("");
    return `<${this.localName}${attributes}>${inner}</${this.localName}>`;
  }
  // <template> の中身
  get content() {
    return this;
  }
  // <input> の type と value。ページで打ち込んだ値は、属性と別に持つ
  get type() {
    return this.getAttribute("type") ?? (this.localName === "input" ? "text" : undefined);
  }
  get value() {
    return this.typed ?? this.getAttribute("value") ?? "";
  }
  set value(text) {
    this.typed = text;
  }
  // 案内の表示とダウンロードのリンクで使うもの
  attachShadow() {
    const part = () => ({ dataset: {}, addEventListener() {} });
    return { querySelector: part };
  }
  remove() {
    if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((n) => n !== this);
  }
  click() {}
}

/** 要素を作る。h("a", { href: "#x" }, "文字", h("b")) の形 */
export function h(name, attributes, ...children) {
  const el = new Element(name, attributes);
  el.append(...children.map((c) => (typeof c === "string" ? new Text(c) : c)));
  return el;
}

/**
 * ページを save.js で保存し、保存したファイルの文字列を返す。
 * page は document の一部（documentElement、doctype など）、resources は URL → 素材の中身。
 * requests には、取りにいった URL が入る。globals は、差し替えるグローバル（window など）
 */
export async function savePage(page, { resources = {}, requests = [], globals = {} } = {}) {
  let saved;
  const url = page.URL ?? "https://example.com/dir/page.html";
  const document = {
    URL: url,
    baseURI: url,
    title: "ページ",
    doctype: null,
    createElement: (name) => new Element(name),
    implementation: {
      createHTMLDocument: () => ({
        createElement: (name) => new Element(name),
        createElementNS: (namespaceURI, name) => Object.assign(new Element(name), { namespaceURI }),
        createTextNode: (data) => new Text(data),
        importNode: function copy(node, deep = false) {
          if (node instanceof Text) return new Text(node.data);
          const el = Object.assign(new Element(node.localName, Object.fromEntries(node.map)), { namespaceURI: node.namespaceURI });
          if (deep) el.append(...node.childNodes.map((child) => copy(child, true)));
          return el;
        },
      }),
    },
    ...page,
  };
  const context = {
    document,
    location: new URL(url),
    window: { scrollX: 0, scrollY: 0, innerHeight: 100, scrollTo() {} },
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3, CDATA_SECTION_NODE: 4 },
    URL: Object.assign(class extends URL {}, {
      createObjectURL: (blob) => {
        saved = blob.text();
        return "blob:saved";
      },
      revokeObjectURL() {},
    }),
    Blob,
    console: { debug() {}, error: console.error },
    // 待ち時間を飛ばす。保存の後の片付け（1秒以上）は動かさない
    setTimeout: (fn, ms) => void (ms < 1000 && setImmediate(fn)),
    chrome: {
      runtime: {
        async sendMessage({ url: target }) {
          requests.push(target);
          return target in resources ? { ok: true, value: resources[target] } : { ok: false, error: "取れない" };
        },
      },
    },
    ...globals,
  };
  document.documentElement.scrollHeight ??= 100;
  const setOwner = (node) => {
    node.ownerDocument ??= document;
    node.childNodes?.forEach(setOwner);
  };
  setOwner(document.documentElement);
  vm.createContext(context);
  for (const file of ["sanitize.js", "save.js"]) {
    vm.runInContext(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), context);
  }
  while (context.window.__savePageHtml) await new Promise(setImmediate);
  return saved;
}
