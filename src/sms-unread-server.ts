import { INTERNAL_FETCH_TIMEOUT_MS, internalAppOrigin } from "./internal-urls";

/** unread: new texts to or from the person's clients that they haven't seen, for the SMS dot. */
export type SmsUnreadStatus = { unread: number };

const NONE: SmsUnreadStatus = { unread: 0 };

/**
 * Server only. How many new texts this sign-in email has in TEAM SMS (clients' replies, and
 * reminders and other texts that went out on their own), for the SMS dot in the top menu. Each
 * app serves it to its own pages at SMS_UNREAD_API_PATH (/api/sms-unread), for the same person
 * as /api/messages-unread. The menu only asks when it shows the SMS link.
 *
 * Asks SMS' GET /api/internal/unread with TEAM_INTERNAL_ACCESS_SECRET, only at the origin in
 * NEXT_PUBLIC_SMS_URL. Never throws; { unread: 0 } when SMS can't be asked.
 */
export async function fetchSmsUnreadForEmail(
  email: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<SmsUnreadStatus> {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized.includes("@")) return NONE;
  const secret = env.TEAM_INTERNAL_ACCESS_SECRET?.trim();
  if (!secret) return NONE;
  const base = internalAppOrigin("sms", env);
  if (!base) return NONE;
  try {
    const res = await fetch(`${base}/api/internal/unread?email=${encodeURIComponent(normalized)}`, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      signal: AbortSignal.timeout(INTERNAL_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return NONE;
    const unread = Number(((await res.json()) as { unread?: unknown }).unread);
    return { unread: Number.isFinite(unread) && unread > 0 ? Math.floor(unread) : 0 };
  } catch {
    return NONE;
  }
}
