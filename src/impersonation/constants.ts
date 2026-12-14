/** HttpOnly cookie name — shared convention; each app sets it on its own origin. */
export const IMPERSONATE_COOKIE = "team_impersonate";

/** 8 hours */
export const IMPERSONATE_MAX_AGE_SECONDS = 8 * 60 * 60;

export const ADMIN_VIEW_STORAGE_KEY = "teamvoc-admin-view";

export interface ViewAsUser {
  email: string;
  displayName: string;
  /** App-specific id, for apps that switch by id (Payroll: employee id). */
  id?: string;
}

export interface ImpersonationStatus {
  canImpersonate: boolean;
  impersonating: boolean;
  /** `canUseSms`: may use SMS (super admin or SMS pilot); apps that don't send it show SMS to super admins only. */
  real: { email: string; name: string; isSuperAdmin?: boolean; canUseSms?: boolean };
  effective: { email: string; name: string; role: string };
  /** `canUseSms`: the viewed person may use SMS, so their menu shows it. Apps that don't send it: no SMS link. */
  target: { email: string; name: string; canUseSms?: boolean } | null;
}
