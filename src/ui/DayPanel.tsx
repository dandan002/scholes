import { useCallback, useState } from "react";
import { BONUS, WAGES, fmt, legs, night, quote, verdict, type Customer, type Opinion, type Who } from "../game/market";
import { CUSTOMERS } from "../game/script";
import { answer, collect, morning, nextCustomer, offer, useGame, type DayState } from "../game/store";
import { BoardLesson, WhatIf, useKnows } from "./Board";
import { Bars, Gap, Legs, Overnight, PriceLine } from "./figures";

const COACHED_DAYS = 2;     // coloured price lines, and a warning before a mistake

function Ask({ customer, spot }: { customer: Customer; spot: number }) {
  const [buyAt, setBuyAt] = useState(spot), [sellAt, setSellAt] = useState(spot);
  const [warning, setWarning] = useState<string | null>(null);
  const coached = useGame((s) => s.progress.days < COACHED_DAYS);
  const book = useGame((s) => s.day!.book);
  const { kind, side, amount, offer: his } = customer;
  if (kind === "judge") {
    return (
      <>
        <p className="says">“{customer.line}”</p>
        <Gap spot={spot} price={his!} name="his price" />
        {customer.tip && <p className="tip"><b>Aldwin:</b> {customer.tip}</p>}
        <div className="row three">
          {([["cheap", "Too cheap"], ["fair", "Fair"], ["dear", "Too expensive"]] as [Opinion, string][]).map(([id, text]) =>
            <button key={id} onClick={() => answer(id)}>{text}</button>)}
        </div>
      </>
    );
  }
  const both = kind === "two";
  const change = (set: (v: number) => void) => (v: number) => { set(v); setWarning(null); };
  const name = () => {
    const { grade } = quote(customer, buyAt, sellAt, spot, book);
    const caution = !coached || warning ? null
      : both && buyAt > sellAt ? "Your buying price is higher than your selling price. He could sell to you and buy straight back, and you'd pay for it."
      : grade === "giveaway" || grade === "terrible" ? `Spot is ${spot}. At that price you'd be giving money away${grade === "terrible" ? ", and the guards would hear of it" : ""}.`
      : grade === "greedy" ? "That's a long way from spot. They'll probably walk out."
      : grade === "thin" ? "That's exactly spot, so you'd earn nothing."
      : null;
    if (caution) setWarning(caution);
    else offer(buyAt, sellAt);
  };
  const each = side === "buys" ? sellAt - spot : spot - buyAt;
  return (
    <>
      <p className="says">“{customer.line}”</p>
      {customer.tip && !warning && <p className="tip"><b>Aldwin:</b> {customer.tip}</p>}
      {(both || side === "sells") && <PriceLine side="sells" value={buyAt} spot={spot} zones={coached} label={both ? "I buy at" : "I'll buy at"} onChange={change(setBuyAt)} />}
      {(both || side === "buys") && <PriceLine side="buys" value={sellAt} spot={spot} zones={coached} label={both ? "I sell at" : "I'll sell at"} onChange={change(setSellAt)} />}
      {warning ? (
        <>
          <p className="tip"><b>Aldwin:</b> Wait! {warning}</p>
          <div className="row"><button onClick={() => setWarning(null)}>Let me change it</button><button className="quiet" onClick={() => offer(buyAt, sellAt)}>Do it anyway</button></div>
        </>
      ) : (
        <button className="wide" onClick={name}>
          {both ? `Buy at ${buyAt}, sell at ${sellAt}` : side === "buys" ? `Sell CRWDNR at ${sellAt}` : `Buy CRWDNR at ${buyAt}`}
          {coached && !both && each > 0 && each <= 3 && <small>{fmt(each * amount)} DNR, or {Math.round((each * amount) / spot)} CRW of profit</small>}
        </button>
      )}
    </>
  );
}

const SHORT: Record<Who, string> = { courier: "Pip", farmer: "Bram", merchant: "Samira", baker: "Gus", traveller: "Traveller" };

function Outcome({ day, spot }: { day: DayState; spot: number }) {
  const customer = day.customers[day.index]!, result = day.result!;
  const knowsBoard = useKnows("board");
  const [reading, setReading] = useState(false);
  const coached = useGame((s) => s.progress.days < COACHED_DAYS);
  const [sawLegs, setSawLegs] = useState(!coached);
  const { price, side, traded, dnr = 0, crw = 0 } = result;
  const judged = customer.kind === "judge";
  if (reading && !knowsBoard) return <><h2>What you owe and own</h2><BoardLesson book={day.book} spot={spot} /></>;
  const pay = <b className="wage">{WAGES[result.grade] ? <><i className="coin" />+{WAGES[result.grade]} CRW pay</> : "No pay"}</b>;
  const leg = traded && side && price !== undefined ? legs(side, customer.amount, price) : null;
  if (leg && !sawLegs) {
    const sold = side === "buys", name = SHORT[customer.who];
    return (
      <>
        <header><h2>{result.title}</h2>{pay}</header>
        <Legs side={side!} amount={customer.amount} price={price!} name={name} />
        <div className="tip">
          <p><b>Aldwin:</b> You {leg.did} CRWDNR at {price}. Every trade has two legs.</p>
          <p><b>The Crown leg:</b> {fmt(customer.amount)} CRW {sold ? `goes out to ${name}` : `comes in from ${name}`}.</p>
          <p><b>The Dinar leg:</b> {fmt(customer.amount)} × {price} = {fmt(customer.amount * price!)} DNR {sold ? "comes in" : "goes out"}.</p>
        </div>
        <button className="wide" onClick={() => setSawLegs(true)}>What did we make?</button>
      </>
    );
  }
  const gap = price === undefined ? 0 : Math.abs(price - spot);
  const lesson = !judged && !knowsBoard && day.book.crowns !== 0;
  return (
    <>
      <header><h2>{result.title}</h2>{pay}</header>
      {judged
        ? <Gap spot={spot} price={customer.offer!} name="his price" reveal={customer.offer === spot ? "No difference at all" : `${Math.abs(customer.offer! - spot)} DNR ${customer.offer! > spot ? "above" : "below"} spot`} />
        : price !== undefined && <Gap spot={spot} price={price} name={side === "buys" ? "you sold at" : "you bought at"}
            reveal={!traded ? "Too far away" : gap === 0 ? "No gap, so nothing earned" : `${gap} DNR × ${fmt(customer.amount)} = ${fmt(dnr)} DNR`}
            sum={traded && gap ? `÷ ${spot} = ${fmt(crw)} CRW ${dnr > 0 ? "profit" : "lost"}` : undefined} />}
      <p className="tip"><b>Aldwin:</b> {leg && !coached ? `You ${leg.did} CRWDNR at ${price}, so ${leg.out} went out and ${leg.in} came in.` : result.text}</p>
      {!judged && knowsBoard && <WhatIf book={day.book} spot={spot} />}
      <button className="wide" onClick={() => (lesson ? setReading(true) : nextCustomer())}>
        {lesson ? "What does that do to my board?" : day.index + 1 < day.customers.length ? "Next customer" : "Close the desk"}
      </button>
    </>
  );
}

function Night({ day, spot }: { day: DayState; spot: number }) {
  const [settled, setSettled] = useState(false);
  const done = useCallback(() => setSettled(true), []);
  const { fromPrices, fromMove, total, line } = night(day.book, spot, day.move);
  return (
    <>
      <h2>{settled ? "Good morning" : "Night falls"}</h2>
      <Overnight spot={spot} move={day.move} onDone={done} />
      {settled && (
        <>
          <p>{line}</p>
          <table className="board sums">
            <caption>The House's P&L, in CRW</caption>
            <tbody><Bars rows={[
              { name: "Your prices", value: fromPrices },
              { name: "Spot moving", value: fromMove },
              { name: "Altogether", value: total },
            ]} /></tbody>
          </table>
          <button className="wide" onClick={morning}>See what the Minister thinks</button>
        </>
      )}
    </>
  );
}

function Verdict({ day }: { day: DayState }) {
  const outcome = verdict(day.grades), bonus = BONUS[outcome];
  return (
    <>
      <h2>Lord Tallis, Finance Minister</h2>
      <p>{outcome === "praise"
        ? "I have checked every price you named. They are... good. I did not expect to say that today."
        : "Hmph. I've seen worse. Stay closer to spot, and on the right side of it."}</p>
      <p className="tip">He judges the prices you named, not what the market did overnight. That part is luck.</p>
      <dl className="pay">
        <div><dt>Your pay</dt><dd>{day.earned} CRW</dd></div>
        <div><dt>{outcome === "praise" ? "The Minister's bonus" : "For turning up"}</dt><dd>{bonus} CRW</dd></div>
      </dl>
      <button className="wide" onClick={collect}>Collect {day.earned + bonus} Crowns</button>
    </>
  );
}

export function DayPanel() {
  const day = useGame((s) => s.day);
  const lesson = useGame((s) => s.lesson);
  const spot = useGame((s) => s.progress.spot);
  if (!day || lesson || day.phase === "arrive") return null;
  const customer = day.customers[day.index]!;
  return (
    <section className="panel side" aria-live="polite">
      {day.phase === "night" ? <Night day={day} spot={spot} />
        : day.phase === "verdict" ? <Verdict day={day} />
        : day.result ? <Outcome key={day.index} day={day} spot={spot} />
        : (
          <>
            <header><h2>{CUSTOMERS[customer.who].name}</h2><span>{day.index + 1} of {day.customers.length}</span></header>
            <Ask key={day.index} customer={customer} spot={spot} />
          </>
        )}
    </section>
  );
}
