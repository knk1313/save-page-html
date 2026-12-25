// 保存の前のスクロールを確かめる。ページが scroll-behavior: smooth を指定していても、時間内に下まで着く
import assert from "node:assert/strict";
import { test } from "node:test";
import { h, savePage } from "./fake-dom.mjs";

const VIEW = 900;

/** smooth なら、behavior の指定がない移動に 500ms かかるページを保存し、いちばん下まで行った位置と、最後の位置を返す */
async function scrollOnSave({ height, startY, smooth }) {
  let now = 0;
  let from = startY;
  let to = startY;
  let start = -Infinity;
  let bottom = 0;
  const y = () => (smooth && now - start < 500 ? from + ((to - from) * (now - start)) / 500 : to);
  const move = (top, behavior) => {
    from = y();
    to = Math.max(0, Math.min(height - VIEW, top));
    start = behavior === "instant" ? -Infinity : now;
  };
  const globals = {
    window: {
      scrollX: 0,
      innerHeight: VIEW,
      get scrollY() {
        return y();
      },
      scrollTo: (a, b) => (typeof a === "object" ? move(a.top, a.behavior) : move(b)),
      scrollBy: (a, b) => (typeof a === "object" ? move(y() + a.top, a.behavior) : move(y() + b)),
    },
    Date: class extends Date {
      static now = () => now;
    },
    // 待つ代わりに、時計を進める。保存の後の片付け（1秒以上）は動かさない
    setTimeout(fn, ms) {
      if (ms >= 1000) return;
      setImmediate(() => {
        now += ms;
        bottom = Math.max(bottom, y());
        fn();
      });
    },
  };
  const documentElement = Object.assign(h("html", {}, h("head"), h("body")), { scrollHeight: height });
  await savePage({ documentElement }, { globals });
  return { bottom, end: y() };
}

for (const smooth of [false, true]) {
  test(`下まで読み込ませてから、元の位置に戻す（scroll-behavior: ${smooth ? "smooth" : "auto"}）`, async () => {
    const height = VIEW * 40;
    assert.deepEqual(await scrollOnSave({ height, startY: 1234, smooth }), { bottom: height - VIEW, end: 1234 });
  });
}
