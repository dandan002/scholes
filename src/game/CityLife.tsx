import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BufferAttribute, BufferGeometry, DoubleSide, Quaternion, Vector3, type Camera, type Group, type Mesh } from "three";
import { Actor, type Dye } from "./Actor";
import { stage } from "./store";

const UP = new Vector3(0, 1, 0);
const face = new Quaternion(), step = new Vector3();

// ---- people going about their day. Points are x, z on the ground; they walk the loop for ever.
type Look = { hat?: string; dye: Dye };
type Loop = [number, number][];
const ring = (r: number, way: 1 | -1, n = 12): Loop =>
  Array.from({ length: n }, (_, i) => [Math.sin((way * i * Math.PI * 2) / n) * r, -1 + Math.cos((way * i * Math.PI * 2) / n) * r]);
const WALKERS: (Look & { loop: Loop; pace: number; from: number })[] = [
  { loop: ring(4.3, 1), pace: 1.15, from: 2, hat: "hat_straw", dye: ["#c98a4b", "#8a5a33", "#d9d6d2", "#e8b48c"] },
  { loop: ring(3.6, -1), pace: 0.95, from: 7, dye: ["#a7506b", "#6d2f45", "#26222e", "#a66a43"] },
  { loop: [[-1.1, 27.5], [-1.1, 7.5], [-0.9, 7], [-0.7, 7.5], [-0.7, 27.5], [-0.9, 28]], pace: 1.3, from: 1, hat: "hat_feather", dye: ["#d6a63a", "#9c7420", "#c8743a", "#f2cdb0"] },
  { loop: [[-4.6, -6.7], [4.6, -6.7], [4.6, -7.1], [-4.6, -7.1]], pace: 1.05, from: 0, dye: ["#d9d2c4", "#8f8578", "#e0b65c", "#f2cdb0"] },
];
const CHATTING: (Look & { x: number; z: number; turn: number })[] = [
  { x: -4.7, z: 3.0, turn: 0.1, dye: ["#7a6aa8", "#4d4275", "#26222e", "#7d4b30"] },
  { x: -4.6, z: 4.25, turn: Math.PI + 0.1, dye: ["#e0b0a0", "#a86a5c", "#a5522f", "#f2cdb0"] },
];

const toPlayer = new Vector3(), toThem = new Vector3();
/** Nobody gets between the camera and you. */
function stepAside(g: Group, camera: Camera) {
  const p = stage.player?.group?.position;
  if (!p) return;
  toPlayer.subVectors(p, camera.position).setY(0);
  toThem.subVectors(g.position, camera.position).setY(0);
  const far = toPlayer.length();
  const along = toThem.dot(toPlayer.divideScalar(far || 1));
  const aside = Math.sqrt(Math.max(0, toThem.lengthSq() - along * along));
  g.visible = !(along > -0.5 && along < Math.min(far - 0.3, 9) && aside < 0.75);
}

function Walker({ loop, pace, from, hat, dye }: (typeof WALKERS)[number]) {
  const ref = useRef<Group>(null);
  const live = useRef({ next: (from + 1) % loop.length, speed: pace });
  useFrame(({ camera }, delta) => {
    const g = ref.current, now = live.current;
    if (!g) return;
    stepAside(g, camera);
    const dt = Math.min(delta, 0.1);
    const p = stage.player?.group?.position;
    const blocked = p !== undefined && Math.hypot(p.x - g.position.x, p.z - g.position.z) < 0.95;
    now.speed += ((blocked ? 0 : pace) - now.speed) * (1 - Math.exp(-8 * dt));       // polite: waits for you
    const [x, z] = loop[now.next]!;
    step.set(x - g.position.x, 0, z - g.position.z);
    const gap = step.length();
    if (gap < 0.15) { now.next = (now.next + 1) % loop.length; return; }
    g.position.addScaledVector(step.divideScalar(gap), Math.min(now.speed * dt, gap));
    face.setFromAxisAngle(UP, Math.atan2(step.x, step.z));
    g.quaternion.slerp(face, 1 - Math.exp(-6 * dt));
  });
  const [x, z] = loop[from]!;
  return (
    <group ref={ref} position={[x, 0.02, z]}>
      <Actor model="apprentice" clip="walk" hat={hat} dye={dye} speed={() => live.current.speed / 1.7} />
    </group>
  );
}

export function Townsfolk() {
  const pair = useRef<Group>(null);
  useFrame(({ camera }) => { for (const g of pair.current?.children ?? []) stepAside(g as Group, camera); });
  return (
    <>
      {WALKERS.map((w, i) => <Walker key={i} {...w} />)}
      <group ref={pair}>{CHATTING.map(({ x, z, turn, hat, dye }, i) => (
        <group key={i} position={[x, 0.02, z]} rotation-y={turn}>
          <Actor model="apprentice" clip={i ? "talk" : "idle"} hat={hat} dye={dye} />
        </group>
      ))}</group>
    </>
  );
}

// ---- birds round the cathedral, and a few over the river
const FLOCK = Array.from({ length: 9 }, (_, i) => ({
  centre: i < 6 ? [-7, 33 + (i % 3) * 2.2, -56] : [6, 9 + i * 0.4, 26],
  radius: i < 6 ? 13 + i * 1.7 : 11 + i,
  pace: (i % 2 ? 1 : -1) * (0.2 + (i % 4) * 0.03),
  phase: i * 1.9,
  size: i < 6 ? 1.1 : 0.3,
}));

export function Birds() {
  const wing = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array([0, 0, -0.22, 0, 0, 0.22, 1, 0, -0.12]), 3));
    return g;
  }, []);
  const birds = useRef<(Group | null)[]>([]);
  useFrame(({ clock }) => {
    FLOCK.forEach((b, i) => {
      const g = birds.current[i];
      if (!g) return;
      const t = clock.elapsedTime, a = b.phase + t * b.pace;
      g.position.set(b.centre[0]! + Math.cos(a) * b.radius, b.centre[1]! + Math.sin(t * 0.6 + b.phase) * 0.8, b.centre[2]! + Math.sin(a) * b.radius);
      g.rotation.y = -a + (b.pace > 0 ? Math.PI : 0);
      const flap = Math.sin(t * 7 + b.phase) * 0.55 * Math.max(0.15, Math.sin(t * 0.5 + b.phase)) + 0.15;
      const [left, right] = g.children as [Mesh, Mesh];
      left.rotation.z = flap;
      right.rotation.z = -flap;
    });
  });
  return (
    <>
      {FLOCK.map((b, i) => (
        <group key={i} ref={(g) => { birds.current[i] = g; }} scale={b.size}>
          <mesh geometry={wing}><meshBasicMaterial color="#fbf7ee" side={DoubleSide} /></mesh>
          <mesh geometry={wing} scale-x={-1}><meshBasicMaterial color="#e6e2da" side={DoubleSide} /></mesh>
        </group>
      ))}
    </>
  );
}
