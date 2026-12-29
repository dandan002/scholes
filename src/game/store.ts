import type { CameraControlsImpl } from "@react-three/drei";
import { characterStatus, useJoystickStore, type BVHEcctrlApi } from "bvhecctrl";
import type { Object3D, Vector3 } from "three";
import { create } from "zustand";
import { keepCloudSave, saveGame, start, type GameState, type Save } from "../lib/saves";
import * as market from "./market";
import { NEW_GAME, readProgress, type Progress, type ShopId, type Ware } from "./progress";
import { FILM, STATIONS, STEPS, type Choice, type Place, type StationId, type StepEvent } from "./script";

interface Talk { station: StationId; lines: string[]; line: number; choices: Choice[]; done?: StepEvent }
export interface DayState {
  customers: market.Customer[];
  move: number;
  index: number;
  phase: "arrive" | "ask" | "result" | "night" | "verdict";
  book: market.Book;
  grades: market.Grade[];
  result: market.Result | null;
  earned: number;
}
interface Game {
  mode: "title" | "film" | "play";
  booted: boolean;                          // saves have been read
  returning: boolean;                       // there was a save to come back to
  film: number;                             // which shot
  place: Place;
  entry: string;                            // SPOT_ marker you arrive at
  visit: number;                            // goes up on every arrival, so the player starts fresh
  fading: boolean;
  near: StationId | null;
  talk: Talk | null;
  lesson: "pairs" | "two" | null;          // Aldwin is teaching
  notebook: boolean;
  away: number | null;                      // metres to the next goal
  shop: ShopId | null;
  trying: Ware | null;                      // worn in the mirror, not yet paid for
  day: DayState | null;
  thrown: boolean;                          // the guards are dealing with you
  thrownFor: "manners" | "price";
  clips: Record<string, string>;            // actor -> clip, when a scene overrides the default
  progress: Progress;
  conflict: { here: Progress; there: Progress; cloud: Save } | null;
}

export const useGame = create<Game>(() => ({
  mode: "title", booted: false, returning: false, film: 0,
  place: "town", entry: "gate", visit: 0, fading: false,
  near: null, talk: null, lesson: null, notebook: false, away: null, shop: null, trying: null, day: null,
  thrown: false, thrownFor: "manners", clips: {}, progress: NEW_GAME, conflict: null,
}));
const { getState: get, setState: set } = useGame;

/** True whenever the player shouldn't be walking about. */
export const isBusy = (s: Game) =>
  s.mode !== "play" || s.fading || s.thrown || s.talk !== null || s.lesson !== null || s.notebook || s.shop !== null || s.day !== null || s.conflict !== null;

// ---- progress and saving
const update = (change: Partial<Progress>) => set((s) => ({ progress: { ...s.progress, ...change } }));

/** Something the tutorial may be waiting for. Doing things early skips ahead. */
export function did(event: StepEvent) {
  const i = STEPS.findIndex((s) => s.until === event);
  if (get().progress.step <= i) update({ step: i + 1 });
}

export function learned(what: string) {
  const { seen } = get().progress;
  if (!seen.includes(what)) update({ seen: [...seen, what] });
}
export function finishLesson(id: "pairs" | "two") {
  set({ lesson: null });
  learned(id);
  if (id === "pairs") did("met_wizard");
}

const toState = (p: Progress): GameState => ({ version: 1, chapter: p.days > 0 ? 2 : 1, ...p });
let timer: ReturnType<typeof setTimeout> | undefined;
let queue = Promise.resolve();
async function push(overwrite = false) {
  const here = get().progress;
  const result = await saveGame(toState(here), overwrite);
  if (result.status === "conflict") {
    set({ conflict: { here, there: readProgress(result.cloud.state), cloud: result.cloud } });
  }
}
useGame.subscribe((s, before) => {
  if (!s.booted || !before.booted || s.progress === before.progress || s.conflict) return;
  clearTimeout(timer);
  timer = setTimeout(() => { queue = queue.then(() => push()).catch(() => {}); }, 800);
});

export async function boot() {
  const { save, other } = await start().catch(() => ({ save: null, other: undefined }));
  const progress = readProgress(save?.state);
  set({
    progress, returning: save !== null, booted: true,
    conflict: other && save ? { here: readProgress(other.state), there: progress, cloud: save } : null,
  });
}
export async function settle(keep: "here" | "there") {
  const { conflict } = get();
  if (!conflict) return;
  set({ progress: conflict[keep], conflict: null });
  if (keep === "here") await push(true);
  else await keepCloudSave(conflict.cloud);
}

// ---- getting about
function arrive(place: Place, entry: string) {
  set((s) => ({ place, entry, visit: s.visit + 1, near: null }));
}
export function go(place: Place, entry: string) {
  if (get().fading) return;
  useJoystickStore.getState().resetJoystick();
  set({ fading: true });
  setTimeout(() => {
    arrive(place, entry);
    if (place === "hall") did("entered");
  }, 380);
  setTimeout(() => set({ fading: false }), 800);
}

export function play() {
  stage.shot = null;
  set({ mode: "play", thrown: false, clips: {} });
}
export function newGame() {
  set({ progress: { ...NEW_GAME }, near: null, away: null });
  watchFilm();
}
export function watchFilm() {
  set({ mode: "film" });
  showShot(0);
}
export function showShot(i: number) {
  const shot = FILM[i];
  if (!shot) return play();
  const before = get();
  set({ film: i, thrown: false, clips: {} });
  if (before.place !== shot.place || i === FILM.length - 1) arrive(shot.place, shot.place === "town" ? "gate" : "player_start");
  if (shot.thrown) set({ thrown: true });
}

// ---- meeting people
export const setNear = (near: StationId | null) => { if (near !== get().near) set({ near }); };
export const setClips = (clips: Record<string, string>) => set((s) => ({ clips: { ...s.clips, ...clips } }));

export function open(id: StationId) {
  if (isBusy(get())) return;
  useJoystickStore.getState().resetJoystick();        // the stick disappears mid-drag
  const s = STATIONS[id], { progress } = get();
  if (s.door) return go(s.door.to, s.door.entry);
  if (s.shop) return set({ shop: s.shop, trying: null });
  const taught = progress.seen.includes("pairs");
  if (id === "desk" && taught) return startDay();
  if (id === "wizard" && !taught) return set({ lesson: "pairs" });
  const lines = typeof s.lines === "function" ? s.lines(progress) : s.lines ?? [];
  const done = id === "pip" ? "met_pip" : undefined;
  set({ talk: { station: id, lines, line: 0, choices: s.choices ?? [], done } });
}
export function next() {
  const { talk, progress } = get();
  if (!talk) return;
  if (talk.line < talk.lines.length - 1) return set({ talk: { ...talk, line: talk.line + 1 } });
  if (talk.choices.length) return;
  set({ talk: null });
  if (talk.station === "pip" && !progress.advance) update({ advance: true, gold: progress.gold + 10 });
  if (talk.done) did(talk.done);
}
export function choose({ reply, guards, lesson }: Choice) {
  const { talk } = get();
  if (!talk) return;
  if (guards) set({ talk: null, near: null, thrown: true, thrownFor: "manners" });
  else if (lesson) set({ talk: null, lesson: "pairs" });
  else if (!reply) set({ talk: null });
  else set({ talk: { ...talk, lines: [reply], line: 0, choices: [] } });
}
export function endThrow() {
  const { mode, thrownFor } = get();
  if (mode !== "play") return set({ thrown: false, clips: {} });
  set({
    thrown: false, clips: {},
    talk: {
      station: "minister", line: 0, choices: [],
      lines: [thrownFor === "price"
        ? "That is what giving my money away costs! Keep today's pay. Ask the wizard for another lesson, and try again tomorrow."
        : "Let that be a lesson. Offer my treasury a bad price and you will get the same."],
    },
  });
}

// ---- shopping
export const tryOn = (trying: Ware | null) => set({ trying });
export const leaveShop = () => set({ shop: null, trying: null });
export function wear(ware: Ware, on = true) {
  if (ware.kind === "hat") update({ hat: on ? ware.id : null });
  if (ware.kind === "dye") update({ dye: on ? ware.id : null });
}
export function buy(ware: Ware) {
  const { progress } = get();
  const reusable = ware.kind !== "food";
  if (progress.gold < ware.price || (reusable && progress.owned.includes(ware.id))) return;
  update({ gold: progress.gold - ware.price, owned: reusable ? [...progress.owned, ware.id] : progress.owned });
  if (ware.kind === "goose") update({ goose: true });
  wear(ware);
  set({ trying: null });
  setClips({ player: "cheer" });
  setTimeout(() => { if (get().clips.player === "cheer") set({ clips: {} }); }, 1500);
}

// ---- a day at the desk
const setDay = (change: Partial<DayState>) => set((s) => (s.day ? { day: { ...s.day, ...change } } : s));
export function startDay() {
  const { progress } = get();
  const { customers, move } = market.makeDay(progress.days + 1, progress.spot);
  set({ near: null, day: { customers, move, index: 0, phase: "arrive", book: market.EMPTY, grades: [], result: null, earned: 0 } });
}
export function customerReady() {
  const { day, progress } = get();
  if (day?.phase !== "arrive") return;
  setDay({ phase: "ask" });
  if (day.customers[day.index]!.kind === "two" && !progress.seen.includes("two")) set({ lesson: "two" });
}
function settleCustomer(result: market.Result) {
  const day = get().day!;
  setDay({ phase: "result", result, book: result.book, grades: [...day.grades, result.grade], earned: day.earned + result.gold });
}
export function answer(opinion: market.Opinion) {
  const { day, progress } = get();
  if (day?.phase === "ask") settleCustomer(market.judge(day.customers[day.index]!, opinion, progress.spot, day.book));
}
export function offer(buyAt: number, sellAt: number) {
  const { day, progress } = get();
  if (day?.phase === "ask") settleCustomer(market.quote(day.customers[day.index]!, buyAt, sellAt, progress.spot, day.book));
}
export function nextCustomer() {
  const { day } = get();
  if (day?.phase !== "result") return;
  if (day.index < day.customers.length - 1) setDay({ index: day.index + 1, phase: "arrive", result: null });
  else setDay({ phase: "night", result: null });
}
export function morning() {
  const { day, progress } = get();
  if (day?.phase !== "night") return;
  const outcome = market.verdict(day.grades);
  if (outcome !== "thrown") return setDay({ phase: "verdict" });
  update({ gold: progress.gold + day.earned, days: progress.days + 1, spot: progress.spot + day.move });
  did("traded");
  set({ day: null, thrown: true, thrownFor: "price" });
}
export function collect() {
  const { day, progress } = get();
  if (day?.phase !== "verdict") return;
  const wages = day.earned + market.BONUS[market.verdict(day.grades)];
  update({ gold: progress.gold + wages, days: progress.days + 1, spot: progress.spot + day.move });
  did("traded");
  set({ day: null });
}

/** Live objects that scenes move directly, outside React. */
export const stage: {
  player: BVHEcctrlApi | null;
  camera: CameraControlsImpl | null;
  actors: Record<string, Object3D>;
  /** When set, the camera goes here instead of following the player. `cut` jumps rather than glides.
  *  `shift` slides the picture left and up by a share of the screen, to centre it in what a panel leaves free. */
  shot: { eye: Vector3; at: Vector3; cut?: boolean; shift?: { x: number; y: number } } | null;
} = { player: null, camera: null, actors: {}, shot: null };

// Lets the smoke test, and you in the dev console, see what is going on.
if (import.meta.env.DEV) Object.assign(window, { scholes: { useGame, stage, characterStatus } });
