import { useProgress } from "@react-three/drei";
import { Joystick } from "bvhecctrl";
import { useEffect, useState } from "react";
import { STATIONS } from "../game/script";
import { useGame } from "../game/store";

const touch = matchMedia("(pointer: coarse)").matches;

function Loading() {
  const { active, progress } = useProgress();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (active || progress < 100) return;
    const t = setTimeout(() => setDone(true), 300);
    return () => clearTimeout(t);
  }, [active, progress]);
  if (done) return null;
  return (
    <div className="loading" role="status">
      <h1>The Royal Trading House</h1>
      <progress value={progress} max={100} aria-label="Loading" />
      <p>Lighting the torches</p>
    </div>
  );
}

function Dialogue() {
  const talk = useGame((s) => s.talk);
  const { next, choose } = useGame.getState();
  if (!talk) return null;
  const last = talk.line === talk.lines.length - 1;
  return (
    <section className="talk" aria-live="polite">
      <h2>{STATIONS[talk.station].name}</h2>
      <p>{talk.lines[talk.line]}</p>
      {last && talk.choices.length
        ? talk.choices.map((c) => <button key={c.label} className="choice" onClick={() => choose(c)}>{c.label}</button>)
        : <button onClick={next}>{last ? "Done" : "Next"}</button>}
    </section>
  );
}

export function Hud() {
  const near = useGame((s) => s.near);
  const talking = useGame((s) => s.talk !== null);
  const thrown = useGame((s) => s.thrown);
  const [moved, setMoved] = useState(false);
  const free = !talking && !thrown;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !(e.code === "KeyE" || e.code === "Enter")) return;
      if (e.target instanceof HTMLButtonElement && e.code === "Enter") return; // the button handles it
      const { talk, near, open, next } = useGame.getState();
      if (talk) next();
      else if (near) open(near);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (near) setMoved(true); }, [near]);

  return (
    <>
      {free && !moved && (
        <p className="hint">{touch ? "Left thumb walks. Drag to look." : "WASD to walk, Shift to run, drag to look."}</p>
      )}
      {touch && free && (
        <Joystick
          joystickWrapperStyle={{ left: "max(16px, env(safe-area-inset-left))", bottom: "max(20px, env(safe-area-inset-bottom))", touchAction: "none" }}
          joystickBaseStyle={{ background: "rgba(239, 221, 176, .22)", border: "2px solid rgba(239, 221, 176, .55)" }}
          joystickKnobStyle={{ background: "#e3ae3c" }}
        />
      )}
      {free && near && (
        <button className="act" onClick={() => useGame.getState().open(near)}>
          {STATIONS[near].action}{!touch && <kbd>E</kbd>}
        </button>
      )}
      {thrown && <p className="shout">Guards!</p>}
      <Dialogue />
      <Loading />
    </>
  );
}
