import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY, judge, ladder, makeDay, night, profitAt, quote, trade, verdict } from "../src/game/market.ts";
import { NEW_GAME, readProgress } from "../src/game/progress.ts";

const buyer = { who: "merchant", kind: "one", side: "buys", amount: 20, line: "" };
const seller = { ...buyer, side: "sells", amount: 10 };
const canny = { ...buyer, who: "traveller", kind: "two", amount: 10 };

test("selling above spot earns the difference, and leaves you owing Crowns", () => {
  const r = quote(buyer, 102, 102, 100, EMPTY);
  assert.equal(r.grade, "good");
  assert.deepEqual(r.book, { crowns: -20, dinar: 2040 });
  assert.equal(profitAt(r.book, 100), 40);
  assert.equal(profitAt(r.book, 104), -40);
});

test("grades follow how far the price is from spot, on either side", () => {
  const grades = (c, prices) => prices.map((p) => quote(c, p, p, 100, EMPTY).grade);
  assert.deepEqual(grades(buyer, [104, 103, 100, 97, 96]), ["greedy", "good", "thin", "giveaway", "terrible"]);
  assert.deepEqual(grades(seller, [96, 97, 100, 103, 104]), ["greedy", "good", "thin", "giveaway", "terrible"]);
  assert.deepEqual(quote(buyer, 110, 110, 100, EMPTY).book, EMPTY, "a customer who leaves changes nothing");
});

test("a two-way customer takes the kinder price, and punishes prices the wrong way round", () => {
  assert.equal(quote(canny, 99, 101, 100, EMPTY).grade, "good");
  assert.equal(quote(canny, 102, 103, 100, EMPTY).book.crowns, 10, "102 is above spot, so he sells to you");
  assert.equal(quote(canny, 102, 103, 100, EMPTY).grade, "giveaway");
  const crossed = quote(canny, 101, 99, 100, EMPTY);
  assert.equal(crossed.grade, "terrible");
  assert.deepEqual(crossed.book, { crowns: 0, dinar: -20 });
});

test("the ladder and the night agree", () => {
  const book = trade(trade(EMPTY, "buys", 20, 102), "sells", 10, 98);
  const rows = ladder(book, 100);
  assert.deepEqual(rows.map((r) => r.spot), [106, 104, 102, 100, 98, 96, 94]);
  for (const move of [-6, -2, 4]) {
    const n = night(book, 100, move);
    assert.equal(n.total, rows.find((r) => r.spot === 100 + move).profit);
    assert.equal(n.fromPrices, 60);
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
