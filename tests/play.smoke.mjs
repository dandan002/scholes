// Plays Scholes in a real browser, from the title screen to a day's wages and back again.
// Run with `npm run smoke`. Set SHOTS=folder to keep screenshots.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({ server: { port: 5199 }, logLevel: "error", envPrefix: "NO_CLOUD_" }); // never touches the real project
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const LIMIT = 90_000;
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
const until = (page, fn, arg, label) => page.waitForFunction(fn, arg, { timeout: LIMIT, polling: 100 })
  .catch(async () => { await shot(page, "stuck"); assert.fail(`never happened: ${label ?? fn}`); });
const game = (page, pick) => page.evaluate(`(${pick})(window.scholes.useGame.getState())`);
const where = (page) => page.evaluate(() => { const { x, y, z } = window.scholes.stage.player.group.position; return { x, y, z }; });
const tap = (page, name) => page.getByRole("button", { name }).click({ timeout: LIMIT });
const place = (page, x, z, y = 0) => page.evaluate(([x, y, z]) => {
  const p = window.scholes.stage.player;
  p.resetLinVel();
  p.group.position.set(x, y + 0.8, z);
}, [x, y, z]);
const settled = (page) => until(page, () => {
  const s = window.scholes;
  return s.stage.player?.group && !s.useGame.getState().fading && Math.abs(s.stage.player.group.position.y - 0.765) < 0.05;
}, null, "standing on the ground");

async function open(options) {
  const page = await (await browser.newContext(options)).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("http://localhost:5199/");
  await loaded(page);
  return { page, errors };
}
const loaded = (page) => until(page, () => window.scholes?.stage.player?.group && window.scholes.useGame.getState().booted && !document.querySelector(".loading"), null, "loaded");

/** Stand next to someone, press their button, and click through what they say. */
async function meet(page, id, x, z, y) {
  await place(page, x, z, y);
  await until(page, (id) => window.scholes.useGame.getState().near === id, id, `near ${id}`);
  await page.locator(".act").click();
}
async function listen(page) {
  while (await game(page, "(s) => s.talk && !(s.talk.choices.length && s.talk.line === s.talk.lines.length - 1)")) {
    await page.locator(".panel button").last().click();
  }
}
const phase = (page, p) => until(page, (p) => window.scholes.useGame.getState().day?.phase === p, p, `day reaches ${p}`);
async function price(page, label, value) {
  await page.getByRole("slider", { name: label }).fill(String(value));
}

try {
  // ---- A phone, played the way the tutorial asks.
  const { page, errors } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.waitForTimeout(1200);
  await shot(page, "01-title");
  await tap(page, "Begin");
  for (let i = 0; i < 6; i++) {
    await until(page, (i) => window.scholes.useGame.getState().film === i, i, `film shot ${i}`);
    await page.waitForTimeout(i === 4 ? 4200 : 2600);
    await shot(page, `02-film-${i}`);
    if (i < 5) await tap(page, "Next");
  }
  await tap(page, "Skip");
  await settled(page);
  await page.waitForTimeout(1200);
  await shot(page, "03-gate");
  assert.ok((await where(page)).z > 10, "starts at the town gate");

  // First steps: the coach waits for you to walk, then to look.
  await page.getByText("Slide your thumb up to walk").waitFor({ timeout: LIMIT });
  const thumb = await page.locator(".stick").boundingBox();
  const tx = thumb.x + thumb.width / 2, ty = thumb.y + thumb.height / 2;
  await page.mouse.move(tx, ty);
  await page.mouse.down();
  await page.mouse.move(tx, ty - 34, { steps: 4 });
  await page.getByText("Drag here to look around").waitFor({ timeout: LIMIT });
  await page.mouse.up();
  await page.waitForTimeout(500);
  await shot(page, "03-look");
  await page.mouse.move(300, 420);
  await page.mouse.down();
  await page.mouse.move(230, 420, { steps: 6 });
  await page.mouse.up();
  await until(page, () => !document.querySelector(".coach"), null, "coach finished");
  await tap(page, "Open Aldwin's notebook");
  await tap(page, "Which price do I name?");
  await page.waitForTimeout(300);
  await shot(page, "03-notebook");
  await tap(page, "Close");

  await meet(page, "pip", 1.2, 7.6);
  await page.waitForTimeout(600);
  await shot(page, "04-pip");
  await listen(page);
  assert.equal(await game(page, "(s) => s.progress.gold"), 10);
  await place(page, 2.2, 1.6);
  await page.waitForTimeout(1500);
  await shot(page, "04-arrow");
  assert.match(await page.locator(".goal").innerText(), /Go into the Trading House/, "no shopping needed");
  await meet(page, "house_door", 0, -8.9, 0.3);
  await until(page, () => window.scholes.useGame.getState().place === "hall", null, "inside");
  await settled(page);
  await meet(page, "desk", -4.6, -1.6);
  assert.match(await game(page, "(s) => s.talk.lines[0]"), /wizard first/);
  await listen(page);

  // The lesson: each page wants something done before it lets you on.
  await meet(page, "wizard", 4.8, 0.85);          // from across his table
  const on = page.getByRole("button", { name: "Next", exact: true });
  await page.waitForTimeout(1800);
  await shot(page, "06-lesson-1");
  await on.click();
  assert.ok(await on.isDisabled(), "must answer first");
  await tap(page, "102 DNR");
  assert.ok(await on.isDisabled(), "wrong answers don't count");
  await tap(page, "200 DNR");
  await shot(page, "06-lesson-2");
  await on.click();
  await tap(page, "Tue");
  assert.ok(await on.isDisabled(), "Tuesday wasn't cheapest");
  await tap(page, "Thu");
  await shot(page, "06-lesson-3");
  await on.click();
  await tap(page, "Buy CRWDNR");
  await tap(page, "And the other leg?");
  assert.ok(await on.isDisabled(), "try selling too");
  await tap(page, "Sell CRWDNR");
  await tap(page, "And the other leg?");
  await shot(page, "06-lesson-legs");
  await on.click();
  await tap(page, /Buy 1,000 CRWDNR from Gus/);
  await tap(page, /Sell it to Samira/);
  await shot(page, "06-lesson-4");
  await on.click();
  await tap(page, "200 CRW");
  assert.ok(await on.isDisabled(), "200 CRW is wrong");
  await tap(page, "20 CRW");
  await shot(page, "06-lesson-5");
  await on.click();
  const ready = page.getByRole("button", { name: "I'm ready" });
  for (const [v, ok] of [[100, false], [97, false], [106, false], [102, true]]) {
    await price(page, "I'll sell at", v);
    assert.equal(await ready.isEnabled(), ok, `price ${v}`);
  }
  await shot(page, "06-lesson-6");
  await ready.click();
  assert.deepEqual(await game(page, "(s) => [s.progress.step, s.progress.seen]"), [3, ["pairs"]]);

  // Day 1.
  await meet(page, "desk", -4.6, -1.6);
  await phase(page, "ask");
  await page.waitForTimeout(1500);
  await shot(page, "07-judge");
  await tap(page, "Too expensive");
  await page.waitForTimeout(300);
  await shot(page, "07-judged");
  await tap(page, "Next customer");
  await phase(page, "ask");
  await tap(page, "Too cheap");
  await tap(page, "Next customer");
  await phase(page, "ask");
  await price(page, "I'll sell at", 97);
  await tap(page, /^(Buy|Sell) (CRWDNR )?at/);
  await page.getByText(/giving money away/).waitFor({ timeout: LIMIT });
  await shot(page, "08-warning");
  await tap(page, "Let me change it");
  await price(page, "I'll sell at", 102);
  await page.waitForTimeout(400);
  await shot(page, "08-price");
  await tap(page, /^(Buy|Sell) (CRWDNR )?at/);
  await page.waitForTimeout(500);
  await shot(page, "08-deal");
  await page.getByText(/204,000 DNR comes in/).waitFor({ timeout: LIMIT });
  await tap(page, "What did we make?");
  await page.waitForTimeout(300);
  await shot(page, "08-made");
  await tap(page, "What does that do to my board?");
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(350);
    if (i === 2) await shot(page, "09-board");
    await on.click();
  }
  await tap(page, "Got it");
  await tap(page, "Next customer");
  await phase(page, "ask");
  await price(page, "I'll buy at", 98);
  await tap(page, /^(Buy|Sell) (CRWDNR )?at/);
  await page.waitForTimeout(400);
  await shot(page, "09-legs-2");
  await tap(page, "What did we make?");
  await page.waitForTimeout(300);
  await shot(page, "09-deal-2");
  assert.match(await page.locator(".board").innerText(), /\+60/, "60 CRW of P&L on the board");
  await tap(page, "Close the desk");
  await page.getByRole("button", { name: "See what the Minister thinks" }).waitFor({ timeout: LIMIT });
  await page.waitForTimeout(1200);
  await shot(page, "10-night");
  await tap(page, "See what the Minister thinks");
  await page.waitForTimeout(2000);
  await shot(page, "11-verdict");
  await tap(page, "Collect 80 Crowns");
  assert.deepEqual(await game(page, "(s) => [s.progress.gold, s.progress.days, s.progress.spot]"), [90, 1, 102]);

  await page.waitForTimeout(1500);
  await place(page, 0, 4.9);
  await until(page, () => window.scholes.useGame.getState().near === "hall_door", null, "at the door");
  await page.locator(".act").click();
  await until(page, () => window.scholes.useGame.getState().place === "town", null, "outside");
  await settled(page);
  await meet(page, "hatter", -6.0, -3.2);
  await page.getByText("Jester's cap").click();
  await page.waitForTimeout(1500);
  await tap(page, "Buy Jester's cap for 80 Crowns");
  await tap(page, "Leave");
  await page.waitForTimeout(1800);

  // The game is still there tomorrow.
  await page.reload();
  await loaded(page);
  await page.waitForTimeout(800);
  await shot(page, "14-return");
  await tap(page, /Continue/);
  assert.deepEqual(await game(page, "(s) => [s.progress.gold, s.progress.hat, s.progress.step]"), [10, "hat_jester", 4]);
  assert.deepEqual(errors, []);

  // Two rings on the joystick.
  await settled(page);
  const box = await page.locator(".stick").boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const topSpeed = async (action) => {
    await page.evaluate(() => {
      window.top_ = 0;
      window.timer_ = setInterval(() => { const v = window.scholes.characterStatus.linvel; window.top_ = Math.max(window.top_, Math.hypot(v.x, v.z)); }, 30);
    });
    await action();
    return page.evaluate(() => { clearInterval(window.timer_); return window.top_; });
  };
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  const inner = await topSpeed(async () => { await page.mouse.move(cx, cy - 30, { steps: 4 }); await page.waitForTimeout(1800); });
  const outer = await topSpeed(async () => { await page.mouse.move(cx, cy - 160, { steps: 4 }); await page.waitForTimeout(2600); });
  await page.mouse.up();
  assert.ok(inner < 3.4 && outer > 6, `inner ring ${inner.toFixed(1)}, outer ring ${outer.toFixed(1)} m/s`);
  await page.close();

  // ---- A laptop, and a very bad trader.
  const desk = await open({ viewport: { width: 1100, height: 700 } });
  await tap(desk.page, "Begin");
  await tap(desk.page, "Skip");
  await settled(desk.page);
  await desk.page.waitForTimeout(1500);
  await shot(desk.page, "20-desktop-town");

  // The camera must never leap, however often you stop, start and turn.
  await desk.page.evaluate(() => {
    let last = null;
    window.leap = 0;
    (function frame() {
      const c = window.scholes.stage.camera.camera.position, p = window.scholes.stage.player.group.position;
      const now = [c.x - p.x, c.z - p.z];
      if (last) window.leap = Math.max(window.leap, Math.hypot(now[0] - last[0], now[1] - last[1]));
      last = now;
      window.frame_ = requestAnimationFrame(frame);
    })();
  });
  for (const key of ["w", "d", "a", "a", "d"]) {
    await desk.page.keyboard.down(key);
    await desk.page.waitForTimeout(900);
    await desk.page.keyboard.up(key);
    await desk.page.waitForTimeout(400);
  }
  const leap = await desk.page.evaluate(() => { cancelAnimationFrame(window.frame_); return window.leap; });
  assert.ok(leap < 0.6, `camera leapt ${leap.toFixed(2)} m in one frame`);

  // The fountain is solid.
  await place(desk.page, 0, 3.2);
  await desk.page.evaluate(() => window.scholes.stage.camera.rotateAzimuthTo(0, false));
  await desk.page.keyboard.down("w");
  await desk.page.waitForTimeout(2500);
  await desk.page.keyboard.up("w");
  const wet = await where(desk.page);
  assert.ok(Math.hypot(wet.x, wet.z + 1) > 2, `stopped by the fountain at ${wet.x.toFixed(1)}, ${wet.z.toFixed(1)}`);

  await desk.page.evaluate(() => {
    const { useGame } = window.scholes;
    useGame.setState((s) => ({ progress: { ...s.progress, step: 4, days: 1, spot: 102, seen: ["pairs", "board"], goose: true, dye: "dye_plum", hat: "hat_crown" } }));
  });
  await meet(desk.page, "house_door", 0, -8.9, 0.3);
  await until(desk.page, () => window.scholes.useGame.getState().place === "hall", null, "inside");
  await settled(desk.page);
  await meet(desk.page, "desk", -4.6, -1.6);
  // Day 2: the two-price lesson turns up just before the first customer who needs it.
  await phase(desk.page, "ask");
  await tap(desk.page, "Fair");
  await tap(desk.page, "Next customer");
  await phase(desk.page, "ask");
  await price(desk.page, "I'll buy at", 100);
  await tap(desk.page, /^(Buy|Sell) (CRWDNR )?at/);
  await desk.page.waitForTimeout(600);
  await shot(desk.page, "21-desktop-legs");
  await tap(desk.page, "What did we make?");
  await desk.page.waitForTimeout(300);
  await shot(desk.page, "21-desktop-deal");
  await tap(desk.page, "Next customer");
  await phase(desk.page, "ask");
  await price(desk.page, "I'll sell at", 95);
  await tap(desk.page, /^(Buy|Sell) (CRWDNR )?at/);
  await desk.page.getByText(/guards would hear/).waitFor({ timeout: LIMIT });
  await tap(desk.page, "Do it anyway");
  await tap(desk.page, "What did we make?");
  await tap(desk.page, "Next customer");
  await until(desk.page, () => window.scholes.useGame.getState().lesson === "two", null, "two-price lesson");
  await desk.page.waitForTimeout(500);
  await shot(desk.page, "21-two-lesson");
  await tap(desk.page, "I'm ready");
  for (let i = 0; i < 2; i++) {
    await phase(desk.page, "ask");
    await price(desk.page, "I buy at", 101);
    await price(desk.page, "I sell at", 103);
    await desk.page.waitForTimeout(400);
    if (!i) await shot(desk.page, "21-two-prices");
    await tap(desk.page, /^(Buy|Sell) (CRWDNR )?at/);
    await tap(desk.page, "What did we make?");
    await tap(desk.page, i ? "Close the desk" : "Next customer");
  }
  await tap(desk.page, "See what the Minister thinks");
  await until(desk.page, () => window.scholes.useGame.getState().clips.player === "thrown", null, "thrown out");
  await desk.page.waitForTimeout(1700);
  await shot(desk.page, "22-thrown");
  await until(desk.page, () => window.scholes.useGame.getState().talk, null, "told off");
  assert.match(await game(desk.page, "(s) => s.talk.lines[0]"), /giving my money away/);
  assert.equal(await game(desk.page, "(s) => s.progress.days"), 2);
  await desk.page.waitForTimeout(800);
  await shot(desk.page, "23-told-off");
  await listen(desk.page);
  assert.deepEqual(desk.errors, []);
  console.log("Smoke test passed");
} finally {
  await browser.close();
  await server.close();
}
