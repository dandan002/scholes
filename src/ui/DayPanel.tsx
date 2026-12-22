import { useEffect, useState } from "react";
import { signed } from "../game/Board";
import { BONUS, WAGES, ladder, night, verdict, type Customer, type Opinion } from "../game/market";
import { CUSTOMERS } from "../game/script";
import { answer, collect, morning, nextCustomer, offer, useGame, type DayState } from "../game/store";

const RANGE = 15;

function Price({ label, value, spot, onChange }: { label: string; value: number; spot: number; onChange: (v: number) => void }) {
  const min = spot - RANGE, max = spot + RANGE;
  return (
    <div className="price">
      <span className="label">{label}</span>
      <div className="dial">
        <button aria-label={`${label}: lower`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <output>{value}</output>
        <button aria-label={`${label}: higher`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </div>
      <input type="range" aria-label={label} min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function Ask({ customer, spot }: { customer: Customer; spot: number }) {
  const [buyAt, setBuyAt] = useState(spot), [sellAt, setSellAt] = useState(spot);
  const both = customer.kind === "two";
  return (
    <>
      <p className="says">“{customer.line}”</p>
      {customer.tip && <p className="tip"><b>Aldwin whispers:</b> {customer.tip}</p>}
      {customer.kind === "judge" ? (
        <div className="row">
          {([["cheap", "Too cheap"], ["fair", "Fair"], ["dear", "Too dear"]] as [Opinion, string][]).map(([id, text]) =>
            <button key={id} onClick={() => answer(id)}>{text}</button>)}
        </div>
      ) : (
        <>
          <div className={both ? "prices two" : "prices"}>
            {(both || customer.side === "sells") && <Price label={both ? "I buy at" : "I'll pay, for each Crown"} value={buyAt} spot={spot} onChange={setBuyAt} />}
            {(both || customer.side === "buys") && <Price label={both ? "I sell at" : "I'll charge, for each Crown"} value={sellAt} spot={spot} onChange={setSellAt} />}
          </div>
          <button className="wide" onClick={() => offer(buyAt, sellAt)}>{both ? "Name both prices" : "Name your price"}</button>
        </>
      )}
    </>
  );
}

function Ladder({ day, spot }: { day: DayState; spot: number }) {
  const now = day.phase === "night" ? spot + day.move : spot;
  const { crowns } = day.book;
  return (
    <table className="ladder">
      <caption>
        {crowns === 0 ? "You're flat: no Crowns held or owed." : `You ${crowns > 0 ? "hold" : "owe"} ${Math.abs(crowns)} Crowns.`}
      </caption>
      <thead><tr><th scope="col">If a Crown costs</th><th scope="col">you make</th></tr></thead>
      <tbody>
        {ladder(day.book, spot).map((r) => (
          <tr key={r.spot} className={r.spot === now ? "now" : undefined}>
            <td>{r.spot}</td>
            <td className={r.profit > 0 ? "up" : r.profit < 0 ? "down" : undefined}>{signed(r.profit)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Night({ day, spot }: { day: DayState; spot: number }) {
  const [shown, setShown] = useState(spot);
  const { fromPrices, fromMove, total, line } = night(day.book, spot, day.move);
  const settled = shown === spot + day.move;
  useEffect(() => {
    if (settled) return;
    const t = setTimeout(() => setShown((v) => v + Math.sign(day.move)), 450);
    return () => clearTimeout(t);
  }, [shown, settled, day.move]);
  return (
    <>
      <h2>Night falls</h2>
      <p>While you sleep, a Crown goes from {spot} to <b className="spin">{shown}</b> Dinar.</p>
      {settled && (
        <>
          <dl className="sums">
            <div><dt>From your prices</dt><dd>{signed(fromPrices)}</dd></div>
            <div><dt>From the move</dt><dd>{signed(fromMove)}</dd></div>
            <div className="total"><dt>The House made</dt><dd>{signed(total)} Dinar</dd></div>
          </dl>
          <p className="tip"><b>Aldwin:</b> {line}</p>
          <button className="wide" onClick={morning}>Face the Minister</button>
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
        ? "I have checked every price. They are... good. I did not expect to say that today."
        : "Hmph. I've seen worse. Closer to spot next time, and on the right side of it."}</p>
      <dl className="sums">
        <div><dt>Wages</dt><dd>{day.earned} gold</dd></div>
        <div><dt>{outcome === "praise" ? "The Minister's bonus" : "For turning up"}</dt><dd>{bonus} gold</dd></div>
      </dl>
      <button className="wide" onClick={collect}>Collect {day.earned + bonus} gold</button>
    </>
  );
}

export function DayPanel() {
  const day = useGame((s) => s.day);
  const spot = useGame((s) => s.progress.spot);
  if (!day || day.phase === "arrive") return null;
  const customer = day.customers[day.index]!;
  if (day.phase === "night") return <section className="panel side"><Night day={day} spot={spot} /></section>;
  if (day.phase === "verdict") return <section className="panel side"><Verdict day={day} /></section>;
  const { result } = day;
  return (
    <section className="panel side" aria-live="polite">
      <header>
        <h2>{result ? result.title : CUSTOMERS[customer.who].name}</h2>
        <span>{day.index + 1} of {day.customers.length}</span>
      </header>
      {result ? (
        <>
          <p>{result.text}</p>
          {customer.kind !== "judge" && <Ladder day={day} spot={spot} />}
          <div className="row end">
            <b className="wage">{WAGES[result.grade] ? `+${WAGES[result.grade]} gold` : "No wages for that one"}</b>
            <button onClick={nextCustomer}>{day.index + 1 < day.customers.length ? "Next customer" : "Close the desk"}</button>
          </div>
        </>
      ) : <Ask key={day.index} customer={customer} spot={spot} />}
    </section>
  );
}
