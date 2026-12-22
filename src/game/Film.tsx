import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { MathUtils, Vector3 } from "three";
import { FILM } from "./script";
import { showShot, stage, useGame } from "./store";

const from = new Vector3(), to = new Vector3();

/** Moves the camera on the title screen and through the opening film. The cast do the rest. */
export function Film() {
  const mode = useGame((s) => s.mode);
  const index = useGame((s) => s.film);
  const time = useRef(0);
  useEffect(() => { time.current = 0; }, [mode, index]);

  useFrame((_, dt) => {
    if (mode === "play") return;
    time.current += Math.min(dt, 0.1);
    const eye = new Vector3(), at = new Vector3();
    if (mode === "title") {
      const a = Math.sin(time.current * 0.09) * 0.55;
      eye.set(Math.sin(a) * 26 - 3, 13, 48);
      at.set(-3, 11, -20);
    } else {
      const shot = FILM[index]!;
      const k = MathUtils.smootherstep(time.current / shot.seconds, 0, 1);
      eye.lerpVectors(from.set(...shot.eye[0]), to.set(...shot.eye[1]), k);
      at.lerpVectors(from.set(...shot.at[0]), to.set(...shot.at[1]), k);
      const flung = shot.thrown && stage.player?.group;
      if (flung) {                                   // keep up with the unlucky one, who lands head first towards the door
        at.set(flung.position.x, 0.75, flung.position.z + MathUtils.smoothstep(time.current, 2.5, 3.1));
      }
      if (time.current >= shot.seconds) return showShot(index + 1);
    }
    stage.shot = { eye, at, cut: true };
  });
  return null;
}
