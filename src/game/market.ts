// The rules of level 1, with no graphics: judging prices, quoting them, and what the book is worth.
// There is one currency pair, CRWDNR: how many Dinar (DNR) one Crown (CRW) costs. It works like USD/JPY.
// Trades settle in DNR, but Crowns are home money, so profit and loss is always shown in CRW.
// Every trade has two legs. A customer who "buys" CRWDNR gets Crowns (leg one) and pays you Dinar (leg two).
export type Side = "buys" | "sells";
export type Opinion = "cheap" | "fair" | "dear";
export type Grade = "right" | "wrong" | "good" | "thin" | "greedy" | "giveaway" | "terrible";
export type Who = "courier" | "merchant" | "farmer" | "baker" | "traveller";

export interface Book { crowns: number; dinar: number }
export interface Customer {
  who: Who;
  kind: "judge" | "one" | "two";   // judge someone else's price, make one price, or make two
  side: Side;                      // for "two", only used to break a tie
  amount: number;
  offer?: number;                  // the price to judge
  line: string;
  tip?: string;
}
export interface Day { customers: Customer[]; move: number }
export interface Result {
  grade: Grade; gold: number; title: string; text: string; book: Book;
  // For prices you named: which one counted, did they take it, and what the trade made in each currency.
  price?: number; side?: Side; traded?: boolean; dnr?: number; crw?: number;
}

export const EMPTY: Book = { crowns: 0, dinar: 0 };
const PATIENCE = 3;                // a customer accepts up to this far from spot
export const WAGES: Record<Grade, number> = {
  right: 10, wrong: 0, good: 15, thin: 8, greedy: 0, giveaway: 3, terrible: 0,
};

export const fmt = (n: number) => Math.abs(n).toLocaleString("en-US");
export const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `\u2212${fmt(n)}` : "0");
const whole = (n: number) => Math.round(n) + 0;             // + 0 turns -0 into 0

/** Profit and loss in Crowns if CRWDNR ends up at `spot`: swap every Dinar back, then count the Crowns. */
export const profitAt = (book: Book, spot: number) => whole(book.crowns + book.dinar / spot);

export function trade(book: Book, side: Side, amount: number, price: number): Book {
  const sign = side === "buys" ? 1 : -1;
  return { crowns: book.crowns - sign * amount, dinar: book.dinar + sign * amount * price };
}

/** The two legs of a trade, as you see them: what goes out, and what comes in. */
export function legs(side: Side, amount: number, price: number) {
  const crowns = `${fmt(amount)} CRW`, dinar = `${fmt(amount * price)} DNR`;
  return side === "buys" ? { did: "sold", out: crowns, in: dinar } : { did: "bought", out: dinar, in: crowns };
}

/** Rows of a spot ladder, dearest first. */
export const ladder = (book: Book, spot: number, step = 2, reach = 3) =>
  Array.from({ length: reach * 2 + 1 }, (_, i) => spot + (reach - i) * step)
    .map((s) => ({ spot: s, profit: profitAt(book, s) }));

export const opinion = (price: number, spot: number): Opinion =>
  price < spot - PATIENCE ? "cheap" : price > spot + PATIENCE ? "dear" : "fair";

export function judge(customer: Customer, answer: Opinion, spot: number, book: Book): Result {
  const offer = customer.offer!, truth = opinion(offer, spot);
  const word = { cheap: "too cheap", fair: "a fair price", dear: "too expensive" }[truth];
  const grade = answer === truth ? "right" : "wrong";
  const gap = Math.abs(offer - spot);
  return {
    grade, book, gold: WAGES[grade],
    title: grade === "right" ? "Quite right" : "Not quite",
    text: `CRWDNR is ${spot} and his price is ${offer}. ${gap === 0 ? "That's exactly spot, so it's fair." : gap <= PATIENCE ? "That's very close, so it's fair." : `So it's ${word}.`}`,
  };
}

/** How far a price is in your favour. Negative means you're giving money away. */
const edge = (side: Side, price: number, spot: number) => (side === "buys" ? price - spot : spot - price);

function grade(e: number): Grade {
  if (e > PATIENCE) return "greedy";
  if (e > 0) return "good";
  if (e === 0) return "thin";
  return e >= -PATIENCE ? "giveaway" : "terrible";
}

export function quote(customer: Customer, buyAt: number, sellAt: number, spot: number, book: Book): Result {
  const { kind, amount } = customer;
  if (kind === "two" && buyAt > sellAt) {
    // He sells to you at your high price, then buys straight back at your low one.
    const lost = trade(trade(book, "sells", amount, buyAt), "buys", amount, sellAt);
    return {
      grade: "terrible", gold: 0, book: lost, title: "He used both prices",
      text: `You buy at ${buyAt} but sell at ${sellAt}. He sold you ${fmt(amount)} CRWDNR and bought it straight back for less. Your buying price should always be the lower one.`,
    };
  }
  let side = customer.side;
  if (kind === "two") {            // a canny customer picks whichever price is kinder to him
    const a = edge("buys", sellAt, spot), b = edge("sells", buyAt, spot);
    if (a !== b) side = a < b ? "buys" : "sells";
  }
  const price = side === "buys" ? sellAt : buyAt;
  const e = edge(side, price, spot), g = grade(e);
  const next = g === "greedy" ? book : trade(book, side, amount, price);
  const worth = `At spot, ${fmt(amount)} CRW is worth ${fmt(amount * spot)} DNR. You ${side === "buys" ? "got" : "paid"} ${fmt(amount * price)}`;
  const dnr = e * amount, crw = whole(dnr / spot);
  return {
    grade: g, gold: WAGES[g], book: next, price, side, traded: g !== "greedy", dnr, crw,
    title: { good: "It's a deal", thin: "A deal, just", greedy: "They walked away", giveaway: "They grinned and paid", terrible: "They ran off laughing", right: "", wrong: "" }[g],
    text: {
      good: `${worth}, so the House is ${fmt(dnr)} DNR ahead.`,
      thin: `${worth} too. A happy customer, but you made nothing.`,
      greedy: `Spot is ${spot}, so ${price} was too far off. Stay within ${PATIENCE} of it and they'll say yes.`,
      giveaway: `${worth}, so the House is ${fmt(dnr)} DNR behind.`,
      terrible: `${worth}, so the House is ${fmt(dnr)} DNR behind. And the Minister saw it.`,
      right: "", wrong: "",
    }[g],
  };
}

export function night(book: Book, spot: number, move: number) {
  const fromPrices = profitAt(book, spot), total = profitAt(book, spot + move), fromMove = total - fromPrices;
  const n = Math.abs(book.crowns), dearer = move > 0;
  const line = book.crowns === 0
    ? "You bought as much CRWDNR as you sold, so the move barely touched you. Traders call that being flat."
    : `You ended the day ${book.crowns > 0 ? "holding" : "owing"} ${fmt(n)} CRW. CRWDNR went ${dearer ? "up" : "down"}, so that ${fromMove > 0 ? "made" : "cost"} you ${fmt(fromMove)} CRW.`;
  return { fromPrices, fromMove, total, line };
}

/** The Minister judges your prices, never your luck. */
export function verdict(grades: Grade[]): "thrown" | "praise" | "nod" {
  if (grades.includes("terrible")) return "thrown";
  return grades.filter((g) => g === "good" || g === "right").length >= grades.length - 1 ? "praise" : "nod";
}
export const BONUS = { thrown: 0, praise: 30, nod: 10 };

// ---- who turns up
const FIRST: Day = {
  move: 2,
  customers: [
    { who: "courier", kind: "judge", side: "buys", amount: 0, offer: 112,
      line: "The money-changer by the bridge is selling CRWDNR at 112. Is that a good price?",
      tip: "Spot is 100, so one Crown is really worth 100 Dinar. Is he asking more or less?" },
    { who: "farmer", kind: "judge", side: "buys", amount: 0, offer: 91,
      line: "A fellow at the gate is selling CRWDNR at 91. Seems friendly. What do you think?",
      tip: "Same again. Is 91 above or below spot?" },
    { who: "merchant", kind: "one", side: "buys", amount: 2000,
      line: "I'd like to buy 2,000 CRWDNR, please. What's your price?",
      tip: "Samira's buying CRWDNR: she wants Crowns and pays in Dinar. So you're selling. Go a little above spot." },
    { who: "baker", kind: "one", side: "sells", amount: 1000,
      line: "I'd like to sell 1,000 CRWDNR. I need Dinar for flour. What's your price?",
      tip: "Gus is selling CRWDNR: he hands over Crowns and wants Dinar. So you're buying. Go a little below spot." },
  ],
};
/** Day 2 adds the one new idea: naming two prices at once. */
const second = (spot: number): Day => ({
  move: -4,
  customers: [
    { who: "courier", kind: "judge", side: "buys", amount: 0, offer: spot + 1,
      line: `The money-changer has had a think. He's selling CRWDNR at ${spot + 1} now. Better?`,
      tip: "It doesn't have to match exactly. Up to 3 away is close enough to be fair." },
    { who: "farmer", kind: "one", side: "sells", amount: 2000, line: "Off to Veshara to buy geese. I want to sell 2,000 CRWDNR. Your price?",
      tip: "Bram's selling CRWDNR, so you're buying it. Crowns come in, Dinar goes out." },
    { who: "merchant", kind: "one", side: "buys", amount: 1000, line: "Back again! I need to buy 1,000 CRWDNR. Your price?",
      tip: "Samira's buying CRWDNR, so you're selling it. Crowns go out, Dinar comes in." },
    { who: "traveller", kind: "two", side: "sells", amount: 1000, line: "1,000 CRWDNR. I won't say if I'm buying or selling. Name both your prices.",
      tip: "One price just below spot, and one just above." },
    { who: "baker", kind: "two", side: "buys", amount: 1000, line: "I heard we can ask for both prices now? Go on then, 1,000 CRWDNR." },
  ],
});

function random(seed: number) {
  let a = (seed * 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The first two days are written by hand. After that the same day number always brings the same customers. */
export function makeDay(number: number, spot: number): Day {
  if (number <= 1) return FIRST;
  if (number === 2) return second(spot);
  const r = random(number);
  const pick = <T,>(list: T[]) => list[Math.floor(r() * list.length)]!;
  const people: Who[] = ["courier", "farmer", "merchant", "baker"];
  for (let i = people.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [people[i], people[j]] = [people[j]!, people[i]!];
  }
  const make = (who: Who, kind: Customer["kind"]): Customer => {
    const side: Side = r() < 0.5 ? "buys" : "sells", amount = pick([1000, 2000, 3000]);
    if (kind === "judge") {
      const offer = spot + pick([-12, -9, -7, -1, 1, 2, 7, 10, 13]);
      return { who, kind, side, amount: 0, offer, line: `Someone in the square is selling CRWDNR at ${offer}. Is that a good price?` };
    }
    const line = kind === "two" ? `${fmt(amount)} CRWDNR, please. Both your prices.`
      : side === "buys" ? `I'd like to buy ${fmt(amount)} CRWDNR. What's your price?`
      : `I'd like to sell ${fmt(amount)} CRWDNR. What's your price?`;
    return { who, kind, side, amount, line };
  };
  // Spot wanders, but is nudged back towards 100 so the numbers stay friendly.
  const size = pick([2, 4, 6]), up = r() < 0.5 - (spot - 100) / 40;
  return {
    move: up ? size : -size,
    customers: [make(people[0]!, "judge"), make(people[1]!, "one"), make(people[2]!, "one"), make(people[3]!, "two"), make("traveller", "two")],
  };
}
