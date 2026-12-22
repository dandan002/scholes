// Guest sign-in and cloud saves, against a stand-in for Supabase that follows the same rules.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_SUPABASE_URL = "https://stand-in.supabase.co";
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_stand_in";
const server = await createServer({ server: { port: 5198 }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

const uid = "00000000-0000-4000-8000-00000000000a";
let row = null, online = true, guests = 0;
const token = () => {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: uid, role: "authenticated", is_anonymous: true, exp: Date.now() / 1000 + 3600 | 0 })}.c2ln`;
};
const user = { id: uid, aud: "authenticated", role: "authenticated", is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: "2026-12-22T00:00:00Z" };
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

async function supabase(route) {
  const r = route.request(), url = new URL(r.url());
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  if (!online) return route.abort();
  const send = (status, body) => route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
  if (url.pathname.endsWith("/signup")) {
    guests++;
    return send(200, { access_token: token(), token_type: "bearer", expires_in: 3600, expires_at: Date.now() / 1000 + 3600 | 0, refresh_token: "r", user });
  }
  if (url.pathname.endsWith("/player_saves")) {
    const out = () => (row ? [{ state: row.state, revision: row.revision }] : []);
    if (r.method() === "GET") return send(200, out());
    const { state } = r.postDataJSON();
    if (r.method() === "POST") {
      if (row) return send(409, { code: "23505", message: "duplicate key" });
      row = { state, revision: 1 };
      return send(201, out());
    }
    if (url.searchParams.get("revision") !== `eq.${row?.revision}`) return send(200, []);
    row = { state, revision: row.revision + 1 };
    return send(200, out());
  }
  return send(200, {});
}

const page = await (await browser.newContext({ viewport: { width: 360, height: 640 } })).newPage();
await page.route("https://stand-in.supabase.co/**", supabase);
const ready = () => page.waitForFunction(() => window.scholes?.useGame.getState().booted && !document.querySelector(".loading"), null, { timeout: 90_000 });
const setGold = (gold) => page.evaluate((gold) => window.scholes.useGame.setState((s) => ({ progress: { ...s.progress, gold } })), gold);
const gold = () => page.evaluate(() => window.scholes.useGame.getState().progress.gold);
const wait = async (test, label) => {
  for (let i = 0; i < 100; i++) { if (await test()) return; await page.waitForTimeout(100); }
  assert.fail(label);
};

try {
  await page.goto("http://localhost:5198/");
  await ready();
  assert.equal(guests, 1, "a new player becomes a guest");

  await setGold(11);
  await wait(() => row?.state.gold === 11 && row.revision === 1, "first save creates a row");
  await setGold(22);
  await wait(() => row.state.gold === 22 && row.revision === 2, "second save updates it");

  online = false;
  await setGold(33);
  await page.waitForTimeout(2500);
  assert.equal(row.state.gold, 22, "nothing sent while offline");
  online = true;
  await page.reload();
  await ready();
  assert.equal(await gold(), 33, "offline progress survives a reload");
  assert.equal(guests, 1, "still the same guest");
  await setGold(34);
  await wait(() => row.state.gold === 34 && row.revision === 3, "and is sent once back online");

  // Another device gets ahead while this one has something unsent: the player chooses.
  row = { state: { ...row.state, gold: 500 }, revision: 9 };
  await setGold(35);
  await page.getByRole("alertdialog").waitFor({ timeout: 20_000 });
  assert.equal(row.state.gold, 500, "the other save is not overwritten without asking");
  await page.getByRole("button", { name: /The other one/ }).click();
  assert.equal(await gold(), 500);
  await setGold(501);
  await wait(() => row.state.gold === 501 && row.revision === 10, "saving carries on from the one they chose");

  row = { state: { ...row.state, gold: 1 }, revision: 20 };
  await setGold(502);
  await page.getByRole("button", { name: /This device/ }).click({ timeout: 20_000 });
  await wait(() => row.state.gold === 502 && row.revision === 21, "keeping this device replaces the other");
  console.log("Cloud save test passed");
} finally {
  await browser.close();
  await server.close();
}
