# @team/shell

The shared TEAM header: cross-app navigation, admin menus, the **View as…** (impersonation) UI, and the server helpers that talk to the other TEAM apps. Used by Updates, Messages, Requests, HR, Voc hotline, Payroll and SMS, so a menu change is made once here instead of in every app.

## Installing in a Next.js app

Pin a tagged release:

```json
"dependencies": {
  "@team/shell": "git+https://github.com/robte425-code/team-shell.git#v1.4.0"
}
```

```js
// next.config.js — the package ships TypeScript source
transpilePackages: ["@team/shell"],
```

npm records it in the lockfile as `git+ssh://…`, but installs it as an HTTPS tarball, so Vercel and CI need no SSH key.

`npm test` runs the tests in `scripts/tests` (one sign-in and the automatic sign-in limit). To roll out a change, tag a new release here and bump the tag in each app.

## The header

`TeamHeader` is the whole header: logo, the cross-app links, the app's Admin menu (the app's own pages, then "All TEAM apps" with the Access and Backup hubs for super admins), and an account menu with who you are, **View as someone else…** and **Sign out**. It stays at the top while you scroll, and below 1024px the links and the Admin menu fold into a menu button.

```tsx
<TeamHeader
  homeHref="/"                         // or teamUrls().updates from the other apps
  LinkComponent={Link}
  pathname={pathname}
  links={updatesUserNav(pathname)}     // null while signed out
  adminSections={updatesAdminSections(pathname, { includeAppAdmin, includePlatformHub })}
  user={{ name, email, roleLabel: "Super admin" }}
  viewAs={isRealAdmin && !impersonating ? { realEmail, realName, currentEmail, isImpersonating } : null}
  onSignOut={() => signOut({ callbackUrl: "/login" })}
  banner={impersonating ? <ImpersonationBanner name={…} email={…} /> : null}
>
  {/* optional: shown inside the header under the bar, e.g. Updates' ticker */}
</TeamHeader>
```

The header spans the full window width. From 1024px its links always show, centred in the window and wrapping onto a second line if they don't fit on one; only below 1024px do they fold into the menu button. Pages use `pageContainer` from `@team/shell/ui` (up to 1200px, centred, the same side padding).

## Building blocks (`@team/shell/ui`)

The shared look as Tailwind classes and small React components, so every app's pages match: a neutral stone palette, near-black main buttons, blue links and focus rings, and green / amber / red / blue status labels. The apps' Tailwind content scan already includes this package's `src/`.

- Classes: `pageContainer`, `buttonClass()`, `input`, `select`, `textarea`, `card`, `table`, `link`, `chipTones`, `cx()`
- Components: `Button`, `Chip`, `PageHeader`, `Card`, `StatTiles` / `StatTile`, `SearchInput`, `FilterBar`, `Tabs` / `TabLinks`, `Field`, `Switch`, `EmptyState`, `InlineNotice`, `Avatar`, `SignInCard`
- Overlays: `SidePanel` (create and edit one thing at a time), `Dialog`, `ActionMenu` (the "⋯" row menu), `useConfirm()` (in place of `window.confirm`), and `NoticeProvider` / `useNotice()` for the "Saved" notice

Side panels and dialogs trap focus, close on Escape and return focus to where it was; menus work with the arrow keys.

## Static HTML pages (browser script)

For pages without a bundler (TEAM Payroll's `public/*.html`), `dist/team-shell.js` is a prebuilt script: an IIFE with React and ReactDOM bundled and `styles/team-shell.css` injected into the page (as a `<style>` placed first in `<head>`, so the page's own stylesheets can still override it). There is no separate CSS file. It renders the same components and nav config as the React apps, with their `variant="plain"` class names.

Install the package as above (no build step: the built file is committed), copy `node_modules/@team/shell/dist/team-shell.js` into the app's public folder (Payroll does this in `postinstall` and before `next build`), and load it:

```html
<div id="team-shell-root"></div>
<script src="./js/team-shell.js"></script>
<script>
  const shell = TeamShell.mount({
    mode: "admin",            // "admin" pages ask /api/impersonate who you are; "employee" pages
                              // pass /api/my-leave data in via shell.applyMyLeaveMeta(data)
    adminPage: "rates",       // highlights /rates.html in the Admin menu
    enableViewAs: true,       // View as… by employee id (/api/view-as-users, POST/DELETE /api/impersonate)
    onViewAsChange: () => window.location.assign("./my-leave.html"), // default: reload
  });
  // later, e.g. after a pay stub download:
  TeamShell.refreshPayrollNavBadge();
</script>
```

`mount()` returns a controller with `applyMyLeaveMeta(data)`, `updateBanner(data)`, `refreshFromImpersonateApi()` and `setGreeting()` (a no-op). It renders `TeamHeader` with `variant="plain"`: the impersonation banner, the cross-app nav with the Payroll unread badge (`/api/payroll-unread`), the Admin menu (`payrollAdminSections`, plus the Access/Backup hub for super admins when not viewing as someone), and the account menu with **View as…** and **Sign out** (`/logout`).

## Exports

| Import | What it is |
|---|---|
| `@team/shell` | `TeamHeader`, `ImpersonationBanner`, `UserNav`, `AdminNavDropdown`, `ViewAsDropdown`, `useViewAs`, nav config, impersonation types, greeting helpers |
| `@team/shell/ui` | The shared look: classes and building blocks (see above) |
| `@team/shell/nav-config` | Canonical nav order, app URLs (`teamUrls()`), per-app admin sections |
| `@team/shell/impersonation` | `team_impersonate` cookie name and shared types |
| `@team/shell/impersonate-client` | Client helpers for `/api/impersonate` |
| `@team/shell/internal-urls` | `internalAppOrigin()`: origins for calls that carry `TEAM_INTERNAL_ACCESS_SECRET` (explicit `NEXT_PUBLIC_*_URL` only, never a default) |
| `@team/shell/super-admin-server` | Server-side super-admin check against Updates |
| `@team/shell/payroll-unread-server` | Server-side unread pay-stub check against Payroll |
| `@team/shell/messages-unread-server` | Server-side unread message count from Messages (see below) |
| `@team/shell/sms-unread-server` | Server-side count of new texts from SMS (see below) |
| `@team/shell/active-staff` | Server-side `onlyActiveStaff()` / `fetchActiveEmails()` / `isActiveStaffEmail()`: who HR lists as active, for View as and for sign-in with an address outside the TEAM domains; `avatarColorsByEmail()`: everyone's circle color (see below) |
| `@team/shell/avatar-colors` | Browser side of circle colors: `useAvatarColor(email)`, `loadAvatarColors()`, `avatarColorFor(email)`, `setAvatarColor()` (also exported from `@team/shell/ui`) |
| `@team/shell/team-sign-in-server` | Server-side one sign-in for all apps: sign-out record with HR, ending sessions signed out elsewhere, Microsoft sign-out URL (see below) |
| `@team/shell/emergency-sign-in-server` | Server-side emergency sign-in against HR: on/off, send a code, check a code (see below) |
| `@team/shell/appearance` | Server-side `sharedAppearance()` / `sharedColorScheme()`: the color scheme chosen in Updates, and `schemeCss()` for Midnight & gold (see below) |
| `@team/shell/styles/team-shell.css` | Header styles (plain class names) |
| `@team/shell/dist/team-shell.js` | Prebuilt browser script for static pages (see above) |

Each app implements `GET/POST/DELETE /api/impersonate` and `GET /api/view-as-users` itself, using the `team_impersonate` HttpOnly cookie. Impersonation is per app (per domain); it doesn't follow you across apps.

## The SMS link

SMS (texts to clients) is for super admins and the people on the Access hub's **SMS** pilot list. Each app asks Updates once with `teamAccessRemote(realEmail)`, which returns `{ superAdmin, sms }` from the same `/api/internal/is-super-admin` call `isSuperAdminEmailRemote` makes, and passes `{ showSms }` as the last argument of its `…UserNav()`. While viewing as someone the menu is theirs: the app also asks `teamAccessRemote(target.email)` and passes `showSms: real.sms && (!impersonating || viewed.sms)` (`smsLinkVisible()` is the same rule): the link opens SMS as the signed-in person, so they must be able to use it too. The SMS app has no view-as of its own, so the link still opens SMS as the signed-in person. The Payroll script takes `canUseSms` in its my-leave meta and in `real` of the impersonate status (without it, super admins only), and the viewed person's in `employeeCanUseSms` and `target.canUseSms` (without it, no SMS link while viewing as). An Updates that doesn't send `sms` yet counts super admins only. The link comes after Messages and opens `${NEXT_PUBLIC_SMS_URL}/appointments` (default https://team-sms.vercel.app). The SMS app's own menu is `smsUserNav()`. To show SMS to everyone later, pass `showSms: true`.

## The Messages badge

Every app's menu has a **Messages** link (last). `UserNav` puts a red dot on it, like the Payroll pay-stub dot, when the person has unread messages (the count is in its tooltip): it asks the app's own `GET /api/messages-unread` on load, every 30 seconds while the page is in use, every minute in a background tab or after 5 untouched minutes, and not at all after 15 untouched minutes (no click, key, scroll or mouse move in the page; see `src/idle-poll.ts`). Coming back to the tab or using the page again asks at once. Each ask reaches Messages' database (and the app's sign-in check, which can ask HR's), and Neon only lets a database sleep after about five quiet minutes, so a tab left open overnight must stop asking. Each app answers from the server with `fetchMessagesUnreadForEmail()`, which asks Messages' `GET /api/internal/unread` with `TEAM_INTERNAL_ACCESS_SECRET` (and needs `NEXT_PUBLIC_MESSAGES_URL`):

```ts
// app/api/messages-unread/route.ts → { unread, newest, chime }
import { fetchMessagesUnreadForEmail } from "@team/shell/messages-unread-server";
export async function GET() {
  const user = await getCurrentUser();
  if (!user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await fetchMessagesUnreadForEmail(user.email));
}
```

An app without the route shows no count. The Messages app itself fires `MESSAGES_UNREAD_EVENT` on `window` with its count so the badge changes as soon as messages are read.

**The chime.** When an answer's `newest` (the newest unread message's id) is newer than the last answer's, and Messages says `chime: true` (the person's choice in Messages → Notification settings, and not in their quiet hours), the menu plays the Messages chime (`@team/shell/chime`). It doesn't play on the first answer after a page loads, plays once per message across the app's tabs, and waits for the first click or key press (browsers allow sound only after one). `TeamHeader` turns it off while viewing as someone (`chime` prop; the Payroll script passes it). The Messages app answers its own route without `chime`, since its page plays the chime itself.

## The SMS dot

The **SMS** link gets the same red dot when the person has new texts: a client's reply they haven't opened, or a text to one of their clients that went out on its own (a reminder, a planned text) or didn't arrive. `UserNav` asks the app's own `GET /api/sms-unread`, at the same pace as Messages, and only when it shows the SMS link. Each app answers with `fetchSmsUnreadForEmail()`, for the same person as `/api/messages-unread`; it asks SMS' `GET /api/internal/unread` with `TEAM_INTERNAL_ACCESS_SECRET` and needs `NEXT_PUBLIC_SMS_URL` (no default: see `internalAppOrigin()`). Without the route or the URL there's no dot. SMS fires `SMS_UNREAD_EVENT` when texts are seen, and the menu fires it with each answer, so SMS' Texts and replies tab matches the menu. There's no chime: a reply already sends a Messages DM, which has one.

```ts
// app/api/sms-unread/route.ts → { unread }
import { fetchSmsUnreadForEmail } from "@team/shell/sms-unread-server";
```

## Server helpers for the other apps

Server only (route handlers, layouts, `getInitialProps`): they send `TEAM_INTERNAL_ACCESS_SECRET` to the origin from `internalAppOrigin()`, and return a safe fallback when it isn't configured or the other app can't be reached.

```ts
// View as: offer only people HR lists as active (HR's GET /api/internal/active-staff).
// Kept in memory for a minute, one shared refresh; everyone, if HR can't be asked.
import { onlyActiveStaff } from "@team/shell/active-staff";
const users = await onlyActiveStaff(allUsers, (u) => u.email);

// Sign-in gate: an address outside ALLOWED_DOMAIN (a Microsoft guest in TEAM's directory, such
// as someone with no TEAM mailbox) may sign in only while HR has it as an active person's work
// email. True, false, or null when HR can't be asked: treat null as no.
import { isActiveStaffEmail } from "@team/shell/active-staff";
const allowed = isAllowedDomain(email) || (await isActiveStaffEmail(email)) === true;

// The color scheme chosen in Updates (GET /api/internal/appearance), as CSS variables for <body>.
// Null when Updates can't be asked; the app's globals.css defaults apply then.
import { sharedColorScheme } from "@team/shell/appearance";
const scheme = await sharedColorScheme({ revalidate: 60 }); // App Router: Next's data cache
const scheme = await sharedColorScheme();                   // Pages Router / elsewhere: kept in memory for a minute

// The scheme's id too, for schemes that need more than colors. Midnight & gold turns every page
// navy: add schemeCss(theme) as a <style> while it's on ("" for every other scheme).
import { schemeCss, sharedAppearance } from "@team/shell/appearance";
const { theme, vars } = await sharedAppearance({ revalidate: 60 });
const extra = schemeCss(theme);
```

Give the `<style>` element the id `SCHEME_STYLE_ID` ("team-scheme-css"); static pages get `TeamShell.schemeCss` and `TeamShell.SCHEME_STYLE_ID` from the browser script.

With Midnight & gold, words that sit straight on the navy page need a hook class: `team-on-page` (white), `team-on-page-muted`, `team-on-page-accent` (gold) or `team-on-page-link`. `PageHeader`, `Tabs`, `TabLinks`, `Card` (and the `card` class), `buttonClass` / `buttonVariants` (`team-button-primary` turns gold on the page, `team-button-ghost` pale) and the header already carry theirs. Inside a white panel (`.team-card`, `.bg-white`) the hooks do nothing. Every `.team-card` turns cream, so a card you tint yourself (e.g. `cx(card, "bg-red-50")`) needs its own rule under `body[data-team-scheme="midnight"]`.

## Circle colors

Everyone picks the color of their initials circle in HR (My profile). HR gives each person a different color, picked at random to start, and lists it on `GET /api/internal/active-staff`: as each person's `avatarColor`, and as `colors` for everyone who hasn't left (people on leave included, who aren't in `users`).

`Avatar` and the header's account circle look the color up by email, so an app only has to serve the colors, signed-in only, at `GET /api/team/avatar-colors`:

```ts
// app/api/team/avatar-colors/route.ts
import { avatarColorsByEmail } from "@team/shell/active-staff";

export async function GET() {
  if (!(await getSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({ colors: await avatarColorsByEmail() });
}
```

The colors load on the first circle that asks, in one request shared by the page. A failed load is tried again after half a minute, and a tab left open picks up changed colors when it's looked at again after five minutes. Until then, and for people without one (anyone outside TEAM, or when HR can't be reached), circles keep their neutral look: dark gray, or a spot's own tones through `<Avatar neutralClassName="bg-stone-200 text-stone-700">`. For another size pass `size={null}` with the size in `className`; `children` go inside a circle (a presence dot). On the server, `avatarColorByName(name)` gives the color of the one active person with that name, for lists that know only a name. The initials are white on every color HR offers. `loadAvatarColorsData()` gives the route's whole answer through the same request (HR also sends colors by employee id). Static pages use `TeamShell.loadAvatarColors()` and then `TeamShell.avatarColorFor(email)`.

## One sign-in for all apps

Signing in to any TEAM app signs you in to all of them, and signing out of any signs you out of all of them (and of Microsoft in that browser).

- **Sign-in pages** use `useTeamAutoSignIn` (`@team/shell/ui`): arriving signed out goes straight through Microsoft (silently if already signed in there, else Microsoft's page once per tab). It shows the button instead right after signing out (`?signedOut=1`), after "no access", or while emergency sign-in is on. After 3 automatic tries in 2 minutes in a tab it stops and shows the button, so an app that keeps sending people back can't loop (Microsoft blocks a loop with AADSTS50196 for every TEAM app, since they share one app registration). `useTeamAutoSignInState` also says when it `stopped`, so the page can show `AUTO_SIGN_IN_STOPPED_TEXT` by the button. The button uses `signInWithMicrosoft`.
- **Sign out** with `teamSignOut(signOut)`. It calls the app's `POST /api/sign-out`, which uses `recordTeamSignOutRemote` (HR keeps when each person last signed out) and answers with `microsoftSignOutUrl(signedOutLandingUrl())`, or just the landing page while emergency sign-in is on.
- **Every app's jwt callback** calls `teamSessionSignedOut(token, account)` (`@team/shell/team-sign-in-server`) and ends the session when the person has signed out of any app since it started. HR is asked at most every 30 seconds per person; if HR can't be asked, sessions stay. The sign-in time is kept on the token as `teamSignedInAt` (ms), its own name so it can't clash with an app's own fields (Voc hotline keeps `signedInAt` in seconds for its 7-day limit).
- **Azure:** each app's `<site>/login` must be a redirect URI on the app registration, so Microsoft can send people back after signing out. Otherwise Microsoft shows its own "You signed out" page.

```ts
import { teamSessionSignedOut } from "@team/shell/team-sign-in-server";
if (await teamSessionSignedOut(token, account)) throw new Error("Signed out of the TEAM apps; sign in again.");
```

HR uses its own code (`lib/teamSignOut.js`); Payroll has CommonJS copies.

## Emergency sign-in

For when Microsoft sign-in is down. HR emails a one-time code to the person's personal email (staff add and confirm it on HR → My profile, or HR admins set it) and checks it; HR admins turn it on from HR's Emergency sign-in page (HR admin menu) for a set time (4 hours to 3 days), after which it turns itself off; there's nothing to set or redeploy, and every app follows within a minute. Turning it off also stops codes already sent and ends the sign-ins they started. (`EMERGENCY_SIGN_IN` on HR remains only as a last-resort override.) A code (8 digits) is good for one app, once, for 10 minutes, and a sign-in made with one lasts at most 12 hours. Each app:

```ts
// GET → { enabled }, POST { email } → always { ok: true } (503 when off), so nobody learns who works here.
import { clientIpFrom, emergencySignInEnabledRemote, requestEmergencyCodeRemote } from "@team/shell/emergency-sign-in-server";

// NextAuth: a credentials provider with id "emergency-code" ({ email, code }); the signIn callback still decides access.
import { verifyEmergencyCodeRemote } from "@team/shell/emergency-sign-in-server";
const user = await verifyEmergencyCodeRemote({ email, app: "payroll", code, ip: clientIpFrom(req?.headers) }); // null unless the code is right

// NextAuth jwt callback: code sign-ins end after 12 hours, or as soon as HR's switch is off.
import { emergencySessionEnded } from "@team/shell/emergency-sign-in-server";
if (await emergencySessionEnded(token, account)) throw new Error("Emergency sign-in session ended.");

// Sign-in page: wait for the status before sending people to Microsoft, and skip that while it's on.
import { EmergencySignIn, useEmergencySignIn } from "@team/shell/ui";
const emergency = useEmergencySignIn(); // "loading" | "on" | "off"
{emergency === "on" ? <EmergencySignIn appName="Payroll" signIn={signIn} callbackUrl={callbackUrl} /> : null}
```

HR decides what a TEAM address is, since it sends the codes: for an address outside HR's `ALLOWED_DOMAIN` it answers the status `not_team_address` instead of quietly sending nothing (people often type their personal address, since that's where the code goes). Each app passes HR's answer on with `emergencyCodeReply()`, which turns it into a 400 the form explains, `off` into a 503, and everything else into `{ ok: true }`. The answer reflects only the domain rule, never who works here:

```ts
import { emergencyCodeReply, requestEmergencyCodeRemote } from "@team/shell/emergency-sign-in-server";
const status = await requestEmergencyCodeRemote({ email: body.email, app: "requests", ip: clientIpFrom(req.headers) });
if (status !== "sent") console.warn(`[emergency-sign-in] Requests code not sent: ${status}`);
const reply = emergencyCodeReply(status);
return NextResponse.json(reply.body, { status: reply.status });
```

HR calls its own code directly rather than these helpers.

Updates serves the appearance endpoint and HR serves the active-staff one, so neither calls its own. TEAM Payroll's server code is CommonJS JavaScript (`require`) and can't load these TypeScript modules, so it keeps its own copy of the active-staff check in `lib/active-staff.js`.

## Development

```bash
npm install
npm run typecheck
npm run build:script   # rebuild dist/team-shell.js after changing src/ or styles/
npm run check:dist     # fails if the committed dist/team-shell.js is stale
```

`dist/team-shell.js` is generated by `scripts/build-script.mjs` (esbuild, entry `src/script/mount.tsx`) and committed, because apps install from git without building. Any change to `src/` or `styles/` needs `npm run build:script` and the rebuilt file in the same commit; run `npm run check:dist` before tagging.

This repo is public: keep secrets, people's names and internal data out of it. App URLs are fine (they're public).
