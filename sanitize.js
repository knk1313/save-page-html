// 保存したファイルで、ページの仕込んだスクリプトが動かないようにするための、文字列だけを扱う処理。
// background.js が save.js の前に差し込む。DOM を使わないので、tests/ から Node でも確かめられる。
// 同じタブに何度も差し込まれるので、外側に const を置かず、globalThis の1つの名前にまとめる。

globalThis.savePageHtmlSanitize = (() => {
  // 保存したファイルの <head> の先頭に入れる CSP。<style> から抜け出した <script>、javascript: の URL、
  // on* の属性のように写し取りで外しきれなかったものも動かなくなる。画像やフォントの読み込みは止めない
  const CSP = "script-src 'none'";

  // <style> の中身は HTML に書き出すときにエスケープされないので、CSS に `</style` があるとそこで <style> が閉じ、
  // 後ろの文字が HTML として読まれる。CSS では `\/` は `/` と同じ意味なので、見た目は変わらない
  function escapeStyleText(css) {
    return String(css).replace(/<\/(style)/gi, "<\\/$1");
  }

  // URL の解析と同じく、先頭の制御文字と空白、途中のタブと改行を無視して javascript: かどうかを見る
  function isScriptUrl(value) {
    const v = String(value).replace(/^[\u0000- ]+/, "").replace(/[\t\n\r]/g, "");
    return /^javascript:/i.test(v);
  }

  // URL を値に取る属性。to・from・by・values は、SVG の <set>・<animate> で href を書き換えるときに使う。
  // alt や title などの文の属性は、「JavaScript: 入門」のような文字を消さないよう、見ない
  const URL_ATTRIBUTES = new Set([
    "href", "xlink:href", "src", "action", "formaction", "data", "poster", "background", "cite", "ping",
    "to", "from", "by", "values",
  ]);

  // 外す属性か。on* の属性と、URL の属性で値が javascript: のもの。
  // <animate> の values は「;」で区切った値の並びで、どれか1つでも href を javascript: に書き換えられる
  function isScriptAttribute(name, value) {
    name = String(name).toLowerCase();
    if (name.startsWith("on")) return true;
    if (!URL_ATTRIBUTES.has(name)) return false;
    const values = name === "values" ? String(value).split(";") : [value];
    return values.some(isScriptUrl);
  }

  return { CSP, escapeStyleText, isScriptUrl, isScriptAttribute };
})();
