import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Quaternion, Vector3, type Group } from "three";
import { Actor } from "./Actor";
import { CENTRE } from "./body";
import { CUSTOMERS } from "./script";
import { customerReady, setClips, stage, useGame } from "./store";

const SEAT = new Vector3(-4.15, 0, -0.74);
const DOOR = new Vector3(-1.4, 0, 4.0), COUNTER = new Vector3(-4.6, 0, 1.0);
const STEP = 2.9;                                              // metres per second
const UP = new Vector3(0, 1, 0);
const toDesk = new Quaternion().setFromAxisAngle(UP, Math.PI);
const toCounter = new Quaternion().setFromAxisAngle(UP, Math.atan2(COUNTER.x - DOOR.x, COUNTER.z - DOOR.z));
const LENGTH = DOOR.distanceTo(COUNTER) / STEP;

/** Where the camera sits for each part of the day. The panel covers the bottom of a tall screen and the
 *  right of a wide one, so aim to leave everyone clear of it. */
const VIEW = {
  desk: { eye: [-1.9, 2.5, -3.5], tall: [-5.1, 0.4, 0.5], wide: [-6.9, 1.2, -0.7] },
  board: { eye: [-3.5, 2.2, 0.5], tall: [-7.3, 1.0, 0], wide: [-7.3, 1.6, -1.1] },
  minister: { eye: [1.2, 2.0, -1.5], tall: [1.7, 0.8, -4.3], wide: [2.6, 1.4, -4.3] },
} as const;

/** Seats the player, walks customers in one at a time, and points the camera. */
export function DayAtDesk() {
  const day = useGame((s) => s.day);
  const tall = useThree((s) => s.size.width < s.size.height);
  const phase = day?.phase, active = day !== null;
  const view = !day ? null : phase === "night" ? "board" : phase === "verdict" ? "minister" : "desk";

  useEffect(() => {
    if (!active) return;
    const p = stage.player;
    p?.resetLinVel();
    p?.group?.position.set(SEAT.x, CENTRE, SEAT.z);
    p?.model?.quaternion.identity();
  }, [active]);

  useEffect(() => {
    if (!view) return;
    stage.shot = { eye: new Vector3(...VIEW[view].eye), at: new Vector3(...VIEW[view][tall ? "tall" : "wide"]) };
    return () => { stage.shot = null; };
  }, [view, tall]);

  useEffect(() => {
    if (phase !== "verdict") return;
    setClips({ minister: "talk" });
    return () => setClips({ minister: "idle" });
  }, [phase]);

  if (!day || phase === "night" || phase === "verdict") return null;
  return <Customer key={day.index} model={CUSTOMERS[day.customers[day.index]!.who].model} />;
}

function Customer({ model }: { model: string }) {
  const ref = useRef<Group>(null);
  const time = useRef(0);
  const phase = useGame((s) => s.day?.phase);
  const grade = useGame((s) => s.day?.result?.grade);
  useFrame((_, dt) => {
    if (!ref.current) return;
    time.current += Math.min(dt, 0.1);
    const k = Math.min(time.current / LENGTH, 1);
    ref.current.position.lerpVectors(DOOR, COUNTER, k);
    if (k === 1) {
      ref.current.quaternion.slerp(toDesk, 1 - Math.exp(-10 * dt));
      customerReady();
    }
  });
  const clip = phase === "arrive" ? "walk" : phase === "ask" ? "talk"
    : grade === "giveaway" || grade === "terrible" ? "cheer" : grade === "good" || grade === "right" ? "bow" : "idle";
  return (
    <group ref={ref} position={DOOR} quaternion={toCounter}>
      <Actor model={model} clip={clip} speed={() => (clip === "walk" ? STEP / 1.7 : 1)} />
    </group>
  );
}
