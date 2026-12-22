import { CameraControls, CameraControlsImpl } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import BVHEcctrl, { characterStatus, useAnimationStore, type BVHEcctrlApi } from "bvhecctrl";
import { useEffect, useRef } from "react";
import { Vector3 } from "three";
import { Actor } from "./Actor";
import { useStations } from "./Cast";
import { useSpots } from "./models";
import { stage, useGame } from "./store";

const RADIUS = 0.3, LENGTH = 0.5, FLOAT = 0.2;
/** Height of the controller's centre above the player's feet. */
export const CENTRE = LENGTH / 2 + RADIUS + FLOAT;
const REACH = 1.9;           // how close you must be to talk
const STRIDE_SPEED = 1.7;    // metres per second at which the walk clip looks right

const { ACTION } = CameraControlsImpl;
const right = new Vector3();

export function Player() {
  const start = useSpots()("player_start");
  const stations = useStations();
  const body = useRef<BVHEcctrlApi>(null);
  const camera = useRef<CameraControls>(null);
  const hasMoved = useRef(false);
  const portrait = useThree((s) => s.size.width < s.size.height);
  const moving = useAnimationStore((s) => s.animationStatus === "WALK" || s.animationStatus === "RUN");
  const busy = useGame((s) => s.talk !== null || s.thrown);
  const clip = useGame((s) => s.clips.player);

  useEffect(() => {
    stage.player = body.current;
  }, []);

  useEffect(() => {
    const { x, y, z } = start.position;
    void camera.current?.setLookAt(x, y + 2.9, z + (portrait ? 5.6 : 5), x, y + 1.1, z, false);
  }, [start, portrait]);

  useFrame((three, delta) => {
    const cam = camera.current, group = body.current?.group;
    if (!cam || !group) return;
    const { x, y, z } = group.position;
    void cam.moveTo(x, y - CENTRE + 1.1, z, true);
    if (busy) return;

    hasMoved.current ||= Math.hypot(characterStatus.linvel.x, characterStatus.linvel.z) > 0.5;
    if (!hasMoved.current) body.current?.model?.quaternion.copy(start.rotation); // face the throne at first

    // Turning left or right gently swings the camera, so one thumb is enough.
    right.setFromMatrixColumn(three.camera.matrixWorld, 0);
    const sideways = characterStatus.linvel.dot(right);
    if (Math.abs(sideways) > 0.2) void cam.rotate(-sideways * 0.35 * Math.min(delta, 0.1), 0, true);

    let near = null, best = REACH;
    for (const s of stations) {
      const d = Math.hypot(s.position.x - x, s.position.z - z);
      if (d < best) { best = d; near = s.id; }
    }
    useGame.getState().setNear(near);
  });

  return (
    <>
      <BVHEcctrl
        ref={body}
        position={[start.position.x, start.position.y + CENTRE + 0.05, start.position.z]}
        colliderCapsuleArgs={[RADIUS, LENGTH, 4, 8]}
        floatHeight={FLOAT}
        delay={0.3}
        paused={busy}
        maxWalkSpeed={2.8}
        maxRunSpeed={4.5}
      >
        <group position-y={-CENTRE}>
          <Actor
            model="apprentice"
            clip={clip ?? (moving && !busy ? "walk" : "idle")}
            speed={() => (clip || busy || !moving ? 1
              : Math.max(0.6, Math.hypot(characterStatus.linvel.x, characterStatus.linvel.z) / STRIDE_SPEED))}
          />
        </group>
      </BVHEcctrl>
      <CameraControls
        ref={camera}
        makeDefault
        minDistance={2.5}
        maxDistance={9}
        minPolarAngle={0.5}
        maxPolarAngle={1.45}
        smoothTime={0.18}
        mouseButtons={{ left: ACTION.ROTATE, right: ACTION.ROTATE, middle: ACTION.NONE, wheel: ACTION.DOLLY }}
        touches={{ one: ACTION.TOUCH_ROTATE, two: ACTION.TOUCH_DOLLY_ROTATE, three: ACTION.NONE }}
      />
    </>
  );
}
