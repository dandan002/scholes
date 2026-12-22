import { useState } from "react";
import { finishLesson, useGame } from "../game/store";
import { Dots } from "./Board";
import { BothSides, Middleman, PriceLine, Swap, TwoCoins, Week, zoneOf } from "./figures";

/** Aldwin's lessons: one idea a page, each with a picture, and something to do before moving on. */
export function Lesson() {
  const id = useGame((s) => s.lesson);
  if (!id) return null;
  return (
    <section className="panel side lesson" aria-live="polite">
      {id === "basics" ? <Basics /> : (
        <>
          <h2>Two prices at once</h2>
          <p>Some customers won't say if they're buying or selling. So name <b>two</b> prices: a lower one you'd buy at, and a higher one you'd sell at.</p>
          <BothSides spot={useGame.getState().progress.spot} />
          <p>Put one on each side of today's price. Whichever they pick, you earn.</p>
          <button className="wide" onClick={() => finishLesson("two")}>I'm ready</button>
        </>
      )}
    </section>
  );
}

function Basics() {
  const spot = useGame((s) => s.progress.spot);
  const [page, setPage] = useState(0);
  const [sum, setSum] = useState<number | null>(null);
  const [day, setDay] = useState<{ i: number; price: number } | null>(null);
  const [deal, setDeal] = useState<0 | 1 | 2>(0);
  const [price, setPrice] = useState(spot);
  const zone = zoneOf("buys", price, spot);

  const pages = [
    {
      title: "Two kinds of coin", ready: true,
      body: <>
        <p>Welcome, apprentice! I'm Aldwin. Here in Aurelia we pay with <b>Crowns</b>. In desert Veshara they pay with <b>Dinar</b>.</p>
        <TwoCoins />
        <p>Travellers and merchants need to swap one for the other. Doing that swap is our whole job.</p>
      </>,
    },
    {
      title: "A Crown has a price", ready: sum === 200,
      body: <>
        <p>Think of a Crown like a loaf of bread: it costs something. Today, one Crown costs <b>{spot} Dinar</b>.</p>
        <Swap spot={spot} />
        <p>Traders call today's price <b>spot</b>. Quick check: what would <b>2 Crowns</b> cost?</p>
        <div className="row">
          {[spot + 2, spot * 2].map((n) => <button key={n} className={sum === (n === spot * 2 ? 200 : n) ? "picked" : "choice"} onClick={() => setSum(n === spot * 2 ? 200 : n)}>{n} Dinar</button>)}
        </div>
        {sum !== null && <p className="tip">{sum === 200 ? `That's it. ${spot} for the first and ${spot} for the second.` : `Not quite. Each Crown costs ${spot}, so count ${spot} twice.`}</p>}
      </>,
    },
    {
      title: "The price keeps moving", ready: day?.i === 3,
      body: <>
        <p>Like fish at the market, a Crown costs a bit more some days and a bit less on others. Here's this week.</p>
        <Week spot={spot} picked={day?.i ?? null} onPick={(i, p) => setDay({ i, price: p })} />
        <p className="tip">{day === null ? <><b>Tap the day</b> when a Crown was cheapest.</>
          : day.i === 3 ? `Yes, ${day.price} Dinar on Thursday. As for tomorrow's price, nobody knows. Not even me.`
          : `It cost ${day.price} that day. Look for the lowest point on the line.`}</p>
      </>,
    },
    {
      title: "How we earn", ready: deal === 2,
      body: <>
        <p>We stand in the middle. We buy for <b>a little less</b> than today's price and sell for <b>a little more</b>.</p>
        <Middleman spot={spot} step={deal} />
        {deal < 2 ? <button className="wide choice" onClick={() => setDeal((deal + 1) as 1 | 2)}>{deal === 0 ? `Buy a Crown from Gus for ${spot - 2}` : `Sell it to Samira for ${spot + 2}`}</button>
          : <p className="tip">You kept 4 Dinar, and both of them got what they wanted. That's the whole trick.</p>}
      </>,
    },
    {
      title: "Your turn", ready: zone === "earn",
      body: <>
        <p>Samira wants to buy a Crown. <b>Slide your price</b> until you earn something and she still says yes.</p>
        <PriceLine side="buys" value={price} spot={spot} zones label="I'll sell at" onChange={setPrice} />
        <p className="tip">{{
          even: "That's exactly today's price. You'd earn nothing. Try a little higher.",
          lose: `She'd love that! But a Crown is worth ${spot}, so you'd be giving away ${spot - price} Dinar.`,
          leave: "Too much. She'd shrug and walk away. Come down a little.",
          earn: `Perfect. You'd earn ${price - spot} Dinar, and she's happy to pay it.`,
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
        <button disabled={!ready} onClick={() => (last ? finishLesson("basics") : setPage(page + 1))}>{last ? "I'm ready" : "Next"}</button>
      </div>
    </>
  );
}
