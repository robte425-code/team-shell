/**
 * The shared color scheme from Updates: its id and colors, and the extra Midnight & gold styles.
 * Run with `npm test`.
 */
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MIDNIGHT_CSS, schemeCss, sharedAppearance, sharedColorScheme } from "../../src/appearance";
import { Card, PageHeader } from "../../src/ui/basics";
import { TabLinks } from "../../src/ui/Tabs";
import { buttonVariants } from "../../src/ui/styles";

type FakeResponse = { ok: boolean; status: number; json: () => Promise<unknown> };
let respond: () => FakeResponse = () => ({ ok: false, status: 500, json: async () => null });
let calls = 0;
(globalThis as { fetch: unknown }).fetch = async () => {
  calls++;
  return respond();
};

const env = (origin: string) =>
  ({ TEAM_INTERNAL_ACCESS_SECRET: "test-secret", NEXT_PUBLIC_UPDATES_URL: origin }) as unknown as NodeJS.ProcessEnv;
const answer = (body: unknown): FakeResponse => ({ ok: true, status: 200, json: async () => body });

(async () => {
  respond = () => answer({ theme: "midnight", name: "Midnight & gold", vars: { "--page-from": "#e6eaf4", "--bad": "red" } });
  assert.deepEqual(await sharedAppearance({ env: env("https://a.example.test") }), {
    theme: "midnight",
    vars: { "--page-from": "#e6eaf4" },
  });
  assert.deepEqual(await sharedColorScheme({ env: env("https://a.example.test") }), { "--page-from": "#e6eaf4" });
  assert.equal(calls, 1, "kept in memory: the second call doesn't ask again");
  console.log("  ok  sharedAppearance gives the scheme's id and colors; sharedColorScheme just the colors");

  respond = () => answer({ theme: "Not an id!", vars: { "--page-from": "#fff" } });
  assert.deepEqual(await sharedAppearance({ env: env("https://b.example.test"), revalidate: 60 }), {
    theme: null,
    vars: { "--page-from": "#fff" },
  });
  respond = () => answer({ theme: "midnight", vars: {} });
  assert.deepEqual(await sharedAppearance({ env: env("https://c.example.test"), revalidate: 60 }), { theme: null, vars: null });
  respond = () => ({ ok: false, status: 503, json: async () => null });
  assert.deepEqual(await sharedAppearance({ env: env("https://d.example.test"), revalidate: 60 }), { theme: null, vars: null });
  assert.deepEqual(await sharedAppearance({ env: {} as NodeJS.ProcessEnv }), { theme: null, vars: null });
  console.log("  ok  odd ids, no colors, errors and missing setup all come back empty");

  assert.equal(schemeCss("midnight"), MIDNIGHT_CSS);
  assert.equal(schemeCss("sage"), "");
  assert.equal(schemeCss(null), "");
  assert.ok(!/<\/?style/i.test(MIDNIGHT_CSS), "safe to put inside a <style> element");
  assert.match(MIDNIGHT_CSS, /--page-from: #15244b !important/, "beats the scheme colors in <body style>");
  for (const line of MIDNIGHT_CSS.split("\n").filter((l) => /\{/.test(l))) {
    for (const selector of line.split("{")[0].split(/,(?![^(]*\))/)) {
      if (selector.trim()) assert.match(selector.trim(), /^body\b/, `every rule starts with body: ${selector}`);
    }
  }
  console.log("  ok  Midnight & gold's styles only for that scheme, every rule scoped to body");

  const html = renderToStaticMarkup(
    createElement(
      "div",
      null,
      createElement(PageHeader, { title: "Team", description: "Everyone", eyebrow: "Admin" }),
      createElement(Card, { title: "Card" }),
      createElement(TabLinks, { label: "Views", items: [{ href: "/a", label: "A", current: true }, { href: "/b", label: "B", current: false }] })
    )
  );
  for (const hook of ["team-page-title", "team-page-description", "team-page-eyebrow", "team-card", "team-tabs", "team-tab ", "team-tab-selected"]) {
    assert.ok(html.includes(hook), `${hook} is on the shared pieces`);
  }
  assert.match(buttonVariants.primary, /team-button-primary/);
  assert.match(buttonVariants.ghost, /team-button-ghost/);
  console.log("  ok  page titles, cards, tabs and buttons carry the hook classes the styles use");
  console.log("Appearance checks passed");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
