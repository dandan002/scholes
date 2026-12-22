import { useButtonStore, useJoystickStore } from "bvhecctrl";
import { useEffect, useRef, useState, type PointerEvent } from "react";

const DEAD = 8;                 // px of thumb wobble to ignore
const WALK = 42;                // inside this ring you walk
const RUN = 74;                 // the knob stops here; between the rings you run
const HYSTERESIS = 5;           // so resting on the ring doesn't flicker

/** Two rings: stay inside the first to walk, push past it to run. */
export function Joystick() {
  const finger = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [running, setRunning] = useState(false);

  const release = () => {
    finger.current = null;
    setKnob({ x: 0, y: 0 });
    setRunning(false);
    useJoystickStore.getState().resetJoystick();
    useButtonStore.getState().setButtonActive("run", false);
  };
  useEffect(() => release, []);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (finger.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2), dy = e.clientY - (box.top + box.height / 2);
    const distance = Math.hypot(dx, dy);
    const reach = Math.min(1, RUN / (distance || 1));
    const run = distance > (running ? WALK - HYSTERESIS : WALK + HYSTERESIS);
    setKnob({ x: dx * reach, y: dy * reach });
    setRunning(run);
    useButtonStore.getState().setButtonActive("run", run);
    if (distance < DEAD) useJoystickStore.getState().resetJoystick();
    else useJoystickStore.getState().setJoystick(dx / distance, -dy / distance);
  };

  return (
    <div
      className={running ? "stick running" : "stick"}
      onPointerDown={(e) => {
        if (finger.current !== null) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);  // keep going if the thumb slides off
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={(e) => finger.current === e.pointerId && release()}
      onPointerCancel={(e) => finger.current === e.pointerId && release()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="ring run" style={{ width: RUN * 2, height: RUN * 2 }} />
      <span className="ring walk" style={{ width: WALK * 2, height: WALK * 2 }} />
      <span className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
