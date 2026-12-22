import { characterStatus, useJoystickStore, type BVHEcctrlApi } from "bvhecctrl";
import type { CameraControlsImpl } from "@react-three/drei";
import type { Object3D } from "three";
import { create } from "zustand";
import { STATIONS, type Choice, type StationId } from "./script";

interface Talk { station: StationId; lines: string[]; line: number; choices: Choice[] }

interface Game {
  near: StationId | null;
  talk: Talk | null;
  thrown: boolean;                          // the guards are dealing with you
  clips: Record<string, string>;            // actor -> clip, when a scene overrides the default
  setNear: (near: StationId | null) => void;
  open: (station: StationId) => void;
  next: () => void;
  choose: (choice: Choice) => void;
  setClips: (clips: Record<string, string>) => void;
  endThrow: () => void;
}

export const useGame = create<Game>((set, get) => ({
  near: null,
  talk: null,
  thrown: false,
  clips: {},
  setNear: (near) => { if (near !== get().near) set({ near }); },
  open: (station) => {
    if (get().talk || get().thrown) return;
    useJoystickStore.getState().resetJoystick();   // the stick disappears mid-drag
    const { lines, choices = [] } = STATIONS[station];
    set({ talk: { station, lines, line: 0, choices } });
  },
  next: () => {
    const { talk } = get();
    if (!talk) return;
    if (talk.line < talk.lines.length - 1) set({ talk: { ...talk, line: talk.line + 1 } });
    else if (!talk.choices.length) set({ talk: null });
  },
  choose: ({ reply, guards }) => {
    const { talk } = get();
    if (!talk) return;
    if (guards) set({ talk: null, near: null, thrown: true });
    else set({ talk: { ...talk, lines: [reply], line: 0, choices: [] } });
  },
  setClips: (clips) => set((s) => ({ clips: { ...s.clips, ...clips } })),
  endThrow: () => set({
    thrown: false,
    clips: {},
    talk: {
      station: "minister", line: 0, choices: [],
      lines: ["Let that be a lesson. Offer my treasury a bad price and you will get the same."],
    },
  }),
}));

/** Live objects that scenes move directly, outside React. */
export const stage: {
  player: BVHEcctrlApi | null;
  camera: CameraControlsImpl | null;
  actors: Record<string, Object3D>;
} = {
  player: null,
  camera: null,
  actors: {},
};

// Lets the smoke test, and you in the dev console, see what is going on.
if (import.meta.env.DEV) Object.assign(window, { scholes: { useGame, stage, characterStatus } });
