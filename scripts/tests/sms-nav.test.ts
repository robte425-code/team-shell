// SMS is in the menu only when the app says so (super admins, while SMS is being built).
import assert from "node:assert/strict";
import {
  hrUserNav,
  messagesUserNav,
  payrollUserNav,
  requestsUserNav,
  smsUserNav,
  updatesUserNav,
  vocHotlineUserNav,
  type UserNavLink,
} from "../../src/nav-config";

const env = {} as NodeJS.ProcessEnv;
const labels = (links: UserNavLink[]) => links.map((l) => l.label);
const navs: [string, (o?: { showSms?: boolean }) => UserNavLink[]][] = [
  ["updates", (o) => updatesUserNav("/", env, o)],
  ["requests", (o) => requestsUserNav(false, "/", env, o)],
  ["hr", (o) => hrUserNav("/", env, o)],
  ["voc hotline", (o) => vocHotlineUserNav("/", env, o)],
  ["payroll", (o) => payrollUserNav("/", env, o)],
  ["messages", (o) => messagesUserNav("/", env, o)],
];

for (const [name, nav] of navs) {
  assert.ok(!labels(nav()).includes("SMS"), `${name}: no SMS by default`);
  assert.ok(!labels(nav({ showSms: false })).includes("SMS"), `${name}: no SMS when showSms is false`);
  const shown = nav({ showSms: true });
  assert.equal(shown.at(-1)?.label, "SMS", `${name}: SMS last, after Messages`);
  assert.equal(shown.at(-2)?.label, "Messages", `${name}: Messages before SMS`);
  const sms = shown.at(-1)!;
  assert.equal(sms.kind === "external" && sms.href, "https://team-sms.vercel.app/appointments", `${name}: SMS link`);
}

const own = smsUserNav("/appointments", env);
assert.deepEqual(labels(own), ["Dashboard", "Requests", "Phone book", "Voc hotline", "Payroll", "HR", "Messages", "SMS"]);
assert.equal(own.at(-1)?.kind, "internal");
assert.equal(
  (smsUserNav("/", { NEXT_PUBLIC_SMS_URL: "https://sms.example.com/" } as NodeJS.ProcessEnv), updatesUserNav("/", { NEXT_PUBLIC_SMS_URL: "https://sms.example.com/" } as NodeJS.ProcessEnv, { showSms: true }).at(-1)?.href),
  "https://sms.example.com/appointments"
);

console.log("sms nav: ok");

// The SMS link rule: pilot users and super admins; while viewing as someone, that person's access.
import { smsLinkVisible } from "../../src/nav-config";
assert.equal(smsLinkVisible({ isRealSuperAdmin: false, canUseSms: true, impersonating: false }), true, "pilot user");
assert.equal(smsLinkVisible({ isRealSuperAdmin: true, impersonating: false }), true, "super admin, app doesn't say");
assert.equal(smsLinkVisible({ isRealSuperAdmin: true, canUseSms: false, impersonating: false }), true, "super admins always");
assert.equal(smsLinkVisible({ isRealSuperAdmin: false, impersonating: false }), false, "app doesn't say: super admins only");
assert.equal(smsLinkVisible({ isRealSuperAdmin: false, canUseSms: false, impersonating: false }), false);
// Viewing as someone: their menu, whatever the viewer's own access.
assert.equal(smsLinkVisible({ isRealSuperAdmin: true, canUseSms: true, impersonating: true, viewedCanUseSms: true }), true, "viewing as a pilot user");
assert.equal(smsLinkVisible({ isRealSuperAdmin: true, canUseSms: true, impersonating: true, viewedCanUseSms: false }), false, "viewing as someone without SMS");
assert.equal(smsLinkVisible({ isRealSuperAdmin: true, canUseSms: true, impersonating: true }), false, "app doesn't say: no link while viewing as");
assert.equal(smsLinkVisible({ isRealSuperAdmin: false, canUseSms: false, impersonating: true, viewedCanUseSms: true }), false, "the link opens SMS as you: you must be able to use it too");
assert.equal(smsLinkVisible({ isRealSuperAdmin: false, canUseSms: true, impersonating: true, viewedCanUseSms: true }), true, "a pilot user viewing as a pilot user");
console.log("sms link rule: ok");
