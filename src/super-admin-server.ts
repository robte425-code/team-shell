import { INTERNAL_FETCH_TIMEOUT_MS, internalAppOrigin } from "./internal-urls";

/**
 * What Updates says about someone, from one call:
 * - `superAdmin`: on the super admin list (AppSuperAdmin table).
 * - `sms`: may use SMS: a super admin, or on the Access hub's SMS pilot list.
 */
export type TeamAccess = { superAdmin: boolean; sms: boolean };

const NO_ACCESS: Readonly<TeamAccess> = Object.freeze({ superAdmin: false, sms: false });

/** Reads Updates' answer. An Updates that predates the SMS list sends no `sms`: super admins only, as before. */
export function parseTeamAccess(data: unknown): TeamAccess {
  const body = data as { superAdmin?: unknown; sms?: unknown } | null;
  const superAdmin = body?.superAdmin === true;
  const sms = body?.sms === true || superAdmin;
  return { superAdmin, sms };
}

/** Live check against Updates. Fails closed: no access when Updates can't be asked or doesn't answer. */
export async function teamAccessRemote(
  email: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env
): Promise<TeamAccess> {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return { ...NO_ACCESS };
  const secret = env.TEAM_INTERNAL_ACCESS_SECRET?.trim();
  if (!secret) return { ...NO_ACCESS };
  const updatesBase = internalAppOrigin("updates", env);
  if (!updatesBase) return { ...NO_ACCESS };
  try {
    const url = `${updatesBase}/api/internal/is-super-admin?email=${encodeURIComponent(normalized)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      signal: AbortSignal.timeout(INTERNAL_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return { ...NO_ACCESS };
    return parseTeamAccess(await res.json());
  } catch {
    return { ...NO_ACCESS };
  }
}

/** Live super-admin check against Updates (AppSuperAdmin table). */
export async function isSuperAdminEmailRemote(
  email: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env
): Promise<boolean> {
  return (await teamAccessRemote(email, env)).superAdmin;
}
