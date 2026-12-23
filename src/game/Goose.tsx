import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MathUtils, Mesh, Quaternion, Vector3, type Group } from "three";
import { CENTRE } from "./body";
import { useModel, type Spot } from "./models";
import { stage } from "./store";

const UP = new Vector3(0, 1, 0);
const face = new Quaternion(), away = new Vector3();
const KEEP = 1.25;                       // how close a loyal goose follows

/** With a home it potters about on the spot. Without one it's yours, and follows you. */
export function Goose({ home }: { home?: Spot }) {
  const { scene } = useModel("props/goose");
  const body = useMemo(() => {
    const copy = scene.clone();
    copy.traverse((o) => { if (o instanceof Mesh) o.castShadow = true; });
    return copy;
  }, [scene]);
  const ref = useRef<Group>(null), waddle = useRef<Group>(null);
  const live = useRef({ placed: false, pace: 0, stride: Math.random() * 9 });

  useFrame(({ clock }, delta) => {
    const g = ref.current, w = waddle.current, now = live.current;
    if (!g || !w) return;
    const dt = Math.min(delta, 0.05);
    if (home) {
      const t = clock.elapsedTime + now.stride;
      w.rotation.x = Math.max(0, Math.sin(t * 0.7)) ** 6 * 0.7;     // an occasional peck at the grass
      w.rotation.y = Math.sin(t * 0.4) * 0.5;
      return;
    }
    const p = stage.player?.group?.position;
    if (!p) return;
    if (!now.placed) {
      now.placed = true;
      g.position.set(p.x + 0.9, p.y - CENTRE, p.z + 0.5);
    }
    away.set(p.x - g.position.x, 0, p.z - g.position.z);
    const gap = away.length();
    now.pace = MathUtils.damp(now.pace, gap > KEEP ? Math.min(8.5, (gap - KEEP) * 5) : 0, 8, dt);
    if (gap > 0.01) {
      g.position.addScaledVector(away.divideScalar(gap), Math.min(now.pace * dt, gap));
      face.setFromAxisAngle(UP, Math.atan2(away.x, away.z));
      g.quaternion.slerp(face, 1 - Math.exp(-9 * dt));
    }
    g.position.y = MathUtils.damp(g.position.y, p.y - CENTRE, 12, dt);
    now.stride += dt * (4 + now.pace * 5);
    w.rotation.z = Math.sin(now.stride) * Math.min(0.22, now.pace * 0.12);
    w.position.y = Math.abs(Math.cos(now.stride)) * Math.min(0.06, now.pace * 0.03);
  });

  return (
    <group ref={ref} position={home?.position} quaternion={home?.rotation}>
      <group ref={waddle}><primitive object={body} /></group>
    </group>
  );
}
