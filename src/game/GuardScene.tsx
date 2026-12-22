import { useFrame, useThree } from "@react-three/fiber";
import type { CameraControls } from "@react-three/drei";
import { useMemo, useRef } from "react";
import { MathUtils, Quaternion, Vector3, type Object3D } from "three";
import { useSpots } from "./models";
import { CENTRE } from "./Player";
import { stage, useGame } from "./store";

// Seconds from the insult.
const HURL = 1.9, LAND = HURL + 1.1, STOP = LAND + 0.35, WALK_HOME = HURL + 2.1, GET_UP = HURL + 2.5, END = GET_UP + 1.95;
const FLIGHT = 3.2; // metres

const UP = new Vector3(0, 1, 0);
const toDoor = new Quaternion();                                   // characters face +Z
const toThrone = new Quaternion().setFromAxisAngle(UP, Math.PI);
const look = new Quaternion();

/** Height of the dais, its step, or the floor. Matches make_hall in the Blender script. */
const floorAt = (x: number, z: number) =>
  Math.abs(x) < 3 && z < -3.1 ? 0.4 : Math.abs(x) < 2.2 && z < -2.65 ? 0.2 : 0;

function walk(o: Object3D, lift: number, from: Vector3, to: Vector3, k: number, face: Object3D, end: Quaternion) {
  const t = MathUtils.clamp(k, 0, 1);
  o.position.lerpVectors(from, to, t);
  o.position.y = floorAt(o.position.x, o.position.z) + lift;
  if (t < 0.9) look.setFromAxisAngle(UP, Math.atan2(to.x - from.x, to.z - from.z));
  else look.copy(end);
  face.quaternion.slerp(look, 0.2);
}

/** Be rude to the Minister and two guards throw you across the hall. */
export function GuardScene() {
  const spot = useSpots();
  const controls = useThree((s) => s.controls) as CameraControls | null;
  const time = useRef(-1);
  const step = useRef(0);
  const from = useRef(new Vector3());
  const marks = useMemo(() => {
    const judged = spot("judgement").position;
    return {
      judged,
      guards: (["guard_a", "guard_b"] as const).map((id, i) => ({
        id,
        home: spot(id),
        post: new Vector3(judged.x + (i ? 0.42 : -0.42), 0, judged.z - 0.72),
      })),
    };
  }, [spot]);

  useFrame((_, dt) => {
    const { thrown, setClips, endThrow } = useGame.getState();
    const player = stage.player;
    if (!thrown || !player?.group || !player.model) { time.current = -1; return; }
    if (time.current < 0) {
      time.current = 0;
      step.current = 0;
      from.current.copy(player.group.position);
      player.resetLinVel();
      setClips({ minister: "point", player: "walk", guard_a: "walk", guard_b: "walk" });
      void controls?.rotateTo(0.75, 1.2, true);
      void controls?.dollyTo(5.5, true);
    }
    const t = (time.current += Math.min(dt, 0.1));
    const { judged, guards } = marks;
    const cue = (n: number, at: number, clips: Record<string, string>) => {
      if (step.current === n && t >= at) { step.current++; setClips(clips); }
    };
    cue(0, HURL - 0.15, { player: "idle", guard_a: "idle", guard_b: "idle" });
    cue(1, HURL, { player: "thrown", guard_a: "shove", guard_b: "shove" });
    cue(2, LAND, { king: "cheer" });
    cue(3, WALK_HOME, { guard_a: "walk", guard_b: "walk", minister: "idle" });
    cue(4, GET_UP, { player: "get_up", king: "idle" });

    if (t < HURL) walk(player.group, CENTRE, from.current, judged, t / (HURL - 0.2), player.model, toThrone);
    else {
      const k = MathUtils.clamp((t - HURL - 0.6) / (STOP - HURL - 0.6), 0, 1);
      player.group.position.set(judged.x, CENTRE, judged.z + FLIGHT * (1 - (1 - k) ** 2));
      player.model.quaternion.copy(toThrone);
    }
    for (const g of guards) {
      const o = stage.actors[g.id];
      if (!o) continue;
      if (t < HURL) walk(o, 0, g.home.position, g.post, t / (HURL - 0.2), o, toDoor);
      else if (t >= WALK_HOME) walk(o, 0, g.post, g.home.position, (t - WALK_HOME) / 1.9, o, g.home.rotation);
    }
    if (t >= END) {
      for (const g of guards) {
        stage.actors[g.id]?.position.copy(g.home.position);
        stage.actors[g.id]?.quaternion.copy(g.home.rotation);
      }
      endThrow();
    }
  });
  return null;
}
