import assert from "node:assert/strict";
import { test } from "node:test";
import { legs, EMPTY, judge, ladder, makeDay, night, profitAt, quote, trade, verdict } from "../src/game/market.ts";
import { NEW_GAME, readProgress } from "../src/game/progress.ts";

const buyer = { who: "merchant", kind: "one", side: "buys", amount: 2000, line: "" };
const seller = { ...buyer, side: "sells", amount: 1000 };
const canny = { ...buyer, who: "traveller", kind: "two", amount: 1000 };

test("selling above spot earns the difference, and leaves you owing Crowns", () => {
  const r = quote(buyer, 102, 102, 100, EMPTY);
  assert.equal(r.grade, "good");
  assert.deepEqual(r.book, { crowns: -2000, dinar: 204000 });
  assert.deepEqual([r.dnr, r.crw], [4000, 40], "4,000 DNR is 40 CRW at 100");
  assert.equal(profitAt(r.book, 100), 40, "P&L is in Crowns");
  assert.equal(profitAt(r.book, 102), 0, "buying back at the price you sold at");
  assert.equal(profitAt(r.book, 104), -38, "4,000 DNR down, at 104 to the Crown");
});

test("grades follow how far the price is from spot, on either side", () => {
  const grades = (c, prices) => prices.map((p) => quote(c, p, p, 100, EMPTY).grade);
  assert.deepEqual(grades(buyer, [104, 103, 100, 97, 96]), ["greedy", "good", "thin", "giveaway", "terrible"]);
  assert.deepEqual(grades(seller, [96, 97, 100, 103, 104]), ["greedy", "good", "thin", "giveaway", "terrible"]);
  assert.deepEqual(quote(buyer, 110, 110, 100, EMPTY).book, EMPTY, "a customer who leaves changes nothing");
});

test("a two-way customer takes the kinder price, and punishes prices the wrong way round", () => {
  assert.equal(quote(canny, 99, 101, 100, EMPTY).grade, "good");
  assert.equal(quote(canny, 102, 103, 100, EMPTY).book.crowns, 1000, "102 is above spot, so he sells to you");
  assert.equal(quote(canny, 102, 103, 100, EMPTY).grade, "giveaway");
  const crossed = quote(canny, 101, 99, 100, EMPTY);
  assert.equal(crossed.grade, "terrible");
  assert.deepEqual(crossed.book, { crowns: 0, dinar: -2000 });
});

test("the ladder and the night agree", () => {
  const book = trade(trade(EMPTY, "buys", 2000, 102), "sells", 1000, 98);
  const rows = ladder(book, 100);
  assert.deepEqual(rows.map((r) => r.spot), [106, 104, 102, 100, 98, 96, 94]);
  for (const move of [-6, -2, 4]) {
    const n = night(book, 100, move);
    assert.equal(n.total, rows.find((r) => r.spot === 100 + move).profit);
    assert.equal(n.fromPrices, 60);
    assert.equal(n.fromPrices + n.fromMove, n.total);
  }
});

test("the Minister judges prices, not luck", () => {
  assert.equal(verdict(["right", "right", "good", "good", "thin"]), "praise");
  assert.equal(verdict(["right", "right", "good", "thin"]), "praise", "one slip is forgiven on a short day too");
  assert.equal(verdict(["wrong", "right", "good", "greedy", "thin"]), "nod");
  assert.equal(verdict(["right", "right", "good", "good", "terrible"]), "thrown");
});

test("every day is fair, repeatable, and stays on the ladder", () => {
  let spot = 100;
  for (let d = 1; d <= 400; d++) {
    const day = makeDay(d, spot);
    assert.deepEqual(day, makeDay(d, spot));
    assert.equal(day.customers.length, d === 1 ? 4 : 5);
    assert.ok(d > 1 || day.customers.every((c) => c.kind !== "two"), "day 1 keeps it simple");
    assert.ok([2, 4, 6].includes(Math.abs(day.move)));
    for (const c of day.customers) if (c.kind === "judge") {
      const right = ["cheap", "fair", "dear"].filter((o) => judge(c, o, spot, EMPTY).grade === "right");
      assert.equal(right.length, 1);
    }
    spot += day.move;
    assert.ok(spot >= 70 && spot <= 130, `day ${d}: spot wandered to ${spot}`);
  }
});

test("damaged saves can't break the game", () => {
  assert.deepEqual(readProgress(null), NEW_GAME);
  const odd = readProgress({ gold: "lots", owned: ["hat_crown", "hat_crown", "sword"], hat: "hat_wizard", dye: 7, spot: 9999, days: 3 });
  assert.deepEqual([odd.gold, odd.owned, odd.hat, odd.dye, odd.spot, odd.days], [0, ["hat_crown"], null, null, 160, 3]);
});

test("saves from before the currency pair lesson pick up at the wizard, and keep everything", () => {
  const old = readProgress({ gold: 85, owned: ["goose"], days: 2, spot: 98, step: 6, advance: true, seen: ["basics", "board"] });
  assert.deepEqual([old.gold, old.goose, old.days, old.step, old.seen], [85, true, 2, 1, ["board"]]);
  assert.equal(readProgress({ advance: true, seen: ["pairs"] }).step, 3);
  assert.equal(readProgress({ advance: true, days: 1, seen: ["pairs"] }).step, 4);
});

test("each trade has a Crown leg and a Dinar leg", () => {
  assert.deepEqual(legs("buys", 2000, 102), { did: "sold", out: "2,000 CRW", in: "204,000 DNR" });
  assert.deepEqual(legs("sells", 1000, 98), { did: "bought", out: "98,000 DNR", in: "1,000 CRW" });
});
