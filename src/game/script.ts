// Everyone you can meet, what they say, and what the tutorial asks for next.
// Plain words only: the player may never have heard of a currency trader.
import type { Progress, ShopId } from "./progress";
import type { Who } from "./market";

export type Place = "town" | "hall";
export interface Choice { label: string; reply?: string; guards?: boolean; lesson?: boolean }   // no reply: just goodbye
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
      "Hello! You must be the new apprentice. I'm Pip.",
      "You're starting at the Royal Trading House, the big one with the columns. Follow the gold arrow, it always shows where to go next.",
      "Oh, and here's 10 Crowns to get you started. There are shops round the square if you fancy a look, but there's no need.",
    ] : [
      `CRW/DNR is ${p.spot} this morning.`,
      p.days === 0 ? "No idea what that means? Don't worry. Aldwin the wizard explains it all, inside the Trading House." : "There's always another customer. Open your desk whenever you like.",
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
    place: "hall", name: "Aldwin, the wizard", action: "Ask the wizard", model: "wizard", at: "wizard", reach: 3.4,        // from any side of his table
    lines: (p) => [
      p.days < 2 ? `CRW/DNR is ${p.spot} today. Stay within 3 of that, on the side that earns.`
        : `CRW/DNR is ${p.spot} today. If you end the day owing CRW, hope it goes down. If you're holding CRW, hope it goes up.`,
    ],
    choices: [{ label: "Thank you, Aldwin." }, { label: "Can you show me the lesson again?", lesson: true }],
  },
  client: {
    place: "hall", name: "Samira, a spice merchant", action: "Greet the merchant", model: "merchant", at: "client",
    lines: [
      "I sell pepper in Veshara, where they pay me in Dinar. But my bills are here, and here I need Crowns.",
      "So I come to you to swap them. See you at your desk!",
    ],
  },
  desk: { place: "hall", name: "Your desk", action: "Open your desk", at: "desk",
    lines: ["You sit down and pick up the quill. Now what? Best ask the wizard first. He's across the hall, by the glowing table."] },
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
export type StepEvent = "met_pip" | "entered" | "met_wizard" | "traded";
export interface Goal { text: string; target: StationId; until?: StepEvent }
export const STEPS: Goal[] = [
  { text: "Cross the bridge to Pip", target: "pip", until: "met_pip" },
  { text: "Go into the Trading House", target: "house_door", until: "entered" },
  { text: "Learn the job from the wizard", target: "wizard", until: "met_wizard" },
  { text: "Sit down at your desk", target: "desk", until: "traded" },
];
const DAY_TWO: Goal = { text: "Start day 2 at your desk", target: "desk" };
/** What to do next, if we're still pointing the way. Shops are never on this list: they're just for fun. */
export const goalFor = (p: Progress): Goal | undefined => STEPS[p.step] ?? (p.days === 1 ? DAY_TWO : undefined);

// ---- the opening film. Positions are x, y (up), z in metres; z grows towards the gate.
type P3 = [number, number, number];
export interface FilmShot { place: Place; seconds: number; eye: [P3, P3]; at: [P3, P3]; text: string; title?: boolean; thrown?: boolean; figure?: "coins" | "pair" }
export const FILM: FilmShot[] = [
  { place: "town", seconds: 6, eye: [[-34, 5, 40], [-10, 24, 34]], at: [[0, 9, -10], [-5, 13, -50]], title: true, text: "This is Aurelia. Here, people pay with gold coins called Crowns." },
  { place: "town", seconds: 7, eye: [[-0.6, 2.5, 5.6], [-1.9, 2.3, 2.6]], at: [[-7, 1.5, -3], [-7.4, 1.5, -3.2]], figure: "coins", text: "Other lands have coins of their own. So travellers need to swap one kind for another." },
  { place: "hall", seconds: 7, eye: [[-4.6, 2.7, -2.6], [4.6, 2.7, -2.6]], at: [[-4.6, 2.5, -6], [4.6, 2.5, -6]], figure: "pair", text: "The price of a Crown is written like this. It changes every day." },
  { place: "hall", seconds: 5, eye: [[-3.1, 1.9, -1.5], [-3.6, 1.6, -0.9]], at: [[-4.6, 1.2, 1], [-4.6, 1.3, 1]], text: "At the Royal Trading House, an apprentice names the price for each customer." },
  { place: "hall", seconds: 7, eye: [[5, 2.7, 3.2], [4.4, 2.3, 4.6]], at: [[0, 1, -0.8], [0, 0.5, 2.3]], thrown: true, text: "The last apprentice got it badly wrong." },
  { place: "town", seconds: 5, eye: [[2.4, 1.5, 20.2], [0, 2.5, 28.8]], at: [[0, 1.2, 23.5], [0, 1.95, 23.5]], text: "You're the new one. Don't worry, there's a wizard to teach you." },
];
