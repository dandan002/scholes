import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Shape, type Group, type Mesh } from "three";
import { CENTRE } from "./body";
import { useStations } from "./Cast";
import { STATIONS, STEPS, type StationId } from "./script";
import { isBusy, stage, useGame } from "./store";

/** A gold diamond over whoever the tutorial wants you to see next, and an arrow at your feet pointing the way. */
export function Marker() {
  const place = useGame((s) => s.place);
  const step = useGame((s) => STEPS[s.progress.step]);
  const busy = useGame(isBusy);
  const stations = useStations(place);
  const ref = useRef<Mesh>(null);
  const arrow = useRef<Group>(null);
  const chevron = useMemo(() => {
    const s = new Shape();
    ([[0, 0.3], [0.3, -0.12], [0.16, -0.2], [0, 0.04], [-0.16, -0.2], [-0.3, -0.12]] as const).forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    return s;
  }, []);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.elapsedTime * 2;
    ref.current.position.y = height + Math.sin(clock.elapsedTime * 3) * 0.1;
    const p = stage.player?.group?.position;
    if (!p || !arrow.current) return;
    const dx = target.position.x - p.x, dz = target.position.z - p.z, far = Math.hypot(dx, dz);
    // Seen through walls, and never too small to spot, so you can't lose it.
    ref.current.scale.set(1, 1.5, 1).multiplyScalar(Math.max(1, far / 9));
    const reach = 1.05 + Math.sin(clock.elapsedTime * 5) * 0.08;
    arrow.current.visible = far > 2.6;
    arrow.current.position.set(p.x + (dx / far) * reach, p.y - CENTRE + 0.05, p.z + (dz / far) * reach);
    arrow.current.rotation.y = Math.atan2(dx, dz);
    const away = Math.round(far);
    if (useGame.getState().away !== away) useGame.setState({ away });
  });
  if (!step || busy) return null;
  // If it's in the other place, point at the door.
  const id: StationId = STATIONS[step.target].place === place ? step.target : place === "town" ? "house_door" : "hall_door";
  const target = stations.find((s) => s.id === id)!;
  const height = target.position.y + (target.model ? 2.35 : 2.0);
  return (<>
    <group ref={arrow}>
      <mesh rotation-x={-Math.PI / 2} rotation-z={Math.PI}>
        <shapeGeometry args={[chevron]} />
        <meshBasicMaterial color="#ffc93c" polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
    <mesh ref={ref} position={[target.position.x, height, target.position.z]} renderOrder={10}>
      <octahedronGeometry args={[0.17]} />
      <meshBasicMaterial color="#ffc93c" transparent depthTest={false} fog={false} />
    </mesh>
  </>);
}
