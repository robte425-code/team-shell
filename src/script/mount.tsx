/**
 * Browser-script build of the TEAM header for static HTML pages (TEAM Payroll's public/*.html).
 *
 * Built by `npm run build:script` into dist/team-shell.js (IIFE, React bundled, the CSS from
 * styles/team-shell.css injected). Loading it sets:
 *
 *   window.TeamShell = { mount, refreshPayrollNavBadge, loadAvatarColors, avatarColorFor, schemeCss, SCHEME_STYLE_ID }
 *
 * loadAvatarColors() resolves once everyone's circle colors are in (see ../avatar-colors);
 * avatarColorFor(email) then gives a person's "#rrggbb", or null. Pages use them to color their
 * own circles; the header colors its own.
 *
 * mount() renders into #team-shell-root using the package's own components and nav config,
 * and returns a controller the page drives with its own API data (see ShellController).
 */
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { avatarColorFor, loadAvatarColors } from "../avatar-colors";
import { ImpersonationBanner } from "../components/ImpersonationBanner";
import { TeamHeader } from "../components/TeamHeader";
import type { ViewAsChange } from "../components/ViewAsDropdown";
import type { ImpersonationStatus, ViewAsUser } from "../impersonation/constants";
import { payrollAdminSections, payrollUserNav, smsLinkVisible, teamUrls } from "../nav-config";
import { SCHEME_STYLE_ID, schemeCss } from "../appearance";

/** Replaced at build time with the contents of styles/team-shell.css. */
declare const __TEAM_SHELL_CSS__: string;

const ROOT_ID = "team-shell-root";
const STYLE_ID = "team-shell-styles";
const IMPERSONATE_API = "/api/impersonate";
const VIEW_AS_USERS_API = "/api/view-as-users";

/** Nav URLs are the built-in defaults: a static page has no NEXT_PUBLIC_* env. */
const ENV = {} as NodeJS.ProcessEnv;

export type MountOptions = {
  /** "admin" pages check /api/impersonate on load to decide the Admin menu. */
  mode?: "employee" | "admin";
  /** Highlights the matching Admin menu item: "index", "leave", "rates", "pay-stubs", … */
  adminPage?: string | null;
  enableViewAs?: boolean;
  /** Called after view-as starts or ends. Without it the page reloads. */
  onViewAsChange?: () => void | Promise<void>;
  /** Logo image URL (default ./assets/team-logo.png, relative to the page). */
  logoSrc?: string;
};

/** The shape /api/my-leave returns (only the fields the header reads). */
export type MyLeaveMeta = {
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  /** May use SMS: a super admin or on the SMS pilot list (teamAccessRemote(...).sms). */
  canUseSms?: boolean;
  /** While viewing as someone: whether that person may use SMS, so the menu shows what they see. */
  employeeCanUseSms?: boolean;
  effectiveIsAdmin?: boolean;
  impersonating?: boolean;
  employeeId?: string | number | null;
  employeeName?: string;
  employeeLoginEmail?: string;
  viewerEmployeeId?: string | number | null;
  viewerDisplayName?: string;
};

export type BannerData = {
  impersonating?: boolean;
  employeeName?: string;
  employeeLoginEmail?: string;
  target?: { name?: string; email?: string } | null;
};

export type ShellController = {
  /** Kept for API compatibility; the header shows no greeting. */
  setGreeting(name?: string): void;
  updateBanner(data: BannerData | null | undefined): void;
  applyMyLeaveMeta(data: MyLeaveMeta): void;
  refreshFromImpersonateApi(): Promise<boolean>;
};

type ShellState = {
  banner: { name: string; email: string } | null;
  viewAsVisible: boolean;
  adminVisible: boolean;
  includeAppAdmin: boolean;
  includePlatformHub: boolean;
  /** The SMS link in the menu: super admins and SMS pilot users, not while viewing as someone. */
  showSms: boolean;
  impersonating: boolean;
  realName: string;
  realEmail: string;
  /** The signed-in person, for the account menu. */
  userName: string;
  userEmail: string;
  userRole: string;
  currentEmail: string;
  viewerEmployeeId: string | null;
  activeEmployeeId: string | null;
  badgeKey: number;
};

type Store = {
  get(): ShellState;
  set(patch: Partial<ShellState>): void;
  subscribe(listener: () => void): () => void;
};

function createStore(initial: ShellState): Store {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...patch };
      // Commit synchronously, like the hand-written header's direct DOM updates.
      flushSync(() => listeners.forEach((l) => l()));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

let mounted: { root: Root; store: Store } | null = null;

function injectStyles() {
  if (typeof __TEAM_SHELL_CSS__ !== "string" || document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = __TEAM_SHELL_CSS__;
  // First in <head>, so the page's own stylesheets can still override it.
  document.head.insertBefore(style, document.head.firstChild);
}

function idOrNull(v: unknown): string | null {
  return v === undefined || v === null || v === "" ? null : String(v);
}

async function loadPayrollUsers(): Promise<ViewAsUser[]> {
  const r = await fetch(VIEW_AS_USERS_API, { credentials: "same-origin" });
  const text = await r.text();
  let data: { users?: unknown; error?: string } = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Could not load users");
  }
  if (!r.ok) throw new Error(data.error || "Could not load users");
  const users = Array.isArray(data.users) ? data.users : [];
  return users.map((u: { id?: unknown; displayName?: string; providerId?: string; loginEmail?: string }) => ({
    id: String(u.id),
    displayName: u.displayName || u.providerId || String(u.id),
    email: String(u.loginEmail || "").trim(),
  }));
}

/** Refetches the Payroll unread pay-stub state for the nav badge. */
function refreshPayrollNavBadge(): Promise<void> {
  if (mounted) {
    const { store } = mounted;
    store.set({ badgeKey: store.get().badgeKey + 1 });
  }
  return Promise.resolve();
}

function Shell({
  store,
  options,
  onViewAsChange,
}: {
  store: Store;
  options: MountOptions;
  onViewAsChange?: (change: ViewAsChange | { type: "stop" }) => Promise<void>;
}) {
  const s = useSyncExternalStore(store.subscribe, store.get, store.get);
  const updatesUrl = teamUrls(ENV).updates.replace(/\/$/, "");
  const adminPathname = options.adminPage ? `/${options.adminPage}.html` : "";
  const sections = payrollAdminSections(ENV, {
    includeAppAdmin: s.includeAppAdmin,
    includePlatformHub: s.includePlatformHub,
  });

  const viewAs =
    options.enableViewAs && s.viewAsVisible
      ? {
          identifyBy: "employeeId" as const,
          realEmail: s.realEmail,
          realName: s.realName,
          realUserId: s.viewerEmployeeId,
          currentEmail: s.currentEmail,
          currentUserId: s.activeEmployeeId,
          isImpersonating: s.impersonating,
          impersonateApiPath: IMPERSONATE_API,
          usersApiPath: VIEW_AS_USERS_API,
          loadUsers: loadPayrollUsers,
          onChange: onViewAsChange,
        }
      : null;

  return (
    <TeamHeader
      variant="plain"
      homeHref={`${updatesUrl}/`}
      logoSrc={options.logoSrc || "./assets/team-logo.png"}
      LinkComponent="a"
      pathname={window.location.pathname}
      adminPathname={adminPathname}
      links={payrollUserNav(window.location.pathname, ENV, { showSms: s.showSms })}
      refreshKey={String(s.badgeKey)}
      adminSections={s.adminVisible ? sections : []}
      user={{ name: s.userName, email: s.userEmail, roleLabel: s.userRole }}
      viewAs={viewAs}
      chime={!s.impersonating}
      signOutHref="/logout"
      banner={
        s.banner ? (
          <ImpersonationBanner
            variant="plain"
            name={s.banner.name}
            email={s.banner.email}
            apiPath={IMPERSONATE_API}
            onChange={onViewAsChange ? () => onViewAsChange({ type: "stop" }) : undefined}
          />
        ) : null
      }
    />
  );
}

function mount(options: MountOptions = {}): ShellController | null {
  const el = document.getElementById(ROOT_ID);
  if (!el) return null;
  injectStyles();

  const mode = options.mode || "employee";
  // As before: the Admin menu exists on admin pages and on pages with view-as.
  const adminNavAllowed = mode === "admin" || Boolean(options.enableViewAs);

  const store = createStore({
    banner: null,
    viewAsVisible: false,
    adminVisible: false,
    includeAppAdmin: true,
    includePlatformHub: false,
    showSms: false,
    impersonating: false,
    realName: "Yourself",
    realEmail: "",
    userName: "",
    userEmail: "",
    userRole: "",
    currentEmail: "",
    viewerEmployeeId: null,
    activeEmployeeId: null,
    badgeKey: 0,
  });

  function applyAdminNavAccess(a: {
    effectiveIsAdmin: boolean;
    isRealSuperAdmin: boolean;
    impersonating: boolean;
    /** May use SMS (super admin or SMS pilot). An app that doesn't send it: super admins only. */
    canUseSms?: boolean;
    /** While viewing as someone: whether they may use SMS. An app that doesn't send it: no link. */
    viewedCanUseSms?: boolean;
  }) {
    const includeAppAdmin = Boolean(a.effectiveIsAdmin);
    const includePlatformHub = Boolean(a.isRealSuperAdmin && !a.impersonating);
    store.set({
      includeAppAdmin,
      includePlatformHub,
      showSms: smsLinkVisible(a),
      adminVisible: adminNavAllowed && (includeAppAdmin || includePlatformHub),
    });
  }

  function updateBanner(data: BannerData | null | undefined) {
    if (data && data.impersonating) {
      store.set({
        banner: {
          name: data.employeeName || data.target?.name || "employee",
          email: data.employeeLoginEmail || data.target?.email || "",
        },
      });
    } else {
      store.set({ banner: null });
    }
  }

  const userOnChange = options.onViewAsChange;
  const onViewAsChange =
    typeof userOnChange === "function"
      ? async (change: ViewAsChange | { type: "stop" }) => {
          if (change.type === "stop") {
            store.set({ banner: null, impersonating: false, activeEmployeeId: null, currentEmail: "" });
          }
          try {
            await userOnChange();
          } catch (e) {
            console.error(e);
          }
          void refreshPayrollNavBadge();
        }
      : undefined; // the components reload the page

  const controller: ShellController = {
    setGreeting() {},
    updateBanner,
    applyMyLeaveMeta(data) {
      // While viewing as someone, the employee fields are theirs; the viewer is the admin.
      store.set(
        data.impersonating
          ? { userName: data.viewerDisplayName || store.get().userName }
          : { userName: data.employeeName || "", userEmail: data.employeeLoginEmail || "" }
      );
      store.set({ userRole: data.isSuperAdmin ? "Super admin" : data.isAdmin ? "Admin" : "" });
      if (data.isAdmin) {
        store.set({
          viewerEmployeeId: idOrNull(data.viewerEmployeeId),
          realName: data.viewerDisplayName || "Yourself",
          viewAsVisible: !data.impersonating,
        });
      }
      applyAdminNavAccess({
        effectiveIsAdmin: Boolean(data.effectiveIsAdmin),
        isRealSuperAdmin: Boolean(data.isSuperAdmin),
        impersonating: Boolean(data.impersonating),
        canUseSms: data.canUseSms,
        viewedCanUseSms: data.employeeCanUseSms,
      });
      const impersonating = Boolean(data.impersonating && data.employeeId);
      store.set({
        impersonating,
        activeEmployeeId: impersonating ? idOrNull(data.employeeId) : null,
        currentEmail: impersonating ? String(data.employeeLoginEmail || "") : "",
      });
      updateBanner(data);
      void refreshPayrollNavBadge();
    },
    async refreshFromImpersonateApi() {
      try {
        const r = await fetch(IMPERSONATE_API, { credentials: "same-origin", cache: "no-store" });
        const status: ImpersonationStatus | null = r.ok ? await r.json() : null;
        if (!status) return false;
        store.set({
          viewAsVisible: Boolean(status.canImpersonate),
          impersonating: Boolean(status.impersonating),
          realName: status.real?.name || "Yourself",
          realEmail: status.real?.email || "",
          currentEmail: status.target?.email || "",
        });
        if (status.real?.email) {
          store.set({
            userName: status.real.name || "",
            userEmail: status.real.email,
            userRole: status.real.isSuperAdmin ? "Super admin" : "Admin",
          });
        }
        applyAdminNavAccess({
          effectiveIsAdmin: status.effective?.role === "admin",
          isRealSuperAdmin: Boolean(status.real?.isSuperAdmin),
          impersonating: Boolean(status.impersonating),
          canUseSms: status.real?.canUseSms,
          viewedCanUseSms: status.target?.canUseSms,
        });
        updateBanner(
          status.impersonating && status.target
            ? { impersonating: true, employeeName: status.target.name, employeeLoginEmail: status.target.email }
            : { impersonating: false }
        );
        void refreshPayrollNavBadge();
        return true;
      } catch {
        return false;
      }
    },
  };

  if (mounted) mounted.root.unmount();
  el.innerHTML = "";
  const root = createRoot(el);
  mounted = { root, store };
  flushSync(() => root.render(<Shell store={store} options={options} onViewAsChange={onViewAsChange} />));

  if (mode === "admin") {
    void controller.refreshFromImpersonateApi().then((handled) => {
      if (!handled) applyAdminNavAccess({ effectiveIsAdmin: true, isRealSuperAdmin: false, impersonating: false });
    });
  }

  return controller;
}

(window as unknown as { TeamShell: unknown }).TeamShell = {
  mount,
  refreshPayrollNavBadge,
  loadAvatarColors,
  avatarColorFor,
  // Static pages add schemeCss(theme) as <style id={SCHEME_STYLE_ID}> for Midnight & gold ("" otherwise).
  schemeCss,
  SCHEME_STYLE_ID,
};
