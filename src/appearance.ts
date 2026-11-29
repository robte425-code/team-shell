import { INTERNAL_FETCH_TIMEOUT_MS, internalAppOrigin } from "./internal-urls";

/**
 * Server only. The color scheme chosen in Updates (Manage → Appearance), as CSS variables
 * for <body>, read from Updates' GET /api/internal/appearance with TEAM_INTERNAL_ACCESS_SECRET.
 */

export type ColorSchemeVars = Record<string, string>;

export type SharedColorSchemeOptions = {
  env?: NodeJS.ProcessEnv;
  /**
   * App Router only: cache the answer in Next.js's data cache for this many seconds
   * (fetch's `next: { revalidate }`), so a statically rendered layout stays static. The
   * in-memory cache is then skipped.
   *
   * Leave it out elsewhere (Pages Router getInitialProps, plain Node): the answer is kept in
   * memory for a minute instead, and concurrent callers share one request.
   */
  revalidate?: number;
};

/** The scheme's id (e.g. "sage", "midnight") and its colors; both null when Updates can't be reached. */
export type SharedAppearance = { theme: string | null; vars: ColorSchemeVars | null };

const NO_APPEARANCE: SharedAppearance = { theme: null, vars: null };

const CACHE_MS = 60 * 1000;
/** One cache entry per Updates origin, so callers passing a different `env` never share an answer. */
const caches = new Map<string, { at: number; value: SharedAppearance; pending: Promise<void> | null }>();

/** Only our own variables, and only plain color values, ever reach the page. */
function pickColorVars(raw: unknown): ColorSchemeVars | null {
  const vars: ColorSchemeVars = {};
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  for (const [name, value] of Object.entries(source)) {
    if (/^--[a-z-]+$/.test(name) && typeof value === "string" && /^#[0-9a-fA-F]{3,8}$/.test(value)) {
      vars[name] = value;
    }
  }
  return Object.keys(vars).length > 0 ? vars : null;
}

function pickThemeId(raw: unknown): string | null {
  return typeof raw === "string" && /^[a-z0-9-]{1,40}$/.test(raw) ? raw : null;
}

async function fetchAppearance(env: NodeJS.ProcessEnv, revalidate?: number): Promise<SharedAppearance> {
  const secret = env.TEAM_INTERNAL_ACCESS_SECRET?.trim();
  const updates = internalAppOrigin("updates", env);
  if (!secret || !updates) return NO_APPEARANCE;
  // `next` is read by Next.js's App Router fetch and ignored everywhere else.
  const init: RequestInit & { next?: { revalidate: number } } = {
    headers: { Authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(INTERNAL_FETCH_TIMEOUT_MS),
  };
  if (revalidate !== undefined) init.next = { revalidate };
  try {
    const res = await fetch(`${updates}/api/internal/appearance`, init);
    if (!res.ok) return NO_APPEARANCE;
    const data = (await res.json()) as { theme?: unknown; vars?: unknown } | null;
    const vars = pickColorVars(data?.vars);
    return vars ? { theme: pickThemeId(data?.theme), vars } : NO_APPEARANCE;
  } catch {
    return NO_APPEARANCE;
  }
}

/**
 * The shared color scheme: its id and its colors as CSS variables, or nulls when Updates can't
 * be reached or isn't configured (the app's own defaults in globals.css apply then). A change
 * in Updates shows up within about a minute.
 *
 *   App Router layout:          await sharedAppearance({ revalidate: 60 })
 *   Pages Router / plain Node:  await sharedAppearance()
 *
 * Pass the id to schemeCss() for the extra styles some schemes need (Midnight & gold).
 */
export async function sharedAppearance(options: SharedColorSchemeOptions = {}): Promise<SharedAppearance> {
  const env = options.env ?? process.env;
  if (options.revalidate !== undefined) return fetchAppearance(env, options.revalidate);
  const key = internalAppOrigin("updates", env) ?? "";
  let entry = caches.get(key);
  if (!entry) {
    entry = { at: 0, value: NO_APPEARANCE, pending: null };
    caches.set(key, entry);
  }
  if (Date.now() - entry.at >= CACHE_MS) {
    if (!entry.pending) {
      const current = entry;
      current.pending = fetchAppearance(env)
        .then((value) => {
          current.at = Date.now();
          current.value = value;
        })
        .finally(() => {
          current.pending = null;
        });
    }
    await entry.pending;
  }
  return entry.value;
}

/** Just the colors of the shared scheme (see sharedAppearance), or null. */
export async function sharedColorScheme(options: SharedColorSchemeOptions = {}): Promise<ColorSchemeVars | null> {
  return (await sharedAppearance(options)).vars;
}

// ---------------------------------------------------------------------------------------------
// Midnight & gold

/** The scheme id in Updates for Midnight & gold: navy pages, green-and-gold bars. */
export const MIDNIGHT_SCHEME = "midnight";

/**
 * Midnight & gold for every app: a navy page, green title bars with gold text, the current tab
 * in navy and gold with a red-and-gold ribbon under the header, and light text for what sits
 * straight on the page. Every rule starts with `body` so it outranks the Tailwind utilities, and
 * the colors are !important so they win over the scheme's variables in <body style> and over
 * the apps' page-background classes (.theme-page).
 *
 * The shared pieces carry hook classes (team-shell-header, team-page-title, team-card, team-tab,
 * team-button-primary (gold on the page), team-button-ghost ...). Apps mark their own words that
 * sit on the page with team-on-page (white), team-on-page-muted, team-on-page-accent (gold) or
 * team-on-page-link. Text inside a white panel (.team-card, .bg-white) keeps its usual colors.
 * Every .team-card turns cream, so a card the app tints itself needs its own Midnight rule.
 *
 * Only add this while the scheme is on (schemeCss), so the other schemes never see it.
 */
export const MIDNIGHT_CSS = `
body {
  --page-from: #15244b !important; --page-via: #15244b !important; --page-to: #15244b !important;
  --title-bg: #1e4d3a !important; --title-border: #b3262e !important; --title-text: #f3e2a9 !important;
  --group-bg: #f6ebcb !important; --group-border: #ead9a8 !important; --group-text: #7a4a12 !important;
  --ticker-bg: #f6ebcb !important; --ticker-border: #e5cf8f !important; --ticker-text: #5a2410 !important;
  --ticker-dot: #b3262e !important; --ticker-hover: #eedcae !important;
  background-color: #15244b !important;
  background-image: none !important;
}
body .team-shell-header { box-shadow: 0 1px 0 #d9b45a, 0 7px 0 #b3262e, 0 8px 0 #d9b45a; }
body nav[aria-label="TEAM apps"] a[aria-current="page"],
body nav[aria-label="TEAM apps"] a[aria-current="page"]:hover { background-color: #15244b; color: #f3e2a9; }
body .team-card { background-color: #fffdf8; }
body .team-page-title:not(.team-card *, .bg-white *),
body .team-on-page:not(.team-card *, .bg-white *) { color: #ffffff; }
body .team-page-description:not(.team-card *, .bg-white *),
body .team-on-page-muted:not(.team-card *, .bg-white *) { color: #c9d3ea; }
body .team-page-eyebrow:not(.team-card *, .bg-white *),
body .team-on-page-accent:not(.team-card *, .bg-white *) { color: #f3e2a9; }
body .team-on-page-link:not(.team-card *, .bg-white *) { color: #f3e2a9; text-decoration-color: rgba(243, 226, 169, 0.5); }
body .team-on-page-link:not(.team-card *, .bg-white *):hover { color: #ffffff; }
body .team-tabs:not(.team-card *, .bg-white *) { border-color: rgba(201, 211, 234, 0.3); }
body .team-tab:not(.team-card *, .bg-white *) { color: #c9d3ea; }
body .team-tab:not(.team-card *, .bg-white *):hover { color: #ffffff; }
body .team-tab.team-tab-selected:not(.team-card *, .bg-white *) { border-color: #e3be62; color: #f3e2a9; }
body .team-button-primary:not(.team-card *, .bg-white *) { border-color: #e3be62; background-color: #e3be62; color: #15244b; }
body .team-button-primary:not(.team-card *, .bg-white *):hover { border-color: #ebcd80; background-color: #ebcd80; }
body .team-button-ghost:not(.team-card *, .bg-white *) { color: #c9d3ea; }
body .team-button-ghost:not(.team-card *, .bg-white *):hover { background-color: rgba(255, 255, 255, 0.08); color: #ffffff; }
body .team-button-primary:focus-visible:not(.team-card *, .bg-white *),
body .team-button-ghost:focus-visible:not(.team-card *, .bg-white *),
body .team-on-page :focus-visible,
body .team-tab:focus-visible { --tw-ring-color: #f3e2a9; --tw-ring-offset-color: #15244b; }
`.trim();

/** The id to give the <style> element holding schemeCss(), so a page can find or switch it off. */
export const SCHEME_STYLE_ID = "team-scheme-css";

/** Extra CSS a scheme needs beyond its colors (only Midnight & gold has any), or "". */
export function schemeCss(theme: string | null | undefined): string {
  return theme === MIDNIGHT_SCHEME ? MIDNIGHT_CSS : "";
}
