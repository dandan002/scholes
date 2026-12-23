import { CameraControlsImpl, useKeyboardControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import BVHEcctrl, { characterStatus, useButtonStore, useEcctrlStore, type BVHEcctrlApi } from "bvhecctrl";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Actor } from "./Actor";
import { useStations } from "./Cast";
import { useSpots, type Spot } from "./models";
import { CENTRE, FLOAT, LENGTH, RADIUS, ease } from "./body";
import { Goose } from "./Goose";
import { dyeColours } from "./progress";
import type { Place } from "./script";
import { isBusy, setNear, stage, useGame } from "./store";

const REACH = 1.9;                         // how close you must be to talk
const WALK = 3, RUN = 7.5;                 // metres per second
const RUN_CLIP_FROM = 4.2, WALK_CLIP_BELOW = 3.8;
const CLIP_SPEED = { idle: 0, walk: 1.7, run: 4.4 }; // speed at which each clip's feet don't slide
/** Indoors the camera looks down at your chest. In town it looks level, over your head, to take in the skyline. */
const VIEW = {
  hall: { eye: 1.1, polar: 1.2, lowest: 1.45, fov: 50 },
  town: { eye: 1.95, polar: 1.5, lowest: 1.56, fov: 56 },
};

type Gait = keyof typeof CLIP_SPEED;
const { ACTION } = CameraControlsImpl;
const right = new THREE.Vector3(), forward = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), turned = new THREE.Quaternion();
const FOV_SHOT = { wide: 46, tall: 68 };        // a tall screen needs a wider lens to fit a scene in
CameraControlsImpl.install({ THREE });

/** We update the camera ourselves, straight after the player moves, so the two never drift apart. */
function useFollowCamera({ position: start, rotation }: Spot, view: (typeof VIEW)["town"]) {
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  const portrait = useThree((s) => s.size.width < s.size.height);
  const controls = useRef<CameraControlsImpl>(null);

  useEffect(() => {
    const c = new CameraControlsImpl(camera as THREE.PerspectiveCamera, canvas);
    c.minDistance = 2.5;
    c.maxDistance = 9;
    c.minPolarAngle = 0.5;
    c.maxPolarAngle = view.lowest;
    c.smoothTime = 0.18;
    c.draggingSmoothTime = 0.06;
    c.mouseButtons = { left: ACTION.ROTATE, right: ACTION.ROTATE, middle: ACTION.NONE, wheel: ACTION.DOLLY };
    c.touches = { one: ACTION.TOUCH_ROTATE, two: ACTION.TOUCH_DOLLY_ROTATE, three: ACTION.NONE };
    forward.set(0, 0, 1).applyQuaternion(rotation);           // begin behind the player, whichever way they face
    void c.setLookAt(start.x - forward.x * 5, start.y + view.eye + 5 / Math.tan(view.polar), start.z - forward.z * 5, start.x, start.y + view.eye, start.z, false);
    controls.current = stage.camera = c;
    return () => { c.dispose(); controls.current = stage.camera = null; };
  }, [camera, canvas, start, rotation, view]);

  useEffect(() => { void controls.current?.dollyTo(portrait ? 6 : 5.3, false); }, [portrait, start]);
  return { controls, reach: portrait ? 6 : 5.3, portrait };
}

export function Player({ place, entry }: { place: Place; entry: string }) {
  const start = useSpots(place)(entry);
  const stations = useStations(place);
  const body = useRef<BVHEcctrlApi>(null);
  const { controls, reach, portrait } = useFollowCamera(start, VIEW[place]);
  const { eye: EYE, polar, fov: FOV } = VIEW[place];
  const [, keys] = useKeyboardControls();
  const busy = useGame(isBusy);
  const hat = useGame((s) => (s.trying?.kind === "hat" ? s.trying.id : s.progress.hat));
  const dye = useGame((s) => dyeColours(s.trying?.kind === "dye" ? s.trying.id : s.progress.dye));
  const goose = useGame((s) => s.progress.goose);
  const clip = useGame((s) => s.clips.player);
  // The controller only sees colliders registered before its last render, so we
  // re-render when they change, and hold the player still until there is a floor.
  const ready = useEcctrlStore((s) => s.colliderMeshesArray.length > stations.filter((p) => p.model).length);
  const [gait, setGait] = useState<Gait>("idle");
  const [pace, setPace] = useState(WALK);  // current top speed, eased between walk and run
  const live = useRef({
    pace: WALK, swing: 0, moved: false, look: start.position.clone(), chest: EYE,
    filming: false, shiftX: 0, shiftY: 0, eye: new THREE.Vector3(), at: new THREE.Vector3(),
  });

  useEffect(() => {
    stage.player = body.current;
    return () => { stage.player = null; };
  }, []);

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
      if (!now.moved) body.current?.model?.quaternion.copy(start.rotation);
    }
    setGait((g) => speed < 0.3 ? "idle"
      : speed > RUN_CLIP_FROM ? "run"
      : speed < WALK_CLIP_BELOW || g === "idle" ? "walk" : g);

    // A film, or a day at the desk, takes the camera. Afterwards it glides back from wherever it was.
    const lens = three.camera as THREE.PerspectiveCamera, shot = stage.shot;
    const fov = shot ? (portrait ? FOV_SHOT.tall : FOV_SHOT.wide) : FOV;
    if (Math.abs(lens.fov - fov) > 0.01) {
      lens.fov = shot?.cut ? fov : ease(lens.fov, fov, 5, dt);
      lens.updateProjectionMatrix();
    }
    const glide = shot?.cut ? 1 : 1 - Math.exp(-3.5 * Math.min(delta, 0.1));
    const shiftX = shot?.shift?.x ?? 0, shiftY = shot?.shift?.y ?? 0;
    now.shiftX += (shiftX - now.shiftX) * glide;
    now.shiftY += (shiftY - now.shiftY) * glide;
    const { width: w, height: h } = three.size;
    if (Math.abs(now.shiftX) + Math.abs(now.shiftY) > 0.002) lens.setViewOffset(w, h, now.shiftX * w, now.shiftY * h, w, h);
    else if (lens.view?.enabled) lens.clearViewOffset();
    if (shot) {
      if (!now.filming) {
        now.filming = true;
        now.eye.copy(lens.position);
        now.at.copy(now.look).setY(now.look.y + EYE);
      }
      now.eye.lerp(shot.eye, glide);
      now.at.lerp(shot.at, glide);
      lens.position.copy(now.eye);
      lens.lookAt(now.at);
      return;
    }
    if (now.filming) {
      now.filming = false;
      void cam.setLookAt(...now.eye.toArray(), ...now.at.toArray(), false);
      void cam.dollyTo(reach, true);
      void cam.rotatePolarTo(polar, true);
      now.look.copy(now.at).setY(now.at.y - EYE);
    }
    const { shop } = useGame.getState();
    if (shop && body.current?.model) {     // turn round and show off what you're trying on
      turned.setFromAxisAngle(UP, Math.atan2(lens.position.x - x, lens.position.z - z));
      body.current.model.quaternion.slerp(turned, 1 - Math.exp(-7 * dt));
    }
    now.chest = ease(now.chest, shop ? (portrait ? 0.1 : 1.1) : EYE, 5, dt);  // clear of the shop's shelf

    // Heading left or right gently swings the camera, so one thumb is enough. Never while you're looking around.
    right.setFromMatrixColumn(three.camera.matrixWorld, 0);
    const looking = cam.currentAction !== ACTION.NONE;
    const sideways = busy || looking ? 0 : characterStatus.inputDir.dot(right) * Math.min(speed, WALK);
    now.swing = ease(now.swing, -sideways * 0.35, 5, dt);
    if (Math.abs(now.swing) > 0.001) void cam.rotate(now.swing * dt, 0, true);

    now.look.x = ease(now.look.x, x, 14, dt);
    now.look.z = ease(now.look.z, z, 14, dt);
    now.look.y = ease(now.look.y, y - CENTRE, 7, dt);  // softer, so steps don't bump the view
    void cam.moveTo(now.look.x, now.look.y + now.chest, now.look.z, false);
    cam.update(Math.min(delta, 0.1));

    if (busy) return;
    let near = null, best = 1;
    for (const s of stations) {
      const d = Math.hypot(s.position.x - x, s.position.z - z) / (s.reach ?? REACH);
      if (d < best) { best = d; near = s.id; }
    }
    setNear(near);
  });

  const shopping = useGame((s) => s.shop !== null);
  useEffect(() => { void controls.current?.dollyTo(shopping ? (portrait ? 4.8 : 3.6) : reach, true); }, [controls, shopping, reach, portrait]);

  return (<>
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
          hat={hat}
          dye={dye}
          speed={() => (clip || gait === "idle" ? 1 : Math.max(0.6,
            Math.hypot(characterStatus.linvel.x, characterStatus.linvel.z) / CLIP_SPEED[gait]))}
        />
      </group>
    </BVHEcctrl>
    {goose && <Goose />}
  </>);
}
