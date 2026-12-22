import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { Quaternion, Vector3 } from "three";
import { CENTRE } from "./body";
import { setClips, stage, useGame } from "./store";

const SEAT = new Vector3(3.55, 0, -1.25), WIZARD = new Vector3(4.8, 0, -1.7);
const EYE = new Vector3(4.0, 2.2, 3.2);
const facing = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(WIZARD.x - SEAT.x, WIZARD.z - SEAT.z));

/** Stands you beside Aldwin for a lesson, with both of you clear of the panel. */
export function Classroom() {
  const teaching = useGame((s) => s.lesson === "basics");
  const tall = useThree((s) => s.size.width < s.size.height);
  useEffect(() => {
    if (!teaching) return;
    const p = stage.player;
    p?.resetLinVel();
    p?.group?.position.set(SEAT.x, CENTRE, SEAT.z);
    p?.model?.quaternion.copy(facing);
    setClips({ wizard: "talk" });
    stage.shot = { eye: EYE.clone(), at: tall ? new Vector3(4.3, -0.15, -1.5) : new Vector3(5.7, 0.95, -1.5) };
    return () => { stage.shot = null; setClips({ wizard: "idle" }); };
  }, [teaching, tall]);
  return null;
}
