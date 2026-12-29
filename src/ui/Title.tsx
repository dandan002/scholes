import { useState } from "react";
import { FILM } from "../game/script";
import { Pair, TwoCoins } from "./figures";
import { newGame, play, showShot, useGame, watchFilm } from "../game/store";

export function Title() {
  const mode = useGame((s) => s.mode);
  const booted = useGame((s) => s.booted);
  const returning = useGame((s) => s.returning);
  const film = useGame((s) => s.film);
  const { days, gold } = useGame((s) => s.progress);
  const [sure, setSure] = useState(false);
  if (mode === "play") return null;
  if (mode === "title") {
    return (
      <div className="title">
        <h1>Scholes</h1>
        <p>Name your price. Mind the guards.</p>
        {booted && (returning ? (
          <nav>
            <button onClick={play}>Continue<small>Day {days + 1}, {gold} Crowns</small></button>
            <button className="quiet" onClick={watchFilm}>Watch the opening</button>
            <button className="quiet" onClick={() => (sure ? newGame() : setSure(true))}>{sure ? "Lose everything and start over?" : "Start over"}</button>
          </nav>
        ) : <nav><button onClick={newGame}>Begin</button></nav>)}
      </div>
    );
  }
  const shot = FILM[film]!;
  return (
    <div className="film">
      <div key={film} className="cut" />
      {shot.title && <h1>Scholes</h1>}
      {shot.figure && <div key={shot.figure} className="card">{shot.figure === "coins" ? <TwoCoins /> : <Pair spot={100} />}</div>}
      <p key={shot.text} aria-live="polite">{shot.text}</p>
      <nav>
        <button className="quiet" onClick={skip}>Skip</button>
        <button className="quiet" onClick={() => showShot(film + 1)}>Next</button>
      </nav>
    </div>
  );
}

/** Skipping still starts you at the town gate, wherever the film had got to. */
const skip = () => { showShot(FILM.length - 1); play(); };
