// Everyone you can meet, what they say, and what the tutorial asks for next.
// Plain words only: the player may never have heard of a currency trader.
import type { Progress, ShopId } from "./progress";
import type { Who } from "./market";

export type Place = "town" | "hall";
export interface Choice { label: string; reply: string; guards?: boolean }
export interface Station {
  place: Place;
  name: string;
  action: string;
  at: string;                                   // SPOT_ marker from Blender
  model?: string;
  reach?: number;                               // how close you must be; defaults to 1.9 m
  lines?: string[] | ((p: Progress) => string[]);
  choices?: Choice[];
  shop?: ShopId;
  door?: { to: Place; entry: string };
}
export type StationId = "pip" | "hatter" | "dyer" | "baker" | "bram" | "house_door"
  | "wizard" | "client" | "desk" | "minister" | "king" | "hall_door";

export const STATIONS: Record<StationId, Station> = {
  pip: {
    place: "town", name: "Pip, the courier", action: "Talk to Pip", model: "courier", at: "pip",
    lines: (p) => (!p.advance ? [
      "You're the new apprentice! I'm Pip. I carry the prices, you'll be making them.",
      "Here's 10 gold, an advance on your wages. Buy yourself a pie before you start. Follow the orange stripes.",
      "Then head into the Royal Trading House, the big one with the columns. The wizard's expecting you.",
    ] : [
      `A Crown costs ${p.spot} Dinar this morning. That's straight from the exchange.`,
      p.days === 0 ? "The wizard's waiting inside. He'll explain what to do with it." : "There's always another customer. Open your desk whenever you like.",
    ]),
  },
  hatter: { place: "town", name: "Odette, the hatter", action: "Browse hats", model: "hatter", at: "hatter", shop: "hatter", reach: 2.7 },
  dyer: { place: "town", name: "Mirel, the dyer", action: "Browse dyes", model: "dyer", at: "dyer", shop: "dyer", reach: 2.7 },
  baker: { place: "town", name: "Gus, the baker", action: "Smell the pies", model: "baker", at: "baker", shop: "baker", reach: 2.7 },
  bram: { place: "town", name: "Old Bram", action: "Look at the geese", model: "farmer", at: "bram", shop: "bram" },
  house_door: {
    place: "town", name: "The Royal Trading House", action: "Go inside", at: "house_door",
    door: { to: "hall", entry: "player_start" },
  },
  wizard: {
    place: "hall", name: "Aldwin, the wizard", action: "Ask the wizard", model: "wizard", at: "wizard",
    lines: (p) => (p.days === 0 ? [
      "Ah, a fresh mind. We trade money for other money here. That is all it is.",
      "Each land has its own coin. Ours is the Crown. Veshara, in the desert, uses the Dinar.",
      `What one coin costs in another, right now, is called spot. A Crown costs ${p.spot} Dinar today, so spot is ${p.spot}.`,
      "Customers come to buy Crowns or sell them. Buy for a little less than spot, sell for a little more, and the House earns the difference.",
      "Too greedy and they walk away. Too generous and you'll meet the guards. Off to your desk, then.",
    ] : [
      `Spot is ${p.spot} this morning. Keep your prices close to it, one on each side.`,
      "If you end the day holding Crowns, you want them to get dearer. If you owe them, you want them cheaper. That is what your board shows.",
      "One day I'll show you how to trade the right to buy, without having to. But not today.",
    ]),
  },
  client: {
    place: "hall", name: "Samira, a spice merchant", action: "Greet the merchant", model: "merchant", at: "client",
    lines: [
      "I sell pepper in Veshara, so I'm paid in Dinar. But my home is here, and here I need Crowns.",
      "Open your desk and I'll be one of your first customers.",
    ],
  },
  desk: { place: "hall", name: "Your desk", action: "Open your desk", at: "desk",
    lines: ["You sit down, pick up the quill, and realise you don't know what a price is. Best ask the wizard first."] },
  minister: {
    place: "hall", name: "Lord Tallis, Finance Minister", action: "Face the Minister", model: "minister", at: "minister",
    lines: ["I read every price that leaves this hall. Every one."],
    choices: [
      { label: "I'll price with care, my lord.", reply: "Hmph. See that you do." },
      { label: "Is that a real moustache?", reply: "", guards: true },
    ],
  },
  king: {
    place: "hall", name: "The King", action: "Bow to the King", model: "king", at: "king",
    lines: (p) => [p.hat === "hat_crown" ? "Is that... my crown? No, no. Mine has better rubies." : "Make my treasury richer, apprentice. Or at the very least, no poorer."],
  },
  hall_door: {
    place: "hall", name: "The door to town", action: "Go out to town", at: "door", reach: 0.7,
    door: { to: "town", entry: "house_out" },
  },
};

export const CUSTOMERS: Record<Who, { name: string; model: string }> = {
  courier: { name: "Pip, the courier", model: "courier" },
  farmer: { name: "Old Bram", model: "farmer" },
  merchant: { name: "Samira, a spice merchant", model: "merchant" },
  baker: { name: "Gus, the baker", model: "baker" },
  traveller: { name: "A hooded traveller", model: "traveller" },
};

/** The tutorial. Each step ends when its event happens, wherever the player is. */
export type StepEvent = "met_pip" | "bought" | "entered" | "met_wizard" | "traded" | "spent_wages";
export const STEPS: { text: string; target: StationId; until: StepEvent }[] = [
  { text: "Cross the bridge and find Pip", target: "pip", until: "met_pip" },
  { text: "Buy a pie at the orange stall", target: "baker", until: "bought" },
  { text: "Go into the Trading House", target: "house_door", until: "entered" },
  { text: "Ask the wizard how prices work", target: "wizard", until: "met_wizard" },
  { text: "Open your desk", target: "desk", until: "traded" },
  { text: "Spend your wages in town", target: "hatter", until: "spent_wages" },
];

// ---- the opening film. Positions are x, y (up), z in metres; z grows towards the gate.
type P3 = [number, number, number];
export interface FilmShot { place: Place; seconds: number; eye: [P3, P3]; at: [P3, P3]; text: string; title?: boolean; thrown?: boolean }
export const FILM: FilmShot[] = [
  { place: "town", seconds: 6, eye: [[-34, 5, 40], [-10, 24, 34]], at: [[0, 9, -10], [-5, 13, -50]], title: true, text: "Aurelia, the richest city in the Empire." },
  { place: "town", seconds: 5, eye: [[3.6, 2.6, 6.4], [4.2, 2.3, 2.6]], at: [[-5, 1.6, -3], [-6.5, 1.6, -3.2]], text: "People come from every corner of it to buy and sell." },
  { place: "hall", seconds: 6, eye: [[-5, 2.6, 0.6], [5, 2.6, 0.6]], at: [[-5, 2.7, -6], [5, 2.7, -6]], text: "Four lands, four coins. What each one is worth changes every day." },
  { place: "hall", seconds: 5, eye: [[-3.1, 1.9, -1.5], [-3.6, 1.6, -0.9]], at: [[-4.6, 1.2, 1], [-4.6, 1.3, 1]], text: "Need another land's coin? The Royal Trading House will name you a price." },
  { place: "hall", seconds: 7, eye: [[5, 2.7, 3.2], [4.4, 2.3, 4.6]], at: [[0, 1, -0.8], [0, 0.5, 2.3]], thrown: true, text: "The last apprentice named a bad one." },
  { place: "town", seconds: 5, eye: [[2.4, 1.5, 20.2], [0, 2.5, 28.8]], at: [[0, 1.2, 23.5], [0, 1.95, 23.5]], text: "You're the new apprentice. Good luck." },
];
