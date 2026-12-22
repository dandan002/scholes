import { useProgress } from "@react-three/drei";
import { useEffect, useState } from "react";
import type { Progress } from "../game/progress";
import { STATIONS, STEPS } from "../game/script";
import { choose, isBusy, next, open, settle, useGame } from "../game/store";
import { DayPanel } from "./DayPanel";
import { Joystick } from "./Joystick";
import { Shop } from "./Shop";
import { Title } from "./Title";

const touch = matchMedia("(pointer: coarse)").matches;

function Loading() {
  const { active, progress } = useProgress();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (active || progress < 100) return;
    const t = setTimeout(() => setDone(true), 400);
    return () => clearTimeout(t);
  }, [active, progress]);
  if (done) return null;
  return (
    <div className="loading" role="status">
      <h1>Scholes</h1>
      <progress value={progress} max={100} aria-label="Loading" />
      <p>Waking the geese</p>
    </div>
  );
}

function Dialogue() {
  const talk = useGame((s) => s.talk);
  if (!talk) return null;
  const last = talk.line === talk.lines.length - 1;
  return (
    <section className="panel" aria-live="polite">
      <h2>{STATIONS[talk.station].name}</h2>
      <p>{talk.lines[talk.line]}</p>
      {last && talk.choices.length
        ? talk.choices.map((c) => <button key={c.label} className="choice" onClick={() => choose(c)}>{c.label}</button>)
        : <div className="row end"><button onClick={next}>{last ? "Done" : "Next"}</button></div>}
    </section>
  );
}

function Status() {
  const gold = useGame((s) => s.progress.gold);
  const spot = useGame((s) => s.progress.spot);
  const trading = useGame((s) => s.day !== null);
  return (
    <div className="status">
      {trading && <span>Spot <b>{spot}</b></span>}
      <span><i className="coin" /><b aria-label={`${gold} gold`}>{gold}</b></span>
    </div>
  );
}

function Goal() {
  const step = useGame((s) => s.progress.step);
  const goal = STEPS[step];
  if (!goal) return null;
  const how = step === 0
    ? (touch ? "Left thumb walks, drag anywhere else to look" : "WASD to walk, drag to look")
    : step === 2 ? (touch ? "Push past the ring to run" : "Hold Shift to run") : null;
  return <p className="goal"><b>{goal.text}</b>{how && <small>{how}</small>}</p>;
}

function Conflict() {
  const conflict = useGame((s) => s.conflict);
  const mode = useGame((s) => s.mode);
  if (!conflict || mode === "film") return null;
  const about = (p: Progress) => `day ${p.days + 1}, ${p.gold} gold`;
  return (
    <section className="panel" role="alertdialog" aria-label="Two saved games">
      <h2>Two saved games</h2>
      <p>You've also played on another device. Which one do you want to keep?</p>
      <button className="choice" onClick={() => void settle("here")}>This device: {about(conflict.here)}</button>
      <button className="choice" onClick={() => void settle("there")}>The other one: {about(conflict.there)}</button>
    </section>
  );
}

export function Hud() {
  const near = useGame((s) => s.near);
  const playing = useGame((s) => s.mode === "play");
  const thrown = useGame((s) => s.thrown);
  const fading = useGame((s) => s.fading);
  const free = !useGame(isBusy);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !(e.code === "KeyE" || e.code === "Enter")) return;
      if (e.target instanceof HTMLButtonElement && e.code === "Enter") return; // the button handles it
      const { talk, near } = useGame.getState();
      if (talk) next();
      else if (near) open(near);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      {playing && <Status />}
      {free && <Goal />}
      {touch && free && <Joystick />}
      {free && near && (
        <button className="act" onClick={() => open(near)}>{STATIONS[near].action}{!touch && <kbd>E</kbd>}</button>
      )}
      {thrown && playing && <p className="shout">Guards!</p>}
      <Dialogue />
      <Shop />
      <DayPanel />
      <Title />
      <Conflict />
      <div className={fading ? "fade on" : "fade"} />
      <Loading />
    </>
  );
}
