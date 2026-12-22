import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Mesh } from "three";
import { useStations } from "./Cast";
import { STATIONS, STEPS, type StationId } from "./script";
import { isBusy, useGame } from "./store";

/** A gold diamond over whoever the tutorial wants you to see next. */
export function Marker() {
  const place = useGame((s) => s.place);
  const step = useGame((s) => STEPS[s.progress.step]);
  const busy = useGame(isBusy);
  const stations = useStations(place);
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.elapsedTime * 2;
    ref.current.position.y = height + Math.sin(clock.elapsedTime * 3) * 0.1;
  });
  if (!step || busy) return null;
  // If it's in the other place, point at the door.
  const id: StationId = STATIONS[step.target].place === place ? step.target : place === "town" ? "house_door" : "hall_door";
  const target = stations.find((s) => s.id === id)!;
  const height = target.position.y + (target.model ? 2.35 : 2.0);
  return (
    <mesh ref={ref} position={[target.position.x, height, target.position.z]} scale={[1, 1.5, 1]}>
      <octahedronGeometry args={[0.17]} />
      <meshBasicMaterial color="#ffc93c" />
    </mesh>
  );
}
