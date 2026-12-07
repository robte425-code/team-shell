/**
 * How often the menu asks for the Messages unread count.
 *
 * Every ask reaches a database (Messages', and the app's own sign-in check, which can ask
 * HR), and Neon only lets a database sleep, and stop costing money, after about five quiet
 * minutes. A tab left open overnight used to ask every 30 to 60 seconds all night, so those
 * databases never slept. Now the menu asks often while the page is in use, less often in a
 * background tab or once it's been left alone, and not at all after 15 untouched minutes,
 * until someone uses the page again.
 */
export const MENU_POLL_ACTIVE_MS = 30 * 1000;
/** In a background tab, or once the page has been untouched for a while. */
export const MENU_POLL_SLOW_MS = 60 * 1000;
/** Untouched this long (no click, key, scroll or mouse move in this page), it asks only slowly. */
export const MENU_POLL_FAST_FOR_MS = 5 * 60 * 1000;
/** Untouched this long, it stops asking until the page is used again. */
export const MENU_POLL_STOP_AFTER_MS = 15 * 60 * 1000;

/** What counts as using the page. */
export const PAGE_USE_EVENTS = ["pointerdown", "keydown", "mousemove", "touchstart", "wheel", "focus"] as const;

/** When the menu should ask next (ms), or null to wait until the page is used again. */
export function menuPollDelay(hidden: boolean, sinceUsedMs: number): number | null {
  if (sinceUsedMs >= MENU_POLL_STOP_AFTER_MS) return null;
  if (hidden || sinceUsedMs >= MENU_POLL_FAST_FOR_MS) return MENU_POLL_SLOW_MS;
  return MENU_POLL_ACTIVE_MS;
}
