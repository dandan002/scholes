import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  AnimationMixer, CanvasTexture, LoopOnce, LoopRepeat, Matrix4, Mesh, MeshStandardMaterial, NearestFilter,
  SRGBColorSpace, type AnimationAction, type Object3D,
} from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { useClips, useModel } from "./models";

const GAITS = new Set(["walk", "run"]);
const HOLD_LAST_FRAME = new Set(["thrown", "get_up", "shove", "point", "bow"]);

/** New colours for the apprentice model: tunic, its trim, then optionally hair and skin. */
export type Dye = [cloth: string, trim: string, hair?: string, skin?: string];
const CELLS = [[0, 48], [8, 48], [48, 56], [0, 56]] as const;    // where those sit in PALETTE's texture

function dyed(material: MeshStandardMaterial, dye: Dye) {
  const image = material.map!.image as HTMLImageElement;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const paint = canvas.getContext("2d")!;
  paint.drawImage(image, 0, 0);
  dye.forEach((colour, i) => {
    if (!colour) return;
    paint.fillStyle = colour;
    paint.fillRect(CELLS[i]![0], CELLS[i]![1], 8, 8);
  });
  const map = new CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = SRGBColorSpace;
  map.magFilter = map.minFilter = NearestFilter;
  map.generateMipmaps = false;
  const copy = material.clone();
  copy.map = map;
  return copy;
}

/** Hangs a hat on the head bone. Hats are modelled in place, so undo the bone's resting position. */
function Hat({ id, body, rest }: { id: string; body: Object3D; rest: Object3D }) {
  const { scene } = useModel(`props/${id}`);
  useLayoutEffect(() => {
    rest.updateMatrixWorld(true);
    const hat = scene.clone();
    hat.traverse((o) => { if (o instanceof Mesh) o.castShadow = true; });
    hat.applyMatrix4(new Matrix4().copy(rest.getObjectByName("head")!.matrixWorld).invert());
    body.getObjectByName("head")!.add(hat);
    return () => { hat.removeFromParent(); };
  }, [scene, body, rest]);
  return null;
}

/** One character. All of them share a skeleton, so any clip plays on anyone. */
export function Actor({ model, clip = "idle", speed, hat, dye }: {
  model: string;
  hat?: string | null;
  dye?: Dye | null;
  clip?: string;
  speed?: () => number;      // live playback speed, for matching footsteps to movement
}) {
  const { scene } = useModel(`characters/${model}`);
  const clips = useClips();
  const { body, mixer } = useMemo(() => {
    const body = clone(scene);
    body.traverse((o) => {
      if (o instanceof Mesh) { o.castShadow = true; o.frustumCulled = false; }
    });
    return { body, mixer: new AnimationMixer(body) };
  }, [scene]);
  const current = useRef<AnimationAction | null>(null);
  const playing = useRef("");

  useEffect(() => {
    const found = clips.find((c) => c.name === clip);
    if (!found) throw new Error(`animations.glb has no clip "${clip}"`);
    const once = HOLD_LAST_FRAME.has(clip);
    const action = mixer.clipAction(found).reset().setLoop(once ? LoopOnce : LoopRepeat, once ? 1 : Infinity);
    action.clampWhenFinished = once;
    action.play();
    const last = current.current;
    if (last && last !== action) {
      const stride = GAITS.has(clip) && GAITS.has(playing.current);
      // Walk to run: land on the same foot, so the legs never skip.
      if (stride) action.time = (last.time / last.getClip().duration) * found.duration;
      last.crossFadeTo(action, stride ? 0.25 : 0.15, false);
    }
    else if (clip === "idle") action.time = Math.random() * found.duration; // so nobody breathes in unison
    current.current = action;
    playing.current = clip;
  }, [clip, clips, mixer]);

  useLayoutEffect(() => {
    if (!dye) return;
    const undo: (() => void)[] = [];
    body.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial) || !o.material.map) return;
      const plain = o.material, copy = dyed(plain, dye);
      o.material = copy;
      undo.push(() => { o.material = plain; copy.map?.dispose(); copy.dispose(); });
    });
    return () => undo.forEach((f) => f());
  }, [body, dye]);

  useFrame((_, dt) => mixer.update(Math.min(dt, 0.1) * (speed?.() ?? 1)));
  return (
    <>
      <primitive object={body} />
      {hat && <Hat key={hat} id={hat} body={body} rest={scene} />}
    </>
  );
}
