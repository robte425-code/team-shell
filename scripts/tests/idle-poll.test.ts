// The menu's Messages unread count: asked often while the page is in use, less often in a
// background tab or once it's been left alone, and not at all after 15 untouched minutes, so
// the databases behind it can sleep. Made-up people only.
import assert from "node:assert/strict";
import { createElement } from "react";
import {
  MENU_POLL_ACTIVE_MS,
  MENU_POLL_SLOW_MS,
  menuPollDelay,
} from "../../src/idle-poll";
import { MESSAGES_NAV_KEY, MESSAGES_UNREAD_API_PATH } from "../../src/nav-config";

const min = 60 * 1000;
assert.equal(menuPollDelay(false, 0), MENU_POLL_ACTIVE_MS, "in use: every 30 seconds");
assert.equal(menuPollDelay(false, 5 * min - 1), MENU_POLL_ACTIVE_MS);
assert.equal(menuPollDelay(true, 0), MENU_POLL_SLOW_MS, "background tab: every minute");
assert.equal(menuPollDelay(false, 5 * min), MENU_POLL_SLOW_MS, "untouched 5 minutes: every minute");
assert.equal(menuPollDelay(true, 15 * min - 1), MENU_POLL_SLOW_MS);
assert.equal(menuPollDelay(false, 15 * min), null, "untouched 15 minutes: stops");
assert.equal(menuPollDelay(true, 10 * 60 * min), null);

async function inTheBrowser() {
  const { JSDOM } = require("jsdom") as typeof import("jsdom");
  const dom = new JSDOM("<!doctype html><div id=root></div>", { url: "https://app.example.test/", pretendToBeVisual: true });
  const g = globalThis as Record<string, unknown>;
  for (const k of ["window", "document", "HTMLElement", "Node", "localStorage"]) g[k] = (dom.window as unknown as Record<string, unknown>)[k];
  g.IS_REACT_ACT_ENVIRONMENT = true;
  const stuck = setTimeout(() => {
    console.error("idle-poll: the browser check didn't finish");
    process.exit(1);
  }, 20_000);
  stuck.unref();

  // A fake clock for the page's own timers (React keeps using node's).
  let now = 1_000_000;
  const realNow = Date.now;
  Date.now = () => now;
  let nextId = 1;
  const timers = new Map<number, { fn: () => void; at: number; ms: number }>();
  const w = dom.window as unknown as { setTimeout: unknown; clearTimeout: unknown };
  w.setTimeout = (fn: () => void, ms: number) => {
    const id = nextId++;
    timers.set(id, { fn, at: now + ms, ms });
    return id;
  };
  w.clearTimeout = (id: number) => void timers.delete(id);
  const pending = () => [...timers.values()];
  let hidden = false;
  Object.defineProperty(dom.window.document, "visibilityState", { get: () => (hidden ? "hidden" : "visible") });

  let asks = 0;
  // Only the Messages count is polled (the pay-stub dot is asked once, on load).
  (globalThis as { fetch: unknown }).fetch = async (url: string) => {
    if (String(url) === MESSAGES_UNREAD_API_PATH) asks++;
    return new Response(JSON.stringify({ unread: 1, newest: 1, chime: false }), { status: 200 });
  };

  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { UserNav } = await import("../../src/components/UserNav");
  const links = [{ kind: "external", href: "https://messages.example.test/", label: "Messages", navKey: MESSAGES_NAV_KEY }];
  const settle = () => new Promise((r) => setTimeout(r, 10));
  // Moves the clock to the next timer and runs it.
  const runNext = async () => {
    const [id, t] = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    timers.delete(id);
    now = t.at;
    await act(async () => {
      t.fn();
      await settle();
    });
  };
  const fire = async (target: EventTarget, type: string) => {
    await act(async () => {
      target.dispatchEvent(new dom.window.Event(type));
      await settle();
    });
  };

  const start = now;
  const root = createRoot(dom.window.document.getElementById("root")!);
  await act(async () => {
    root.render(createElement(UserNav, { links: links as never, pathname: "/", LinkComponent: "a" }));
    await settle();
  });
  assert.equal(asks, 1, "asks on load");
  assert.deepEqual(pending().map((t) => t.ms), [MENU_POLL_ACTIVE_MS]);

  // Left alone: every 30 seconds for 5 minutes, then every minute, then nothing.
  while (pending().length) await runNext();
  const elapsed = now - start;
  assert.ok(elapsed >= 15 * min && elapsed < 15 * min + MENU_POLL_SLOW_MS, `stopped after 15 minutes (${elapsed / min} min)`);
  assert.equal(asks, 1 + 10 + 10, "10 asks in the first 5 minutes, 10 more in the next 10, then none");
  const stoppedAt = asks;
  now += 8 * 60 * min;
  assert.equal(pending().length, 0, "nothing scheduled overnight");
  assert.equal(asks, stoppedAt);

  // Back in the morning: a mouse move asks at once, then every 30 seconds again.
  await fire(dom.window, "mousemove");
  assert.equal(asks, stoppedAt + 1, "using the page asks at once");
  assert.deepEqual(pending().map((t) => t.ms), [MENU_POLL_ACTIVE_MS]);
  await fire(dom.window, "mousemove");
  assert.equal(asks, stoppedAt + 1, "more moves while at the usual pace don't ask again");

  // A background tab: every minute.
  hidden = true;
  await runNext();
  assert.deepEqual(pending().map((t) => t.ms), [MENU_POLL_SLOW_MS], "background tab: every minute");
  await fire(dom.window, "mousemove");
  assert.equal(pending()[0].ms, MENU_POLL_SLOW_MS, "no input reaches a hidden tab, and none speeds it up");

  // Coming back asks once, even though focus follows visibilitychange.
  hidden = false;
  const before = asks;
  await fire(dom.window.document, "visibilitychange");
  await fire(dom.window, "focus");
  assert.equal(asks, before + 1, "one ask on coming back, not two");
  assert.equal(pending().length, 1);
  assert.ok(pending()[0].ms <= MENU_POLL_ACTIVE_MS);

  await act(async () => root.unmount());
  assert.equal(pending().length, 0, "unmounting clears the timer");
  Date.now = realNow;
}

(async () => {
  await inTheBrowser();
  console.log("idle-poll: ok");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
