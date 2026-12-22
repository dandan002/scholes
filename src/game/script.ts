// Everyone you can talk to, and what they say. Plain words only: the player may
// never have heard of a currency option.
export interface Choice { label: string; reply: string; guards?: boolean }
export interface Station {
  name: string;
  action: string;
  lines: string[];
  choices?: Choice[];
  /** SPOT_ marker from Blender, or a fixed place on the floor as [x, z, facing in degrees]. */
  at: string | [number, number, number];
  model?: string;
  clip?: string;
}

export type StationId = "courier" | "wizard" | "client" | "desk" | "minister" | "king";

export const STATIONS: Record<StationId, Station> = {
  courier: {
    name: "Pip, the courier", action: "Talk to Pip", model: "courier", at: [1.7, 2.9, -50],
    lines: [
      "You're the new apprentice! Welcome to the Royal Trading House.",
      "Start with the wizard, at the glowing table on your right. He explains everything.",
      "And be polite to the Finance Minister. The last apprentice wasn't.",
    ],
  },
  wizard: {
    name: "Aldwin, the wizard", action: "Ask the wizard", model: "wizard", at: "wizard",
    lines: [
      "Ah, a fresh mind. We trade money for other money here. That is all it is.",
      "Each land has its own coin. Our Empire has the Crown. Veshara, in the desert, has the Dinar.",
      "The price of one coin in another, right now, is called the spot price. If a Crown costs 100 Dinar today, spot is 100.",
      "Spot moves every day. Some people fear that, and they will pay you to take the fear away.",
    ],
  },
  client: {
    name: "Samira, a spice merchant", action: "Greet the merchant", model: "merchant", at: "client",
    lines: [
      "I sell pepper in Veshara and I'm paid in Dinar, one month from now.",
      "If the Dinar falls before then, my Crowns shrink and my caravan goes hungry.",
      "Come and find me when your desk is open. I'd pay for some protection.",
    ],
  },
  desk: {
    name: "Your desk", action: "Look at your desk", at: "desk",
    lines: ["An empty ledger, a little gold and a candle. When trading opens, your risk will be written on the board."],
  },
  minister: {
    name: "Lord Tallis, Finance Minister", action: "Face the Minister", model: "minister", at: "minister",
    lines: ["So you are the new apprentice. I read every price that leaves this hall. Every one."],
    choices: [
      { label: "I'll price with care, my lord.", reply: "Hmph. See that you do." },
      { label: "Is that a real moustache?", reply: "", guards: true },
    ],
  },
  king: {
    name: "The King", action: "Bow to the King", model: "king", at: "king",
    lines: ["Make my treasury richer, apprentice. Or at the very least, no poorer."],
  },
};
