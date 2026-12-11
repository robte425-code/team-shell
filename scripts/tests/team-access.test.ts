// One call to Updates says who's a super admin and who may use SMS (super admins + the SMS pilot list).
import assert from "node:assert/strict";
import {
  parseTeamAccess,
  teamAccessRemote,
} from "../../src/super-admin-server";

assert.deepEqual(parseTeamAccess({ superAdmin: true, sms: true }), {
  superAdmin: true,
  sms: true,
});
assert.deepEqual(
  parseTeamAccess({ superAdmin: false, sms: true }),
  { superAdmin: false, sms: true },
  "pilot user",
);
assert.deepEqual(parseTeamAccess({ superAdmin: false, sms: false }), {
  superAdmin: false,
  sms: false,
});
assert.deepEqual(
  parseTeamAccess({ superAdmin: true }),
  { superAdmin: true, sms: true },
  "older Updates: super admins keep SMS",
);
assert.deepEqual(
  parseTeamAccess({ superAdmin: false }),
  { superAdmin: false, sms: false },
  "older Updates: nobody else",
);
assert.deepEqual(
  parseTeamAccess({ superAdmin: true, sms: false }),
  { superAdmin: true, sms: true },
  "super admins always",
);
assert.deepEqual(
  parseTeamAccess({ superAdmin: "yes", sms: "yes" }),
  { superAdmin: false, sms: false },
  "only true counts",
);
assert.deepEqual(parseTeamAccess(null), { superAdmin: false, sms: false });

const none = { superAdmin: false, sms: false };
const env = (extra: Record<string, string> = {}) =>
  ({
    TEAM_INTERNAL_ACCESS_SECRET: "s3cret",
    NEXT_PUBLIC_UPDATES_URL: "https://updates.example.com",
    ...extra,
  }) as unknown as NodeJS.ProcessEnv;

const realFetch = globalThis.fetch;
let asked = "";
let answer: { status: number; body: unknown } = {
  status: 200,
  body: { superAdmin: false, sms: true },
};
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  asked = String(input);
  assert.equal(
    (init?.headers as Record<string, string>).Authorization,
    "Bearer s3cret",
  );
  return new Response(JSON.stringify(answer.body), { status: answer.status });
}) as typeof fetch;

async function main() {
  try {
    assert.deepEqual(await teamAccessRemote(" Pat@Example.com ", env()), {
      superAdmin: false,
      sms: true,
    });
    assert.equal(
      asked,
      "https://updates.example.com/api/internal/is-super-admin?email=pat%40example.com",
    );
    assert.deepEqual(await teamAccessRemote("", env()), none, "no email");
    const changed = await teamAccessRemote("", env());
    changed.sms = true;
    assert.deepEqual(await teamAccessRemote("", env()), none, "a caller changing one answer doesn't change the next");
    assert.deepEqual(
      await teamAccessRemote(
        "pat@example.com",
        env({ TEAM_INTERNAL_ACCESS_SECRET: "" }),
      ),
      none,
      "no secret",
    );
    answer = { status: 500, body: { superAdmin: true, sms: true } };
    assert.deepEqual(
      await teamAccessRemote("pat@example.com", env()),
      none,
      "error: fail closed",
    );
    globalThis.fetch = (async () => {
      throw new Error("down");
    }) as typeof fetch;
    assert.deepEqual(
      await teamAccessRemote("pat@example.com", env()),
      none,
      "unreachable: fail closed",
    );
  } finally {
    globalThis.fetch = realFetch;
  }
  console.log("team-access: ok");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
