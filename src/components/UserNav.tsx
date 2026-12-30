"use client";

import { useEffect, useState } from "react";
import type { ElementType } from "react";
import type { UserNavLink } from "../nav-config";
import { chimeReady, claimChime, menuChimeFor, playChime, unlockChime } from "../chime";
import { MENU_POLL_ACTIVE_MS, menuPollDelay, PAGE_USE_EVENTS } from "../idle-poll";
import {
  MESSAGES_NAV_KEY,
  MESSAGES_UNREAD_API_PATH,
  PAYROLL_NAV_KEY,
  PAYROLL_UNREAD_API_PATH,
  SMS_NAV_KEY,
  SMS_UNREAD_API_PATH,
} from "../nav-config";

const LINK_CLASS = {
  bar:
    "whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600",
  stack:
    "flex items-center rounded-lg px-3 py-2.5 text-[15px] font-medium text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600",
};
const ACTIVE_CLASS = "bg-stone-100 font-semibold text-stone-900";

const unreadPayrollClass =
  "bg-emerald-50 text-emerald-900 ring-1 ring-inset ring-emerald-300 after:ml-1.5 after:inline-block after:h-2 after:w-2 after:rounded-full after:bg-emerald-600 after:align-middle";

function usePayrollUnread(refreshKey?: string) {
  const [hasUnread, setHasUnread] = useState(false);
  const [title, setTitle] = useState<string | undefined>();

  useEffect(() => {
    let cancelled = false;
    fetch(PAYROLL_UNREAD_API_PATH, { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const unread = Boolean(data.hasUnreadPayStub);
        setHasUnread(unread);
        setTitle(
          unread && data.checkDate
            ? `New pay stub for ${String(data.checkDate).slice(0, 10)}`
            : unread
              ? "New pay stub available"
              : undefined
        );
      })
      .catch(() => {
        if (!cancelled) {
          setHasUnread(false);
          setTitle(undefined);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return { hasUnread, title };
}

/** Like the Payroll pay-stub dot, in red: unread messages, or new texts in SMS (the count is in the tooltip). */
const unreadMessagesClass =
  "bg-red-50 text-red-900 ring-1 ring-inset ring-red-300 after:ml-1.5 after:inline-block after:h-2 after:w-2 after:rounded-full after:bg-red-600 after:align-middle";

/** Window event the Messages app fires with its own count ({ detail: number }), so its badge moves at once. */
export const MESSAGES_UNREAD_EVENT = "team:messages-unread";

/**
 * The same for SMS' new texts. The menu also fires it with each answer it gets, so the SMS app's
 * own Texts and replies tab shows its dot at the same moment as the menu.
 */
export const SMS_UNREAD_EVENT = "team:sms-unread";

type UnreadSource = { path: string; event: string; announce?: boolean };
const MESSAGES_SOURCE: UnreadSource = { path: MESSAGES_UNREAD_API_PATH, event: MESSAGES_UNREAD_EVENT };
const SMS_SOURCE: UnreadSource = { path: SMS_UNREAD_API_PATH, event: SMS_UNREAD_EVENT, announce: true };

/**
 * The unread count for the Messages or SMS link: asked of this app's /api/messages-unread (or
 * /api/sms-unread) on load,
 * every 30 seconds while the page is in use, every minute in a background tab or after 5
 * untouched minutes, and not at all after 15 untouched minutes (see menuPollDelay). Coming
 * back to the tab, or using the page again after a slow spell, asks at once. An app without
 * the route simply shows no count.
 *
 * With `chime`, a newer unread message than the last answer plays the Messages chime, when
 * Messages says it's on for this person (their setting, and not in their quiet hours).
 */
function useUnreadCount({ path, event, announce }: UnreadSource, enabled: boolean, refreshKey?: string, chime = false) {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setUnread(0);
      return;
    }
    let cancelled = false;
    // The newest unread message in the last answer; null until the first one (no chime on load).
    let newest: number | null = null;
    // Whether Messages last said the chime is on: until it does, no sound system is started
    // (on a phone that could interrupt music).
    let wanted = false;
    const unlock = () => {
      if (wanted) unlockChime();
    };
    let timer: number | undefined;
    let lastUsed = Date.now();
    let lastAsked = 0;
    // The wait before the next ask; null while waiting for the page to be used again.
    let waiting: number | null = 0;
    const schedule = (ms: number) => {
      window.clearTimeout(timer);
      waiting = ms;
      timer = window.setTimeout(tick, ms);
    };
    const tick = () => {
      lastAsked = Date.now();
      load();
      const ms = menuPollDelay(document.visibilityState === "hidden", Date.now() - lastUsed);
      if (ms === null) {
        window.clearTimeout(timer);
        waiting = null;
      } else schedule(ms);
    };
    // Counts heard from the page: an answer asked for before one is older news, so it's dropped.
    let heard = 0;
    const load = () => {
      const before = heard;
      fetch(path, { credentials: "same-origin", cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (cancelled || !data) return;
          const n = Number(data.unread);
          const count = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
          if (heard === before) {
            setUnread(count);
            if (announce) window.dispatchEvent(new CustomEvent(event, { detail: count }));
          }
          wanted = data.chime === true;
          const chimed = menuChimeFor(newest, data);
          if (chime && chimed && chimeReady() && claimChime(chimed)) playChime();
          const latest = Number(data.newest);
          if (Number.isSafeInteger(latest) && latest >= 0) newest = latest;
        })
        .catch(() => undefined);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    // Using the page after a slow spell or a stop: back to the usual pace, asking now if the
    // last ask is that old (coming back to a tab also fires visibilitychange, which just asked).
    const onUse = () => {
      lastUsed = Date.now();
      if (document.visibilityState !== "visible" || waiting === MENU_POLL_ACTIVE_MS) return;
      const since = Date.now() - lastAsked;
      if (since >= MENU_POLL_ACTIVE_MS) tick();
      else {
        window.clearTimeout(timer);
        waiting = MENU_POLL_ACTIVE_MS;
        timer = window.setTimeout(tick, MENU_POLL_ACTIVE_MS - since);
      }
    };
    const onEvent = (e: Event) => {
      const n = Number((e as CustomEvent).detail);
      heard += 1;
      if (Number.isFinite(n)) setUnread(Math.max(0, Math.floor(n)));
    };
    const gestures = ["pointerdown", "keydown", "touchstart"] as const;
    if (chime) for (const g of gestures) window.addEventListener(g, unlock, { passive: true });
    tick();
    document.addEventListener("visibilitychange", onVisible);
    for (const e of PAGE_USE_EVENTS) window.addEventListener(e, onUse, { passive: true });
    window.addEventListener(event, onEvent);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      for (const e of PAGE_USE_EVENTS) window.removeEventListener(e, onUse);
      window.removeEventListener(event, onEvent);
      if (chime) for (const g of gestures) window.removeEventListener(g, unlock);
    };
  }, [path, event, announce, enabled, refreshKey, chime]);

  return unread;
}

export function UserNav({
  links,
  pathname,
  LinkComponent,
  refreshKey,
  variant = "tailwind",
  layout = "bar",
  onNavigate,
  chime = false,
}: {
  links: UserNavLink[];
  pathname: string;
  LinkComponent: ElementType<any>;
  /** Change when impersonation or session identity changes to refetch unread state. */
  refreshKey?: string;
  /**
   * "tailwind" (default): Tailwind utility classes, for the Next.js apps.
   * "plain": the class names in styles/team-shell.css (`.team-header-nav a`,
   * `aria-current="page"`, `.has-unread-paystub`), for static pages without Tailwind.
   */
  variant?: "tailwind" | "plain";
  /** "bar" (default): a row of pills. "stack": full-width rows, for the phone menu. */
  layout?: "bar" | "stack";
  /** Called when a link is followed (closes the phone menu). */
  onNavigate?: () => void;
  /** Play the Messages chime when a new unread message arrives (off while viewing as someone). */
  chime?: boolean;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Link = LinkComponent as any;
  const payrollUnread = usePayrollUnread(refreshKey);
  const hasMessagesLink = links.some((l) => l.navKey === MESSAGES_NAV_KEY);
  const messagesUnread = useUnreadCount(MESSAGES_SOURCE, hasMessagesLink, refreshKey, chime);
  const hasSmsLink = links.some((l) => l.navKey === SMS_NAV_KEY);
  const smsUnread = useUnreadCount(SMS_SOURCE, hasSmsLink, refreshKey);
  const plain = variant === "plain";
  const linkClass = LINK_CLASS[layout];

  return (
    <>
      {links.map((item) => {
        const isPayroll = item.navKey === PAYROLL_NAV_KEY;
        const isMessages = item.navKey === MESSAGES_NAV_KEY;
        const payrollDot = isPayroll && payrollUnread.hasUnread;
        const isSms = item.navKey === SMS_NAV_KEY;
        const messageCount = isMessages ? messagesUnread : isSms ? smsUnread : 0;
        const unreadClass = payrollDot
          ? plain
            ? "has-unread-paystub"
            : unreadPayrollClass
          : messageCount > 0
            ? plain
              ? "has-unread-messages"
              : unreadMessagesClass
            : "";
        const unreadTitle = payrollDot
          ? payrollUnread.title
          : messageCount > 0
            ? `${messageCount} ${isSms ? "new text" : "unread message"}${messageCount === 1 ? "" : "s"}`
            : undefined;
        const label =
          messageCount > 0 ? (
            <>
              {item.label}
              <span className="sr-only">{`, ${messageCount} ${isSms ? "new" : "unread"}`}</span>
            </>
          ) : (
            item.label
          );

        if (item.kind === "internal") {
          const active = item.isActive(pathname);
          return (
            <Link
              key={item.href + item.label}
              href={item.href}
              className={
                plain
                  ? unreadClass || undefined
                  : `${linkClass} ${active ? ACTIVE_CLASS : ""} ${unreadClass}`
              }
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              data-nav-key={plain ? item.navKey : undefined}
              title={unreadTitle}
            >
              {label}
            </Link>
          );
        }
        return (
          <a
            key={item.href + item.label}
            href={item.href}
            target={item.openInNewTab ? "_blank" : undefined}
            rel={item.openInNewTab ? "noopener noreferrer" : undefined}
            className={plain ? unreadClass || undefined : `${linkClass} ${unreadClass}`}
            data-nav-key={plain ? item.navKey : undefined}
            title={unreadTitle}
            onClick={onNavigate}
          >
            {label}
          </a>
        );
      })}
    </>
  );
}
