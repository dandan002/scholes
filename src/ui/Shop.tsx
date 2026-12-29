import { WARES } from "../game/progress";
import { STATIONS } from "../game/script";
import { buy, leaveShop, tryOn, useGame, wear } from "../game/store";

const GREETING = {
  hatter: "Heads are my business. Tap a hat to try it on.",
  dyer: "Bored of green? Tap a colour to see it on you.",
  baker: "Cherry's fresh. The other one is a mystery to me too.",
  bram: "Lovely birds. Bite like anything.",
};

export function Shop() {
  const shop = useGame((s) => s.shop);
  const trying = useGame((s) => s.trying);
  const p = useGame((s) => s.progress);
  if (!shop) return null;
  return (
    <section className="panel side shop">
      <header>
        <h2>{STATIONS[shop].name}</h2>
        <button className="quiet" onClick={leaveShop}>Leave</button>
      </header>
      <p>{GREETING[shop]}</p>
      <ul>
        {WARES[shop].map((w) => {
          const owned = p.owned.includes(w.id), worn = p.hat === w.id || p.dye === w.id;
          const wearable = w.kind === "hat" || w.kind === "dye";
          return (
            <li key={w.id} className={trying?.id === w.id ? "trying" : undefined}>
              <button className="ware" disabled={!wearable || owned} onClick={() => tryOn(trying?.id === w.id ? null : w)}>
                {w.dye && <i style={{ background: w.dye[0] }} />}
                <span><b>{w.name}</b><small>{w.about}</small></span>
              </button>
              {!owned ? <button disabled={p.gold < w.price} aria-label={`Buy ${w.name} for ${w.price} Crowns`} onClick={() => buy(w)}><span className="coin" />{w.price}</button>
                : wearable ? <button className="quiet" onClick={() => { tryOn(null); wear(w, !worn); }}>{worn ? "Take off" : "Wear"}</button>
                : <em>Yours</em>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
