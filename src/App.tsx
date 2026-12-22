import { KeyboardControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Fragment, Suspense, useEffect } from "react";
import { Cast } from "./game/Cast";
import { Film } from "./game/Film";
import { Hall } from "./game/Hall";
import { Marker } from "./game/Marker";
import { Player } from "./game/Player";
import { boot, useGame } from "./game/store";
import { Town } from "./game/Town";
import { Hud } from "./ui/Hud";

const KEYS = [
  { name: "forward", keys: ["ArrowUp", "KeyW"] },
  { name: "backward", keys: ["ArrowDown", "KeyS"] },
  { name: "leftward", keys: ["ArrowLeft", "KeyA"] },
  { name: "rightward", keys: ["ArrowRight", "KeyD"] },
  { name: "run", keys: ["ShiftLeft", "ShiftRight"] },
  { name: "jump", keys: [] },
];

function World() {
  const place = useGame((s) => s.place);
  const entry = useGame((s) => s.entry);
  const visit = useGame((s) => s.visit);
  return (
    <Fragment key={visit}>
      {place === "town" ? <Town /> : <Hall />}
      <Cast place={place} />
      <Player place={place} entry={entry} />
      <Marker />
      <Film />
    </Fragment>
  );
}

export function App() {
  useEffect(() => { void boot(); }, []);
  return (
    <KeyboardControls map={KEYS}>
      <Canvas flat shadows dpr={[1, 1.75]} camera={{ fov: 50, near: 0.1, far: 140 }}>
        <Suspense fallback={null}><World /></Suspense>
      </Canvas>
      <Hud />
    </KeyboardControls>
  );
}
