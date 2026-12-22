import { useState, type ReactNode } from "react";
import { useGame } from "../game/store";
import { WhatIf } from "./Board";
import { BothSides, Gap, Middleman, Overnight, Swap } from "./figures";

const touch = matchMedia("(pointer: coarse)").matches;
const nothing = () => {};

/** Everything Aldwin has taught, to look up at any time. */
export function Notebook() {
  const open = useGame((s) => s.notebook);
  const spot = useGame((s) => s.progress.spot);
  const [page, setPage] = useState<string | null>(null);
  if (!open) return null;
  const pages: [string, ReactNode][] = [
    ["How to move", touch
      ? <p>Slide your left thumb on the ring to walk, and push past the inner ring to run. Drag anywhere else to look around. Follow the gold arrow to your next task.</p>
      : <p>Walk with WASD or the arrow keys, and hold Shift to run. Drag with the mouse to look around. Press E to talk or use things. Follow the gold arrow to your next task.</p>],
    ["What is spot?", <><Swap spot={spot} /><p>Spot is what one Crown costs in Dinar today. It changes a little every night.</p></>],
    ["How do we earn?", <><Middleman spot={spot} step={2} /><p>Buy for a little less than spot. Sell for a little more. Keep the difference.</p></>],
    ["Which price do I name?", <><Gap spot={spot} price={spot + 2} name="you sell at" /><Gap spot={spot} price={spot - 2} name="you buy at" /><p>If they're <b>buying</b> Crowns, go 1 to 3 above spot. If they're <b>selling</b>, go 1 to 3 below. Any further and they'll leave.</p></>],
    ["When they won't say", <><BothSides spot={spot} /><p>Name one price on each side of spot. You earn whichever they choose.</p></>],
    ["Reading your board", <><WhatIf book={{ crowns: -10, dinar: 10 * (spot + 2) }} spot={spot} /><p>Each row asks "what if a Crown cost this?" The bar shows what you'd make. If you <b>owe</b> Crowns, you want them to get cheaper. If you <b>hold</b> them, you want them to get dearer.</p></>],
    ["What happens at night?", <><Overnight spot={spot} move={4} onDone={nothing} /><p>The price moves while you sleep, so any Crowns you hold or owe change in value. The Minister never blames you for that. He only judges the prices you named.</p></>],
    ["What are gold coins for?", <p>Gold is your own pay, to spend in town. Crowns and Dinar belong to the House. They're what you trade.</p>],
  ];
  return (
    <section className="panel notebook" role="dialog" aria-label="Aldwin's notebook">
      <header><h2>Aldwin's notebook</h2><button className="quiet" onClick={() => useGame.setState({ notebook: false })}>Close</button></header>
      {pages.map(([title, body]) => (
        <div key={title}>
          <button className="entry" aria-expanded={page === title} onClick={() => setPage(page === title ? null : title)}>{title}</button>
          {page === title && <div className="entry-body">{body}</div>}
        </div>
      ))}
    </section>
  );
}
