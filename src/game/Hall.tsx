import { useFrame } from "@react-three/fiber";
import { StaticCollider } from "bvhecctrl";
import { useMemo, useRef } from "react";
import { CatmullRomCurve3, Mesh, Vector3, type Group, type Object3D } from "three";
import { useModel, useSpots } from "./models";

const HALF_W = 8, HALF_D = 6, ATTACHED = 0.8;
const TORCHLIGHT: [number, number, number][] = [[-7, 2.7, 0], [7, 2.7, 0], [-3.3, 2.7, -5.1], [3.3, 2.7, -5.1]];

/** Which walls the camera is outside of. Those are hidden, with everything fixed to them. */
const OUTSIDE: ((p: Vector3) => number)[] = [
  (p) => HALF_D + p.z, (p) => HALF_D - p.z, (p) => HALF_W + p.x, (p) => HALF_W - p.x,
];

export function Hall() {
  const { scene } = useModel("hall");
  const collision = useModel("hall_collision").scene;

  const walls = useMemo(() => {
    const sides: Object3D[][] = [[], [], [], []];
    const at = new Vector3();
    for (const o of scene.children) {
      const isWall = o.name.startsWith("wall_");
      o.traverse((m) => {
        if (!(m instanceof Mesh)) return;
        m.receiveShadow = true;
        m.castShadow = !isWall && o.name !== "floor";
      });
      if (o.name === "floor" || o.name.startsWith("SPOT_")) continue;
      o.getWorldPosition(at);
      OUTSIDE.forEach((gap, i) => { if (gap(at) < ATTACHED && !o.name.startsWith("throne")) sides[i]!.push(o); });
    }
    return sides;
  }, [scene]);

  useFrame(({ camera }) => {
    for (const side of walls) for (const o of side) o.visible = true;
    OUTSIDE.forEach((gap, i) => {
      if (gap(camera.position) < 0.1) for (const o of walls[i]!) o.visible = false;
    });
  });

  return (
    <>
      <hemisphereLight args={["#dfe6ff", "#8a6a4a", 1.5]} />
      <directionalLight
        position={[-5, 11, 7]}
        intensity={1.9}
        color="#fff0d8"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-normalBias={0.04}
      />
      {TORCHLIGHT.map((p) => <pointLight key={p.join()} position={p} color="#ff9a45" intensity={5} distance={7} />)}
      <primitive object={scene} />
      <StaticCollider>
        <primitive object={collision} visible={false} />
      </StaticCollider>
      <Projection />
    </>
  );
}

/** A glowing payoff floating over the wizard's table: a straddle, seen from the side. */
function Projection() {
  const { position } = useSpots()("projection");
  const ref = useRef<Group>(null);
  const curve = useMemo(() => new CatmullRomCurve3(
    Array.from({ length: 25 }, (_, i) => {
      const x = (i - 12) / 12;
      return new Vector3(x * 0.6, Math.sqrt(x * x + 0.02) * 0.5, 0);
    }),
  ), []);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.elapsedTime * 0.5;
    ref.current.position.y = position.y + 0.25 + Math.sin(clock.elapsedTime * 1.4) * 0.04;
  });
  return (
    <group ref={ref} position={position}>
      <mesh>
        <tubeGeometry args={[curve, 48, 0.014, 6]} />
        <meshBasicMaterial color="#7fe6f0" />
      </mesh>
      <mesh rotation-z={Math.PI / 2} position-y={0.14}>
        <cylinderGeometry args={[0.005, 0.005, 1.3, 6]} />
        <meshBasicMaterial color="#f6d667" />
      </mesh>
    </group>
  );
}
