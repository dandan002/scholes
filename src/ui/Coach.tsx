import { useEffect, useState } from "react";
import { stage as world } from "../game/store";

const touch = matchMedia("(pointer: coarse)").matches;

/** First steps: shows how to walk, waits until you do, then shows how to look around. */
export function Coach() {
  const [stage, setStage] = useState<"walk" | "look" | "done">("walk");
  useEffect(() => {
    if (stage === "walk") {
      let from: { x: number; z: number } | null = null;
      const t = setInterval(() => {
        const p = world.player?.group?.position;
        if (!p) return;
        from ??= { x: p.x, z: p.z };
        if (Math.hypot(p.x - from.x, p.z - from.z) > 1.5) setStage("look");
      }, 150);
      return () => clearInterval(t);
    }
    if (stage !== "look") return;
    let from: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { if (e.target instanceof HTMLCanvasElement) from = { x: e.clientX, y: e.clientY }; };
    const move = (e: PointerEvent) => { if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 40) setStage("done"); };
    const up = () => { from = null; };
    addEventListener("pointerdown", down);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    return () => { removeEventListener("pointerdown", down); removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
  }, [stage]);

  if (stage === "done") return null;
  if (stage === "look") {
    return (
      <div className="coach look">
        <svg viewBox="0 0 120 44" aria-hidden="true"><path d="M14 22h92M24 12 12 22l12 10M96 12l12 10-12 10" /><circle className="finger" cx={60} cy={22} r={11} /></svg>
        <p>{touch ? "Drag here to look around" : "Drag with the mouse to look around"}</p>
      </div>
    );
  }
  return touch ? (
    <div className="coach walk"><p>Slide your thumb up to walk</p><svg viewBox="0 0 44 90" aria-hidden="true"><path d="M22 80V16M10 28 22 12l12 16" /></svg></div>
  ) : (
    <div className="coach keys"><div aria-hidden="true"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div><p>Hold W to walk forward</p></div>
  );
}
