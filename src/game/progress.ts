// What a player keeps between visits, and what they can spend it on.
export interface Progress {
  gold: number;          // your own money. It is Crowns; the name is kept so old saves still load
  owned: string[];
  hat: string | null;
  dye: string | null;
  goose: boolean;
  advance: boolean;      // has Pip handed over the first coins?
  days: number;          // days traded
  spot: number;          // CRW/DNR this morning
  step: number;          // how far through the tutorial, see STEPS
  seen: string[];        // lessons already learned
}
export const NEW_GAME: Progress = {
  gold: 0, owned: [], hat: null, dye: null, goose: false, advance: false, days: 0, spot: 100, step: 0, seen: [],
};
export const LESSONS = ["pairs", "board", "two"];

export type ShopId = "hatter" | "dyer" | "baker" | "bram";
export interface Ware { id: string; name: string; price: number; about: string; kind: "hat" | "dye" | "goose" | "food"; dye?: [string, string] }

export const WARES: Record<ShopId, Ware[]> = {
  hatter: [
    { id: "hat_straw", name: "Straw hat", price: 25, about: "Keeps the sun off your ledger.", kind: "hat" },
    { id: "hat_feather", name: "Feathered cap", price: 45, about: "For apprentices who are going places.", kind: "hat" },
    { id: "hat_jester", name: "Jester's cap", price: 80, about: "Nobody expects a good price from you.", kind: "hat" },
    { id: "hat_wizard", name: "Wizard's hat", price: 120, about: "Does not contain wisdom.", kind: "hat" },
    { id: "hat_crown", name: "A crown", price: 250, about: "Best not to wear it near the King.", kind: "hat" },
  ],
  dyer: [
    { id: "dye_crimson", name: "Crimson", price: 30, about: "The Empire's own red.", kind: "dye", dye: ["#b23144", "#741a2b"] },
    { id: "dye_sea", name: "Sea blue", price: 30, about: "Straight from Tidewick.", kind: "dye", dye: ["#3f7fc0", "#2a5688"] },
    { id: "dye_plum", name: "Plum", price: 50, about: "Costly, and looks it.", kind: "dye", dye: ["#7d4a9c", "#54306b"] },
    { id: "dye_sun", name: "Veshara gold", price: 70, about: "Visible from the desert.", kind: "dye", dye: ["#e9b23c", "#b07c22"] },
  ],
  baker: [
    { id: "pie_cherry", name: "Cherry pie", price: 5, about: "Still warm.", kind: "food" },
    { id: "pie_mystery", name: "Mystery pie", price: 8, about: "Don't ask the geese.", kind: "food" },
  ],
  bram: [
    { id: "goose", name: "A goose", price: 150, about: "Follows you everywhere. Judges you.", kind: "goose" },
  ],
};
export const dyeColours = (id: string | null) => WARES.dyer.find((w) => w.id === id)?.dye ?? null;

/** Saves come from outside the game, so check every field before trusting it. */
export function readProgress(raw: unknown): Progress {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
  const known = new Set(Object.values(WARES).flat().map((w) => w.id));
  const owned = Array.isArray(s.owned) ? [...new Set(s.owned.filter((id): id is string => known.has(id as string)))] : [];
  const worn = (v: unknown) => (typeof v === "string" && owned.includes(v) ? v : null);
  const seen = Array.isArray(s.seen) ? LESSONS.filter((l) => (s.seen as unknown[]).includes(l)) : [];
  const days = num(s.days, 0), advance = s.advance === true;
  // Which tutorial step to pick up from. Anyone who hasn't had the currency pair lesson is sent to the wizard.
  const step = !seen.includes("pairs") ? (advance || days > 0 ? 1 : 0) : days > 0 ? 4 : 3;
  return {
    gold: num(s.gold, 0), owned, hat: worn(s.hat), dye: worn(s.dye), goose: owned.includes("goose"),
    advance, days, spot: Math.min(160, Math.max(40, num(s.spot, 100))), step, seen,
  };
}
