import { useState } from "react";
import { fmt, type Side } from "../game/market";
import { finishLesson, useGame } from "../game/store";
import { Dots } from "./Board";
import { BackToCrowns, BothSides, Legs, Middleman, Pair, PriceLine, TwoCoins, Week, zoneOf } from "./figures";

/** Aldwin's lessons: one idea a page, each with a picture, and something to do before moving on. */
export function Lesson() {
  const id = useGame((s) => s.lesson);
  if (!id) return null;
  return (
    <section className="panel side lesson" aria-live="polite">
      {id === "pairs" ? <Pairs /> : (
        <>
          <h2>Two prices at once</h2>
          <p>Some customers won't say if they're buying or selling. So name <b>two</b> prices: a lower one you'd buy at, and a higher one you'd sell at.</p>
          <BothSides spot={useGame.getState().progress.spot} />
          <p>Put one on each side of spot. Whichever they pick, you earn. Traders call the lower one your <b>bid</b> and the higher one your <b>offer</b>.</p>
          <button className="wide" onClick={() => finishLesson("two")}>I'm ready</button>
        </>
      )}
    </section>
  );
}

function Pairs() {
  const spot = useGame((s) => s.progress.spot);
  const [page, setPage] = useState(0);
  const [sum, setSum] = useState<number | null>(null);
  const [day, setDay] = useState<{ i: number; price: number } | null>(null);
  const [side, setSide] = useState<Side | null>(null);
  const [leg, setLeg] = useState<0 | 1 | 2>(0);
  const [tried, setTried] = useState<Side | null>(null);
  const [both, setBoth] = useState(false);
  const [deal, setDeal] = useState<0 | 1 | 2>(0);
  const [price, setPrice] = useState(spot);
  const [score, setScore] = useState<number | null>(null);
  const zone = zoneOf("buys", price, spot);

  const pages = [
    {
      title: "Two kinds of money", ready: true,
      body: <>
        <p>Welcome! I'm Aldwin. Here in Aurelia our money is the <b>Crown</b>, or <b>CRW</b>. In desert Veshara it's the <b>Dinar</b>, or <b>DNR</b>.</p>
        <TwoCoins />
        <p>People need to swap one for the other, and that's our job. Crowns are home: we're paid in them, and we keep score in them.</p>
      </>,
    },
    {
      title: "CRWDNR", ready: sum === spot * 2,
      body: <>
        <p>Prices are written as a <b>pair</b>, like this:</p>
        <Pair spot={spot} />
        <p>Today's price is called <b>spot</b>. Quick check: with CRWDNR at {spot}, what do <b>2 CRW</b> cost?</p>
        <div className="row">
          {[spot + 2, spot * 2].map((n) => <button key={n} className={sum === n ? "picked" : "choice"} onClick={() => setSum(n)}>{n} DNR</button>)}
        </div>
        {sum !== null && <p className="tip">{sum === spot * 2 ? `That's it. ${spot} DNR for the first and ${spot} for the second.` : `Not quite. Each CRW costs ${spot} DNR, so count ${spot} twice.`}</p>}
      </>,
    },
    {
      title: "Spot keeps moving", ready: day?.i === 3,
      body: <>
        <p>When CRWDNR goes <b>up</b>, a Crown costs more Dinar. When it goes <b>down</b>, a Crown is cheaper. Here's this week.</p>
        <Week spot={spot} picked={day?.i ?? null} onPick={(i, p) => setDay({ i, price: p })} />
        <p className="tip">{day === null ? <><b>Tap the day</b> when a Crown was cheapest.</>
          : day.i === 3 ? `Yes, CRWDNR was ${day.price} on Thursday. As for tomorrow, nobody knows. Not even me.`
          : `It was ${day.price} that day. Look for the lowest point on the line.`}</p>
      </>,
    },
    {
      title: "Buy and sell CRWDNR", ready: both,
      body: <>
        <p>To <b>buy CRWDNR</b> is to get Crowns and pay Dinar. To <b>sell CRWDNR</b> is the reverse. Two coins move, so every trade has two <b>legs</b>.</p>
        <Legs side={side ?? "buys"} amount={1000} price={spot} name="Samira" show={leg} />
        <p className="tip">{!side || !leg ? "Try both, and I'll talk you through each leg."
          : leg === 1 ? <><b>The Crown leg.</b> {side === "sells" ? "You bought, so 1,000 CRW comes in to you." : "You sold, so 1,000 CRW goes out to Samira."}</>
          : <><b>The Dinar leg.</b> {side === "sells" ? "You pay for them" : "She pays you"}: 1,000 × {spot} = {fmt(1000 * spot)} DNR {side === "sells" ? "goes out" : "comes in"}.{!both && ` Now try ${side === "sells" ? "selling" : "buying"}.`}</>}</p>
        {leg === 1 ? <button className="wide choice" onClick={() => { setLeg(2); if (tried && tried !== side) setBoth(true); setTried(side); }}>And the other leg?</button> : (
          <div className="row">
            {(["sells", "buys"] as Side[]).map((s) => <button key={s} className={side === s ? "picked" : "choice"} onClick={() => { setSide(s); setLeg(1); }}>{s === "sells" ? "Buy" : "Sell"} CRWDNR</button>)}
          </div>
        )}
      </>,
    },
    {
      title: "How we earn", ready: deal === 2,
      body: <>
        <p>We stand in the middle. Buy CRWDNR <b>a little below</b> spot, sell it <b>a little above</b>, and keep the gap.</p>
        <Middleman spot={spot} step={deal} />
        {deal < 2 ? <button className="wide choice" onClick={() => setDeal((deal + 1) as 1 | 2)}>{deal === 0 ? `Buy 1,000 CRWDNR from Gus at ${spot - 2}` : `Sell it to Samira at ${spot + 2}`}</button>
          : null}
        {deal === 1 && <p className="tip">Gus sold, so we bought. <b>1,000 CRW</b> came in, and <b>{fmt(1000 * (spot - 2))} DNR</b> went out.</p>}
        {deal === 2 && <p className="tip">Samira bought, so we sold. <b>1,000 CRW</b> went out, and <b>{fmt(1000 * (spot + 2))} DNR</b> came in. The Crowns cancel, and we kept 4,000 DNR.</p>}
      </>,
    },
    {
      title: "Keeping score in Crowns", ready: score === 1,
      body: <>
        <p>We kept 4,000 DNR, but how much is that in our own money? Divide by spot to swap it back into Crowns.</p>
        <BackToCrowns dnr={4000} spot={spot} />
        <p>That's our <b>P&L</b>, short for profit and loss. It's always in CRW. Your go: what's <b>{fmt(spot * 20)} DNR</b> in Crowns?</p>
        <div className="row">
          {["200 CRW", "20 CRW"].map((t, i) => <button key={t} className={score === i ? "picked" : "choice"} onClick={() => setScore(i)}>{t}</button>)}
        </div>
        {score !== null && <p className="tip">{score === 1 ? `Right. ${fmt(spot * 20)} ÷ ${spot} = 20.` : `Not quite. Divide by spot: ${fmt(spot * 20)} ÷ ${spot}.`}</p>}
      </>,
    },
    {
      title: "Your turn", ready: zone === "earn",
      body: <>
        <p>Samira wants to buy 1,000 CRWDNR. <b>Slide your price</b> until you earn something and she still says yes.</p>
        <PriceLine side="buys" value={price} spot={spot} zones label="I'll sell at" onChange={setPrice} />
        <p className="tip">{{
          even: "That's exactly spot. You'd earn nothing. Try a little higher.",
          lose: `She'd love that! But spot is ${spot}, so you'd give away ${spot - price} DNR on every Crown.`,
          leave: "Too much. She'd shrug and walk away. Come down a little.",
          earn: `Perfect. ${price - spot} DNR × 1,000 = ${fmt((price - spot) * 1000)} DNR, which is ${Math.round(((price - spot) * 1000) / spot)} CRW.`,
        }[zone]}</p>
      </>,
    },
  ];
  const { title, body, ready } = pages[page]!;
  const last = page === pages.length - 1;
  return (
    <>
      <header><h2>{title}</h2><Dots at={page} of={pages.length} /></header>
      {body}
      <div className="row end">
        {page > 0 && <button className="quiet back" onClick={() => setPage(page - 1)}>Back</button>}
        <button disabled={!ready} onClick={() => (last ? finishLesson("pairs") : setPage(page + 1))}>{last ? "I'm ready" : "Next"}</button>
      </div>
    </>
  );
}
