import { CameraControlsImpl, useKeyboardControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import BVHEcctrl, { characterStatus, useButtonStore, useEcctrlStore, type BVHEcctrlApi } from "bvhecctrl";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Actor } from "./Actor";
import { useStations } from "./Cast";
import { useSpots } from "./models";
import { stage, useGame } from "./store";

const RADIUS = 0.3, LENGTH = 0.5, FLOAT = 0.2;
/** Height of the controller's centre above the player's feet. */
export const CENTRE = LENGTH / 2 + RADIUS + FLOAT;
const REACH = 1.9;                         // how close you must be to talk
const WALK = 2.6, RUN = 5;                 // metres per second
const RUN_CLIP_FROM = 3.7, WALK_CLIP_BELOW = 3.4;
const CLIP_SPEED = { idle: 0, walk: 1.7, run: 4.4 }; // speed at which each clip's feet don't slide
const EYE = 1.1;                           // the camera looks at chest height

type Gait = keyof typeof CLIP_SPEED;
const { ACTION } = CameraControlsImpl;
const right = new THREE.Vector3();
CameraControlsImpl.install({ THREE });

/** Move a towards b, the same way at any frame rate. */
const ease = (a: number, b: number, rate: number, dt: number) => b + (a - b) * Math.exp(-rate * dt);

/** We update the camera ourselves, straight after the player moves, so the two never drift apart. */
function useFollowCamera(start: THREE.Vector3) {
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  const portrait = useThree((s) => s.size.width < s.size.height);
  const controls = useRef<CameraControlsImpl>(null);

  useEffect(() => {
    const c = new CameraControlsImpl(camera as THREE.PerspectiveCamera, canvas);
    c.minDistance = 2.5;
    c.maxDistance = 9;
    c.minPolarAngle = 0.5;
    c.maxPolarAngle = 1.45;
    c.smoothTime = 0.18;
    c.draggingSmoothTime = 0.06;
    c.mouseButtons = { left: ACTION.ROTATE, right: ACTION.ROTATE, middle: ACTION.NONE, wheel: ACTION.DOLLY };
    c.touches = { one: ACTION.TOUCH_ROTATE, two: ACTION.TOUCH_DOLLY_ROTATE, three: ACTION.NONE };
    void c.setLookAt(start.x, start.y + 2.9, start.z + 5, start.x, start.y + EYE, start.z, false);
    controls.current = stage.camera = c;
    return () => { c.dispose(); controls.current = stage.camera = null; };
  }, [camera, canvas, start]);

  useEffect(() => { void controls.current?.dollyTo(portrait ? 6 : 5.3, false); }, [portrait, start]);
  return controls;
}

export function Player() {
  const start = useSpots()("player_start");
  const stations = useStations();
  const body = useRef<BVHEcctrlApi>(null);
  const controls = useFollowCamera(start.position);
  const [, keys] = useKeyboardControls();
  const busy = useGame((s) => s.talk !== null || s.thrown);
  const clip = useGame((s) => s.clips.player);
  // The controller only sees colliders registered before its last render, so we
  // re-render when they change, and hold the player still until there is a floor.
  const ready = useEcctrlStore((s) => s.colliderMeshesArray.length > stations.filter((p) => p.model).length);
  const [gait, setGait] = useState<Gait>("idle");
  const [pace, setPace] = useState(WALK);  // current top speed, eased between walk and run
  const live = useRef({ pace: WALK, swing: 0, moved: false, look: start.position.clone() });

  useEffect(() => { stage.player = body.current; }, []);

  useFrame((three, delta) => {
    const cam = controls.current, group = body.current?.group;
    if (!cam || !group) return;
    if (group.position.y < -1) {           // should never happen, but never leave anyone falling
      group.position.copy(start.position).setY(start.position.y + CENTRE);
      body.current?.resetLinVel();
    }
    const now = live.current;
    // Match whoever is moving the player: the controller caps its time step, the guard scene barely does.
    const dt = Math.min(delta, busy ? 0.1 : 1 / 45);
    const { x, y, z } = group.position;
    const speed = busy ? 0 : Math.hypot(characterStatus.linvel.x, characterStatus.linvel.z);

    if (!busy) {
      const running = keys().run || useButtonStore.getState().buttons.run;
      now.pace = ease(now.pace, running ? RUN : WALK, 7, dt);
      if (Math.abs(now.pace - pace) > 0.03) setPace(now.pace);

      now.moved ||= speed > 0.5;
      if (!now.moved) body.current?.model?.quaternion.copy(start.rotation); // face the throne at first
    }
    setGait((g) => speed < 0.3 ? "idle"
      : speed > RUN_CLIP_FROM ? "run"
      : speed < WALK_CLIP_BELOW || g === "idle" ? "walk" : g);

    // Heading left or right gently swings the camera, so one thumb is enough. Never while you're looking around.
    right.setFromMatrixColumn(three.camera.matrixWorld, 0);
    const looking = cam.currentAction !== ACTION.NONE;
    const sideways = busy || looking ? 0 : characterStatus.inputDir.dot(right) * Math.min(speed, WALK);
    now.swing = ease(now.swing, -sideways * 0.35, 5, dt);
    if (Math.abs(now.swing) > 0.001) void cam.rotate(now.swing * dt, 0, true);

    now.look.x = ease(now.look.x, x, 14, dt);
    now.look.z = ease(now.look.z, z, 14, dt);
    now.look.y = ease(now.look.y, y - CENTRE, 7, dt);  // softer, so steps don't bump the view
    void cam.moveTo(now.look.x, now.look.y + EYE, now.look.z, false);
    cam.update(Math.min(delta, 0.1));

    if (busy) return;
    let near = null, best = REACH;
    for (const s of stations) {
      const d = Math.hypot(s.position.x - x, s.position.z - z);
      if (d < best) { best = d; near = s.id; }
    }
    useGame.getState().setNear(near);
  });

  return (
    <BVHEcctrl
      ref={body}
      position={[start.position.x, start.position.y + CENTRE + 0.05, start.position.z]}
      colliderCapsuleArgs={[RADIUS, LENGTH, 4, 8]}
      floatHeight={FLOAT}
      delay={0.3}
      paused={busy || !ready}
      maxWalkSpeed={pace}
      maxRunSpeed={pace}
    >
      <group position-y={-CENTRE}>
        <Actor
          model="apprentice"
          clip={clip ?? gait}
          speed={() => (clip || gait === "idle" ? 1 : Math.max(0.6,
            Math.hypot(characterStatus.linvel.x, characterStatus.linvel.z) / CLIP_SPEED[gait]))}
        />
      </group>
    </BVHEcctrl>
  );
}
