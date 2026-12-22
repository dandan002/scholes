// Plays the hall in a real browser: walk, bump into things, talk, get thrown out.
// Run with `npm run smoke`. Set SHOTS=folder to keep screenshots.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({ server: { port: 5199 }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
const where = (page) => page.evaluate(() => {
  const g = window.scholes.stage.player.group.position;
  return { x: g.x, y: g.y, z: g.z };
});
const waitState = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 120_000, polling: 100 });

async function open(options) {
  const page = await (await browser.newContext(options)).newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("http://localhost:5199/");
  await waitState(page, () => window.scholes?.stage.player?.group && !document.querySelector(".loading"));
  await page.waitForTimeout(1500);
  return { page, errors };
}
async function walkUntil(page, key, test, label) {
  await page.keyboard.down(key);
  await waitState(page, test).catch(() => assert.fail(`never reached: ${label}`));
  await page.keyboard.up(key);
}
/** Fastest horizontal speed seen while doing something. */
async function topSpeed(page, action) {
  await page.evaluate(() => {
    window.top_ = 0;
    window.timer_ = setInterval(() => {
      const v = window.scholes.characterStatus.linvel;
      window.top_ = Math.max(window.top_, Math.hypot(v.x, v.z));
    }, 30);
  });
  await action();
  return page.evaluate(() => { clearInterval(window.timer_); return window.top_; });
}
/** Stand somewhere without walking there. */
const place = (page, x, z, y = 0) => page.evaluate(([x, y, z]) => {
  const p = window.scholes.stage.player;
  p.resetLinVel();
  p.group.position.set(x, y + 0.8, z);
}, [x, y, z]);

try {
  const { page, errors } = await open({ viewport: { width: 1100, height: 700 } });
  const start = await where(page);
  assert.ok(Math.abs(start.y - 0.75) < 0.12, `feet on the floor, centre at ${start.y}`);
  await page.waitForTimeout(3000);
  assert.ok(Math.abs((await where(page)).y - start.y) < 0.03, "stays standing, untouched");
  const facing = await page.evaluate(() => window.scholes.stage.player.model.quaternion.y);
  assert.ok(Math.abs(facing) > 0.99, "starts facing the throne");
  await shot(page, "desktop-start");

  // The camera must never leap, however often you stop, start and turn.
  await page.evaluate(() => {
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
  for (const key of ["d", "a", "s", "a", "d"]) {
    await page.keyboard.down(key);
    await page.waitForTimeout(900);
    await page.keyboard.up(key);
    await page.waitForTimeout(400);
  }
  const leap = await page.evaluate(() => { cancelAnimationFrame(window.frame_); return window.leap; });
  assert.ok(leap < 0.5, `camera leapt ${leap.toFixed(2)} m in one frame`);

  // Shift eases up from a walk to a run.
  await place(page, -1.5, 4.5);
  const walking = await topSpeed(page, async () => { await page.keyboard.down("w"); await page.waitForTimeout(1500); });
  const running = await topSpeed(page, async () => { await page.keyboard.down("Shift"); await page.waitForTimeout(2500); });
  await page.keyboard.up("Shift");
  await page.keyboard.up("w");
  assert.ok(walking < 3 && running > 3.8, `walk ${walking.toFixed(1)}, run ${running.toFixed(1)} m/s`);

  await place(page, 0, 3);
  await page.evaluate(() => window.scholes.stage.camera.rotateAzimuthTo(0, false));
  await walkUntil(page, "w", () => window.scholes.stage.player.group.position.z < -3.6, "the dais, by its step");
  const dais = await where(page);
  assert.ok(dais.y > 1.05, `stepped up onto the dais, centre at ${dais.y}`);
  await shot(page, "desktop-dais");

  // The desk is solid: walk at it from the front.
  await place(page, -3.9, 2);
  await page.keyboard.down("w");
  await page.waitForTimeout(6000);
  await page.keyboard.up("w");
  assert.ok((await where(page)).z > 0.4, `stopped by the desk at z ${(await where(page)).z}`);

  // Talk to the wizard, end to end.
  await place(page, 5.9, -1.9);
  await waitState(page, () => window.scholes.useGame.getState().near === "wizard");
  await page.waitForTimeout(1200);
  await page.keyboard.press("e");
  await shot(page, "desktop-wizard");
  for (let i = 0; i < 4; i++) await page.keyboard.press("e");
  assert.equal(await page.evaluate(() => window.scholes.useGame.getState().talk), null);
  assert.deepEqual(errors, []);
  await page.close();

  // Phone: joystick, then insult the Minister.
  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await shot(phone.page, "phone-start");
  const stick = await phone.page.locator(".stick").boundingBox();
  const cx = stick.x + stick.width / 2, cy = stick.y + stick.height / 2;
  const before = await where(phone.page);
  await phone.page.mouse.move(cx, cy);
  await phone.page.mouse.down();
  const inner = await topSpeed(phone.page, async () => {
    await phone.page.mouse.move(cx, cy - 30, { steps: 4 });
    await phone.page.waitForTimeout(1500);
  });
  assert.ok((await where(phone.page)).z < before.z - 0.5, "joystick walks forward");
  const outer = await topSpeed(phone.page, async () => {
    await phone.page.mouse.move(cx, cy - 160, { steps: 4 });   // well outside the stick: must not let go
    await phone.page.waitForTimeout(500);
    await shot(phone.page, "phone-run");
    await phone.page.waitForTimeout(1500);
  });
  await phone.page.mouse.up();
  assert.ok(inner < 3 && outer > 3.8, `inner ring ${inner.toFixed(1)}, outer ring ${outer.toFixed(1)} m/s`);

  await place(phone.page, 0.95, -4.3, 0.4);
  await waitState(phone.page, () => window.scholes.useGame.getState().near === "minister");
  await phone.page.locator(".act").tap();
  await phone.page.waitForTimeout(700);
  await shot(phone.page, "phone-minister");
  await phone.page.getByText("Is that a real moustache?").tap();
  for (const [clip, wait] of [["walk", 900], ["thrown", 750], ["thrown", 900], ["get_up", 700]]) {
    await waitState(phone.page, (c) => window.scholes.useGame.getState().clips.player === c, clip);
    await phone.page.waitForTimeout(wait);
    await shot(phone.page, `phone-guards-${clip}-${wait}`);
  }
  await waitState(phone.page, () => !window.scholes.useGame.getState().thrown);
  const after = await where(phone.page);
  assert.ok(after.z > 1.5 && Math.abs(after.x) < 0.3, `thrown towards the door, landed at z ${after.z}`);
  await phone.page.waitForTimeout(600);
  await shot(phone.page, "phone-after");
  assert.deepEqual(phone.errors, []);
  console.log("Smoke test passed");
} finally {
  await browser.close();
  await server.close();
}
