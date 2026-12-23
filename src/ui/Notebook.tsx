import { useState, type ReactNode } from "react";
import { useGame } from "../game/store";
import { WhatIf } from "./Board";
import { BackToCrowns, BothSides, Gap, Legs, Middleman, Overnight, Pair } from "./figures";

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
    ["What does CRWDNR mean?", <><Pair spot={spot} /><p>The first coin is the one being bought or sold. The second is what you pay with. Today's price is called spot, and it changes every night.</p><p>Real currencies work the same way. USD/JPY at 150 means 1 US dollar costs 150 Japanese yen.</p></>],
    ["What are the two legs?", <><Legs side="buys" amount={1000} price={spot + 2} name="Samira" /><p>Every trade swaps two coins. <b>Buy</b> CRWDNR and Crowns come in while Dinar goes out. <b>Sell</b> CRWDNR and it's the other way round.</p><p>The Dinar leg is always the Crowns times the price.</p></>],
    ["How do we earn?", <><Middleman spot={spot} step={2} /><p>Buy CRWDNR a little below spot. Sell it a little above. Keep the gap.</p></>],
    ["What is P&L?", <><BackToCrowns dnr={spot * 40} spot={spot} /><p>Profit and loss: how much the House is up or down. Customers pay in DNR, so we divide by spot to turn it back into Crowns. P&L is always in CRW.</p></>],
    ["Which price do I name?", <><Gap spot={spot} price={spot + 2} name="you sell at" /><Gap spot={spot} price={spot - 2} name="you buy at" /><p>If they're <b>buying</b> CRWDNR, go 1 to 3 above spot. If they're <b>selling</b>, go 1 to 3 below. Any further and they'll leave.</p></>],
    ["When they won't say", <><BothSides spot={spot} /><p>Name one price on each side of spot. You earn whichever they choose.</p></>],
    ["Reading your board", <><WhatIf book={{ crowns: -1000, dinar: 1000 * (spot + 2) }} spot={spot} /><p>Each row asks "what if CRWDNR was this?" The bar shows your P&L there. If you <b>owe</b> CRW, you want it to go down. If you <b>hold</b> CRW, you want it to go up.</p></>],
    ["What happens at night?", <><Overnight spot={spot} move={4} onDone={nothing} /><p>Spot moves while you sleep, so any CRW you hold or owe changes in value. The Minister never blames you for that. He only judges the prices you named.</p></>],
    ["What's my own pay for?", <p>The number beside the coin is yours to keep, in Crowns. You're paid for each good price, on top of the House's P&L. Shops in town are there if you want them, but nothing in them changes how you trade.</p>],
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
