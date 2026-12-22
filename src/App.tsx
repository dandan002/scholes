import { KeyboardControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";
import { Cast } from "./game/Cast";
import { GuardScene } from "./game/GuardScene";
import { Hall } from "./game/Hall";
import { Player } from "./game/Player";
import { Hud } from "./ui/Hud";

const KEYS = [
  { name: "forward", keys: ["ArrowUp", "KeyW"] },
  { name: "backward", keys: ["ArrowDown", "KeyS"] },
  { name: "leftward", keys: ["ArrowLeft", "KeyA"] },
  { name: "rightward", keys: ["ArrowRight", "KeyD"] },
  { name: "run", keys: ["ShiftLeft", "ShiftRight"] },
  { name: "jump", keys: [] },
];

export function App() {
  return (
    <KeyboardControls map={KEYS}>
      <Canvas flat shadows dpr={[1, 1.75]} camera={{ fov: 50, near: 0.1, far: 60 }}>
        <color attach="background" args={["#241d2e"]} />
        <Suspense fallback={null}>
          <Hall />
          <Cast />
          <Player />
          <GuardScene />
        </Suspense>
      </Canvas>
      <Hud />
    </KeyboardControls>
  );
}
