// ツールバーのアイコン（または Alt+Shift+H）で、ページに sanitize.js と save.js を差し込む。
// 画像・CSS・フォントの取得はここで行う。拡張機能の側から取ると、
// 別のドメインにある素材も CORS に止められずに取れるため。
// Cookie は付けない。ページが書いた任意の URL へ、利用者の Cookie 付きのリクエストを送らないため。

const MAX_BYTES = 30 * 1024 * 1024; // 1つの素材の上限。超えたものは埋め込まず、URL のまま残す

chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id == null) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["sanitize.js", "save.js"] });
  } catch (err) {
    // chrome:// のページなど、拡張機能が入れないページ
    console.warn(err);
    await setBadge(tab.id, "×", "#ce0000");
    setTimeout(() => setBadge(tab.id, "", "#000"), 2000);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type !== "sph:fetch" || sender.id !== chrome.runtime.id) return false;
  fetchResource(msg.url, msg.as, msg.charset)
    .then((value) => sendResponse({ ok: true, value }))
    .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
  return true; // 返事を後で送る
});

// as が "text" なら文字列（CSS）、"data" なら data: URL を返す。charset はページの文字コード
async function fetchResource(url, as, charset) {
  if (!/^https?:/i.test(url)) throw new Error(`取れない URL: ${url}`);
  const res = await fetch(url, { credentials: "omit", cache: "force-cache" });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  // ログイン画面などへ転送されると 200 の HTML が返る。画像や CSS として埋め込まず、取れなかったことにする
  if (/^text\/html\b/i.test(res.headers.get("content-type") || "")) throw new Error(`素材ではなくHTMLが返った: ${url}`);
  if (Number(res.headers.get("content-length")) > MAX_BYTES) throw new Error(`大きすぎる: ${url}`);

  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_BYTES) throw new Error(`大きすぎる: ${url}`);
  if (as === "text") return decodeCss(buf, res.headers.get("content-type") || "", charset);
  let type = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!type || type === "application/octet-stream" || type === "text/plain") type = guessType(url) || type || "application/octet-stream";
  return `data:${type};base64,${toBase64(new Uint8Array(buf))}`;
}

// CSS の文字コードを、ブラウザが <link> の CSS を読むときと同じ順で決める：
// BOM、Content-Type の charset、先頭の @charset、ページの文字コード。
// res.text() は常に UTF-8 として読むので、Shift_JIS や EUC-JP の CSS で日本語のフォント名などが壊れる
function decodeCss(buf, contentType, pageCharset) {
  const head = String.fromCharCode(...new Uint8Array(buf, 0, Math.min(buf.byteLength, 100)));
  const bom = head.startsWith("\xef\xbb\xbf") ? "utf-8" : head.startsWith("\xfe\xff") ? "utf-16be" : head.startsWith("\xff\xfe") ? "utf-16le" : "";
  const inHeader = contentType.match(/;\s*charset\s*=\s*"?([^\s;"]+)/i)?.[1];
  // @charset は ASCII で読めた時点で UTF-16 ではないので、UTF-16 と書いてあれば UTF-8 とみなす（CSS の仕様）
  const inCss = head.match(/^@charset "([^"]*)";/)?.[1].replace(/^utf-16.*/i, "utf-8");
  for (const label of [bom, inHeader, inCss, pageCharset]) {
    if (!label) continue;
    try {
      return new TextDecoder(label).decode(buf);
    } catch (_) {
      // 知らない文字コードの名前なら、次の手がかりを使う
    }
  }
  return new TextDecoder().decode(buf);
}

const TYPES = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  avif: "image/avif", svg: "image/svg+xml", ico: "image/x-icon", bmp: "image/bmp",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf",
  eot: "application/vnd.ms-fontobject", css: "text/css",
};

function guessType(url) {
  try {
    const ext = new URL(url).pathname.split(".").pop().toLowerCase();
    return TYPES[ext] || "";
  } catch (_) {
    return "";
  }
}

function toBase64(bytes) {
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

async function setBadge(tabId, text, color) {
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    await chrome.action.setBadgeText({ tabId, text });
  } catch (_) {
    // タブが閉じられた場合などは無視する
  }
}
