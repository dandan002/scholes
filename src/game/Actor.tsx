import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AnimationMixer, LoopOnce, LoopRepeat, Mesh, type AnimationAction } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { useClips, useModel } from "./models";

const GAITS = new Set(["walk", "run"]);
const HOLD_LAST_FRAME = new Set(["thrown", "get_up", "shove", "point", "bow"]);

/** One character. All of them share a skeleton, so any clip plays on anyone. */
export function Actor({ model, clip = "idle", speed }: {
  model: string;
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

  useFrame((_, dt) => mixer.update(Math.min(dt, 0.1) * (speed?.() ?? 1)));
  return <primitive object={body} />;
}
