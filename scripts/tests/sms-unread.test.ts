// The SMS link's dot: asked only when the link shows, a count in the tooltip, the event that keeps
// SMS' own tab in step, and the server helper. Made-up people only.
import assert from "node:assert/strict";
import { createElement } from "react";
import { fetchSmsUnreadForEmail } from "../../src/sms-unread-server";
import { SMS_NAV_KEY, SMS_UNREAD_API_PATH, smsUserNav, updatesUserNav } from "../../src/nav-config";

const smsLink = (links: { label: string; navKey?: string }[]) => links.find((l) => l.label === "SMS");
assert.equal(smsLink(smsUserNav("/appointments", {} as NodeJS.ProcessEnv))?.navKey, SMS_NAV_KEY);
assert.equal(smsLink(updatesUserNav("/", {} as NodeJS.ProcessEnv, { showSms: true }))?.navKey, SMS_NAV_KEY);

async function server() {
  const env = { TEAM_INTERNAL_ACCESS_SECRET: "s", NEXT_PUBLIC_SMS_URL: "https://sms.example.test/appointments" } as NodeJS.ProcessEnv;
  const calls: { url: string; auth?: string }[] = [];
  let answer: () => Response = () => new Response(JSON.stringify({ unread: 2 }), { status: 200 });
  (globalThis as { fetch: unknown }).fetch = async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url: String(url), auth: init?.headers?.Authorization });
    return answer();
  };
  assert.deepEqual(await fetchSmsUnreadForEmail(" Ann@Example.test", env), { unread: 2 });
  assert.deepEqual(calls[0], { url: "https://sms.example.test/api/internal/unread?email=ann%40example.test", auth: "Bearer s" });
  for (const body of [{ unread: -1 }, { unread: "x" }, {}]) {
    answer = () => new Response(JSON.stringify(body), { status: 200 });
    assert.deepEqual(await fetchSmsUnreadForEmail("ann@example.test", env), { unread: 0 });
  }
  answer = () => new Response("no", { status: 403 });
  assert.deepEqual(await fetchSmsUnreadForEmail("ann@example.test", env), { unread: 0 });
  answer = () => {
    throw new Error("down");
  };
  assert.deepEqual(await fetchSmsUnreadForEmail("ann@example.test", env), { unread: 0 });
  const before = calls.length;
  console.error = () => {};
  assert.deepEqual(await fetchSmsUnreadForEmail("ann@example.test", { TEAM_INTERNAL_ACCESS_SECRET: "s" } as NodeJS.ProcessEnv), { unread: 0 });
  assert.equal(calls.length, before, "no SMS URL set: the secret goes nowhere");
}

async function inTheBrowser() {
  const { JSDOM } = require("jsdom") as typeof import("jsdom");
  const dom = new JSDOM("<!doctype html><div id=root></div>", { url: "https://app.example.test/", pretendToBeVisual: true });
  const g = globalThis as Record<string, unknown>;
  for (const k of ["window", "document", "HTMLElement", "Node", "localStorage", "CustomEvent"]) g[k] = (dom.window as unknown as Record<string, unknown>)[k];
  g.IS_REACT_ACT_ENVIRONMENT = true;
  const asked: string[] = [];
  g.fetch = async (url: string) => {
    asked.push(String(url));
    return new Response(JSON.stringify(String(url) === SMS_UNREAD_API_PATH ? { unread: 3 } : {}), { status: 200 });
  };
  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { SMS_UNREAD_EVENT, UserNav } = await import("../../src/components/UserNav");
  const root = createRoot(dom.window.document.getElementById("root")!);
  const heard: number[] = [];
  dom.window.addEventListener(SMS_UNREAD_EVENT, (e) => heard.push((e as CustomEvent).detail));
  const show = async (withSms: boolean, variant: "plain" | "tailwind" = "plain") =>
    act(async () => {
      const links = [
        { kind: "external", href: "https://messages.example.test/", label: "Messages", navKey: "messages" },
        ...(withSms ? [{ kind: "external", href: "https://sms.example.test/", label: "SMS", navKey: SMS_NAV_KEY }] : []),
      ];
      root.render(createElement(UserNav, { links: links as never, pathname: "/", LinkComponent: "a", variant }));
      await new Promise((r) => setTimeout(r, 10));
    });
  const link = (href: string) => dom.window.document.querySelector(`a[href="${href}"]`)!;

  await show(false);
  assert.ok(!asked.includes(SMS_UNREAD_API_PATH), "no SMS link: SMS isn't asked");

  await show(true);
  const sms = link("https://sms.example.test/");
  assert.equal(sms.className, "has-unread-messages");
  assert.equal(sms.getAttribute("title"), "3 new texts");
  assert.equal(sms.textContent, "SMS, 3 new");
  assert.equal(link("https://messages.example.test/").className, "", "only the SMS link");
  assert.deepEqual(heard, [3], "SMS' own tab hears the count");

  const say = (n: number) => act(async () => void dom.window.dispatchEvent(new dom.window.CustomEvent(SMS_UNREAD_EVENT, { detail: n })));
  await say(1);
  assert.equal(sms.getAttribute("title"), "1 new text");
  await say(0);
  assert.equal(sms.className, "", "seen: the dot goes");
  assert.equal(sms.textContent, "SMS");

  // Texts seen while the menu is asking: the older answer doesn't bring the dot back.
  let answer: (r: Response) => void = () => {};
  g.fetch = (url: string) =>
    String(url) === SMS_UNREAD_API_PATH ? new Promise<Response>((r) => (answer = r)) : Promise.resolve(new Response("{}", { status: 200 }));
  await act(async () => void dom.window.document.dispatchEvent(new dom.window.Event("visibilitychange")));
  await say(0);
  await act(async () => {
    answer(new Response(JSON.stringify({ unread: 3 }), { status: 200 }));
    await new Promise((r) => setTimeout(r, 10));
  });
  assert.equal(sms.className, "", "an answer from before is dropped");
  await act(async () => root.unmount());
}

(async () => {
  await server();
  await inTheBrowser();
  console.log("sms-unread: ok");
  process.exit(0);
})().catch((e) => {
  console.log(e);
  process.exit(1);
});
