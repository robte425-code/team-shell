export const DEFAULT_UPDATES_URL = "https://teamvoc-updates.vercel.app";
export const DEFAULT_REQUESTS_URL = "https://team-requests.vercel.app";
export const DEFAULT_VOC_HOTLINE_URL = "https://voc-hotline-nine.vercel.app";
export const DEFAULT_HR_URL = "https://team-hr.vercel.app";
export const DEFAULT_PAYROLL_URL = "https://team-payroll.vercel.app/my-leave.html";
export const DEFAULT_MESSAGES_URL = "https://team-messages.vercel.app";
export const DEFAULT_SMS_URL = "https://team-sms.vercel.app";

export const PAYROLL_NAV_KEY = "payroll";
export const PAYROLL_UNREAD_API_PATH = "/api/payroll-unread";

export const MESSAGES_NAV_KEY = "messages";
/** Each app answers this with { unread } for the signed-in person (see messages-unread-server). */
export const MESSAGES_UNREAD_API_PATH = "/api/messages-unread";

export const SMS_NAV_KEY = "sms";
/** Each app answers this with { unread } for the signed-in person (see sms-unread-server). */
export const SMS_UNREAD_API_PATH = "/api/sms-unread";

export type UserNavLink =
  | {
      kind: "internal";
      href: string;
      label: string;
      isActive: (path: string) => boolean;
      navKey?: string;
    }
  | { kind: "external"; href: string; label: string; openInNewTab?: boolean; navKey?: string };

export type AdminNavItem = {
  href: string;
  label: string;
  isActive?: (path: string) => boolean;
  external?: boolean;
  separatorBefore?: boolean;
};

export type AdminNavSection = {
  label: string;
  items: AdminNavItem[];
};

export function teamUrls(env: NodeJS.ProcessEnv = process.env) {
  return {
    updates: env.NEXT_PUBLIC_UPDATES_URL || DEFAULT_UPDATES_URL,
    requests: env.NEXT_PUBLIC_REQUESTS_URL || DEFAULT_REQUESTS_URL,
    vocHotline: env.NEXT_PUBLIC_VOC_HOTLINE_URL || DEFAULT_VOC_HOTLINE_URL,
    hr: env.NEXT_PUBLIC_HR_URL || DEFAULT_HR_URL,
    payroll: env.NEXT_PUBLIC_PAYROLL_URL || DEFAULT_PAYROLL_URL,
    messages: env.NEXT_PUBLIC_MESSAGES_URL || DEFAULT_MESSAGES_URL,
    sms: env.NEXT_PUBLIC_SMS_URL || DEFAULT_SMS_URL,
  };
}

export const PLATFORM_HUB_SECTION_LABEL = "All TEAM apps";

/** Access hub + Backup hub — their own "All TEAM apps" section when includePlatformHub (super admin). */
export function platformHubAdminItems(
  env?: NodeJS.ProcessEnv,
  onUpdatesApp = false
): AdminNavItem[] {
  const updatesBase = teamUrls(env).updates.replace(/\/$/, "");
  if (onUpdatesApp) {
    return [
      {
        href: "/manage/access",
        label: "Access hub",
        isActive: (p) => p.startsWith("/manage/access"),
      },
      {
        href: "/manage/backup",
        label: "Backup hub",
        isActive: (p) => p.startsWith("/manage/backup"),
      },
    ];
  }
  return [
    {
      href: `${updatesBase}/manage/access`,
      label: "Access hub",
      external: true,
    },
    {
      href: `${updatesBase}/manage/backup`,
      label: "Backup hub",
      external: true,
    },
  ];
}

/**
 * An app's Admin menu: its own section (when the person is an admin of the app), then
 * "All TEAM apps" with the Access and Backup hubs (super admins, not while viewing as someone).
 */
function adminMenu(
  appLabel: string,
  appItems: AdminNavItem[],
  options: { includePlatformHub?: boolean; includeAppAdmin?: boolean } | undefined,
  env?: NodeJS.ProcessEnv,
  onUpdatesApp = false
): AdminNavSection[] {
  const sections: AdminNavSection[] = [];
  if (options?.includeAppAdmin !== false && appItems.length > 0) {
    sections.push({ label: appLabel, items: appItems });
  }
  if (options?.includePlatformHub) {
    sections.push({ label: PLATFORM_HUB_SECTION_LABEL, items: platformHubAdminItems(env, onUpdatesApp) });
  }
  return sections;
}

/** First nav item — TEAM Updates home. Internal on the Updates app, external elsewhere. */
export function dashboardNavLink(
  env?: NodeJS.ProcessEnv,
  onUpdatesApp = false
): UserNavLink {
  const urls = teamUrls(env);
  if (onUpdatesApp) {
    return {
      kind: "internal",
      href: "/",
      label: "Dashboard",
      isActive: (p) => p === "/",
    };
  }
  return {
    kind: "external",
    href: urls.updates,
    label: "Dashboard",
  };
}

/** The Messages link, external everywhere but the Messages app. */
function messagesNavLink(env?: NodeJS.ProcessEnv): UserNavLink {
  return { kind: "external", href: teamUrls(env).messages, label: "Messages", navKey: MESSAGES_NAV_KEY };
}

/**
 * Who sees SMS in the menu: super admins and the Access hub's SMS pilot list. Each app asks
 * `teamAccessRemote(email)` and passes `showSms`: the signed-in person's access, and while viewing
 * as someone, theirs too (their menu, as they see it; the link opens SMS as you, so both).
 */
export type UserNavOptions = { showSms?: boolean };

/**
 * The rule for the SMS link. Signed in as yourself: you may use SMS (`canUseSms`, or a super admin
 * when the app doesn't say). Viewing as someone: what they'd see, `viewedCanUseSms` (no link when
 * the app doesn't say), and only if you may use SMS too, since the link opens SMS as you.
 */
export function smsLinkVisible(a: {
  isRealSuperAdmin: boolean;
  canUseSms?: boolean;
  impersonating: boolean;
  viewedCanUseSms?: boolean;
}): boolean {
  const youCan = a.canUseSms === true || a.isRealSuperAdmin;
  if (a.impersonating) return youCan && a.viewedCanUseSms === true;
  return youCan;
}

/** The SMS link (appointment reminder texts), after Messages; only when `showSms`. */
function smsNavLinks(env: NodeJS.ProcessEnv | undefined, options: UserNavOptions | undefined): UserNavLink[] {
  if (!options?.showSms) return [];
  return [{ kind: "external", href: `${teamUrls(env).sms.replace(/\/$/, "")}/appointments`, label: "SMS", navKey: SMS_NAV_KEY }];
}

/** Canonical user nav order: Dashboard → Requests → Phone book → Voc hotline → Payroll → HR → Messages (→ SMS) */
export function updatesUserNav(pathname: string, env?: NodeJS.ProcessEnv, options?: UserNavOptions): UserNavLink[] {
  const urls = teamUrls(env);
  return [
    dashboardNavLink(env, true),
    { kind: "external", href: urls.requests, label: "Requests" },
    {
      kind: "internal",
      href: "/phone-book",
      label: "Phone book",
      isActive: (p) => p.startsWith("/phone-book"),
    },
    { kind: "external", href: urls.vocHotline, label: "Voc hotline" },
    { kind: "external", href: urls.payroll, label: "Payroll", navKey: PAYROLL_NAV_KEY },
    { kind: "external", href: urls.hr, label: "HR" },
    messagesNavLink(env),
    ...smsNavLinks(env, options),
  ];
}

export function requestsUserNav(
  isAgent: boolean,
  pathname: string,
  env?: NodeJS.ProcessEnv,
  options?: UserNavOptions
): UserNavLink[] {
  const urls = teamUrls(env);
  return [
    dashboardNavLink(env, false),
    {
      kind: "internal",
      href: isAgent ? "/dashboard" : "/my-tickets",
      label: "Requests",
      isActive: (p) =>
        p === "/dashboard" ||
        p.startsWith("/dashboard/") ||
        p === "/my-tickets" ||
        p.startsWith("/my-tickets/") ||
        p.startsWith("/tickets") ||
        p.startsWith("/admin"),
    },
    { kind: "external", href: `${urls.updates}/phone-book`, label: "Phone book" },
    { kind: "external", href: urls.vocHotline, label: "Voc hotline" },
    { kind: "external", href: urls.payroll, label: "Payroll", navKey: PAYROLL_NAV_KEY },
    { kind: "external", href: urls.hr, label: "HR" },
    messagesNavLink(env),
    ...smsNavLinks(env, options),
  ];
}

export function hrUserNav(pathname: string, env?: NodeJS.ProcessEnv, options?: UserNavOptions): UserNavLink[] {
  const urls = teamUrls(env);
  return [
    dashboardNavLink(env, false),
    { kind: "external", href: urls.requests, label: "Requests" },
    { kind: "external", href: `${urls.updates.replace(/\/$/, "")}/phone-book`, label: "Phone book" },
    { kind: "external", href: urls.vocHotline, label: "Voc hotline" },
    { kind: "external", href: urls.payroll, label: "Payroll", navKey: PAYROLL_NAV_KEY },
    {
      kind: "internal",
      href: "/",
      label: "HR",
      isActive: () => true,
    },
    messagesNavLink(env),
    ...smsNavLinks(env, options),
  ];
}

export function vocHotlineUserNav(pathname: string, env?: NodeJS.ProcessEnv, options?: UserNavOptions): UserNavLink[] {
  const urls = teamUrls(env);
  return [
    dashboardNavLink(env, false),
    { kind: "external", href: urls.requests, label: "Requests" },
    { kind: "external", href: `${urls.updates}/phone-book`, label: "Phone book" },
    {
      kind: "internal",
      href: "/",
      label: "Voc hotline",
      isActive: (p) => p === "/" || p.startsWith("/chat"),
    },
    { kind: "external", href: urls.payroll, label: "Payroll", navKey: PAYROLL_NAV_KEY },
    { kind: "external", href: urls.hr, label: "HR" },
    messagesNavLink(env),
    ...smsNavLinks(env, options),
  ];
}

/** Payroll's own pages are static HTML; its home is My time off. */
export function payrollUserNav(pathname: string, env?: NodeJS.ProcessEnv, options?: UserNavOptions): UserNavLink[] {
  const urls = teamUrls(env);
  return [
    dashboardNavLink(env, false),
    { kind: "external", href: urls.requests, label: "Requests" },
    { kind: "external", href: `${urls.updates.replace(/\/$/, "")}/phone-book`, label: "Phone book" },
    { kind: "external", href: urls.vocHotline, label: "Voc hotline" },
    {
      kind: "internal",
      href: "/my-leave.html",
      label: "Payroll",
      isActive: () => true,
      navKey: PAYROLL_NAV_KEY,
    },
    { kind: "external", href: urls.hr, label: "HR" },
    messagesNavLink(env),
    ...smsNavLinks(env, options),
  ];
}

/** The Messages app: its own link is internal. */
export function messagesUserNav(pathname: string, env?: NodeJS.ProcessEnv, options?: UserNavOptions): UserNavLink[] {
  const urls = teamUrls(env);
  return [
    dashboardNavLink(env, false),
    { kind: "external", href: urls.requests, label: "Requests" },
    { kind: "external", href: `${urls.updates.replace(/\/$/, "")}/phone-book`, label: "Phone book" },
    { kind: "external", href: urls.vocHotline, label: "Voc hotline" },
    { kind: "external", href: urls.payroll, label: "Payroll", navKey: PAYROLL_NAV_KEY },
    { kind: "external", href: urls.hr, label: "HR" },
    {
      kind: "internal",
      href: "/",
      label: "Messages",
      isActive: (p) => p === "/" || p.startsWith("/c/"),
      navKey: MESSAGES_NAV_KEY,
    },
    ...smsNavLinks(env, options),
  ];
}

/** The SMS app: every link external but its own, which is always shown there. */
export function smsUserNav(pathname: string, env?: NodeJS.ProcessEnv): UserNavLink[] {
  const urls = teamUrls(env);
  return [
    dashboardNavLink(env, false),
    { kind: "external", href: urls.requests, label: "Requests" },
    { kind: "external", href: `${urls.updates.replace(/\/$/, "")}/phone-book`, label: "Phone book" },
    { kind: "external", href: urls.vocHotline, label: "Voc hotline" },
    { kind: "external", href: urls.payroll, label: "Payroll", navKey: PAYROLL_NAV_KEY },
    { kind: "external", href: urls.hr, label: "HR" },
    messagesNavLink(env),
    { kind: "internal", href: "/appointments", label: "SMS", isActive: () => true, navKey: SMS_NAV_KEY },
  ];
}

/**
 * Messages' admin pages: All messages (every message; super admins only) and Settings (such as
 * which channels keep their messages). `includeAllMessages: false` leaves All messages out, for
 * people who may manage channels but not read everything.
 */
export function messagesAdminSections(
  pathname: string,
  env?: NodeJS.ProcessEnv,
  options?: { includePlatformHub?: boolean; includeAppAdmin?: boolean; includeAllMessages?: boolean }
): AdminNavSection[] {
  const items: AdminNavItem[] = [
    ...(options?.includeAllMessages === false
      ? []
      : [{ href: "/admin", label: "All messages", isActive: (p: string) => p === "/admin" || p === "/admin/" }]),
    { href: "/admin/settings", label: "Settings", isActive: (p) => p === "/admin/settings" || p.startsWith("/admin/settings/") },
  ];
  return adminMenu("Messages", items, options, env);
}

export function updatesAdminSections(
  _pathname: string,
  options?: { includePlatformHub?: boolean; includeAppAdmin?: boolean }
): AdminNavSection[] {
  return adminMenu("Updates", updatesAdminItems(), options, undefined, true);
}

/** Updates' own admin pages (the Admin menu and the side menu of its admin area). */
export function updatesAdminItems(): AdminNavItem[] {
  return [
    {
      href: "/manage/updates",
      label: "Updates and reminders",
      isActive: (p) => p.startsWith("/manage/updates") || p.startsWith("/manage/archived-updates"),
    },
    {
      href: "/manage/key-dates",
      label: "Key dates",
      isActive: (p) => p.startsWith("/manage/key-dates") || p.startsWith("/manage/archived-key-dates"),
    },
    { href: "/manage/reminders", label: "Inactivity reminders", isActive: (p) => p.startsWith("/manage/reminders") },
    { href: "/manage/ticker", label: "Ticker", isActive: (p) => p.startsWith("/manage/ticker") },
    { href: "/manage/popup", label: "Pop-up message", isActive: (p) => p.startsWith("/manage/popup") },
    { href: "/manage/appearance", label: "Appearance", isActive: (p) => p.startsWith("/manage/appearance") },
    { href: "/manage/usage-stats", label: "Usage stats", isActive: (p) => p.startsWith("/manage/usage-stats") },
  ];
}

export function requestsAdminSections(
  pathname: string,
  env?: NodeJS.ProcessEnv,
  options?: { includePlatformHub?: boolean; includeAppAdmin?: boolean }
): AdminNavSection[] {
  const items: AdminNavItem[] = [{ href: "/admin", label: "Settings", isActive: (p) => p.startsWith("/admin") }];
  return adminMenu("Requests", items, options, env);
}

export function payrollAdminSections(
  env?: NodeJS.ProcessEnv,
  options?: { includePlatformHub?: boolean; includeAppAdmin?: boolean }
): AdminNavSection[] {
  const items: AdminNavItem[] = [
    { href: "/my-leave.html", label: "My time off", isActive: (p) => p === "/my-leave.html" },
    {
      href: "/index.html",
      label: "Analyzer",
      isActive: (p) => p === "/" || p === "/index.html",
    },
    { href: "/payroll-data.html", label: "Analytics", isActive: (p) => p === "/payroll-data.html" },
    { href: "/cases.html", label: "Case referrals", isActive: (p) => p === "/cases.html" },
    { href: "/rates.html", label: "Pay rates", isActive: (p) => p === "/rates.html" },
    { href: "/leave.html", label: "PTO & sick time", isActive: (p) => p === "/leave.html" },
    { href: "/pay-stubs.html", label: "Pay stubs", isActive: (p) => p === "/pay-stubs.html" },
  ];
  return adminMenu("Payroll", items, options, env);
}

export function hrAdminSections(
  pathname: string,
  env?: NodeJS.ProcessEnv,
  options?: { includePlatformHub?: boolean; includeAppAdmin?: boolean }
): AdminNavSection[] {
  const items: AdminNavItem[] = [
    { href: "/admin/employees", label: "Employees", isActive: (p) => p.startsWith("/admin/employees") },
    {
      href: "/admin/onboarding",
      label: "Onboarding",
      isActive: (p) => p.startsWith("/admin/onboarding"),
    },
    {
      href: "/admin/acknowledgements",
      label: "Sign-off tracking",
      isActive: (p) => p.startsWith("/admin/acknowledgements"),
    },
  ];
  return adminMenu("HR", items, options, env);
}

export function vocHotlineAdminSections(
  pathname: string,
  env?: NodeJS.ProcessEnv,
  options?: { includePlatformHub?: boolean; includeAppAdmin?: boolean }
): AdminNavSection[] {
  const items: AdminNavItem[] = [
    { href: "/", label: "Voc hotline", isActive: (p) => p === "/" || p.startsWith("/chat") },
    { href: "/admin/usage", label: "Questions", isActive: (p) => p.startsWith("/admin/usage") },
    { href: "/admin/notes", label: "Best practices", isActive: (p) => p.startsWith("/admin/notes") },
    { href: "/admin/terminology", label: "Terminology", isActive: (p) => p.startsWith("/admin/terminology") },
    { href: "/admin/pages", label: "Pages and documents", isActive: (p) => p.startsWith("/admin/pages") },
    { href: "/admin/admins", label: "Settings", isActive: (p) => p.startsWith("/admin/admins") },
  ];
  return adminMenu("Voc hotline", items, options, env);
}
