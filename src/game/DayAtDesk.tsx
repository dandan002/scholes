import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Quaternion, Vector3, type Group } from "three";
import { Actor } from "./Actor";
import { CENTRE } from "./body";
import { useModel } from "./models";
import { CUSTOMERS } from "./script";
import { customerReady, setClips, stage, useGame } from "./store";

const SEAT = new Vector3(-4.6, 0, -0.76);
const DOOR = new Vector3(-1.4, 0, 4.0), COUNTER = new Vector3(-4.6, 0, 1.0);
const STEP = 2.9;                                              // metres per second
const UP = new Vector3(0, 1, 0);
const toDesk = new Quaternion().setFromAxisAngle(UP, Math.PI);
const toCounter = new Quaternion().setFromAxisAngle(UP, Math.atan2(COUNTER.x - DOOR.x, COUNTER.z - DOOR.z));
const LENGTH = DOOR.distanceTo(COUNTER) / STEP;

/** Every view is straight on. At the desk that's from behind and above you, looking at your customer. */
const VIEW = {
  desk: { eye: [-4.6, 3.75, -3.45], at: [-4.6, 0.95, 0.4] },
  board: { eye: [-3.9, 1.95, 0], at: [-7.3, 1.75, 0] },
  minister: { eye: [1.7, 2.1, -1.2], at: [1.7, 1.45, -4.3] },
} as const;
/** The panel covers the bottom of a tall screen and the right of a wide one. Slide the picture into what's left. */
const clearOfPanel = (width: number, height: number) =>
  width < height ? { x: 0, y: 0.23 } : { x: (Math.min(430, width * 0.52) + 16) / (2 * width), y: 0 };

/** Seats the player, walks customers in one at a time, and points the camera. */
export function DayAtDesk() {
  const day = useGame((s) => s.day);
  const width = useThree((s) => s.size.width), height = useThree((s) => s.size.height);
  const { scene } = useModel("hall");
  const phase = day?.phase, active = day !== null;
  const view = !day ? null : phase === "night" ? "board" : phase === "verdict" ? "minister" : "desk";

  useEffect(() => {
    if (!active) return;
    const p = stage.player;
    p?.resetLinVel();
    p?.group?.position.set(SEAT.x, CENTRE, SEAT.z);
    p?.model?.quaternion.identity();
    const stool = scene.children.find((o) => o.name.startsWith("stool"));   // you're standing where it is
    if (stool) stool.visible = false;
    return () => { if (stool) stool.visible = true; };
  }, [active, scene]);

  useEffect(() => {
    if (!view) return;
    stage.shot = { eye: new Vector3(...VIEW[view].eye), at: new Vector3(...VIEW[view].at), shift: clearOfPanel(width, height) };
    return () => { stage.shot = null; };
  }, [view, width, height]);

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
