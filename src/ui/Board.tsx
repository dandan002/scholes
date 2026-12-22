import { useState } from "react";
import { ladder, type Book } from "../game/market";
import { learned, useGame } from "../game/store";
import { Bars } from "./figures";

/** What each part of the board means, one at a time, the first time you see it. `rows` says what to light up. */
function explain({ crowns }: Book, made: number): { text: string; rows: (i: number) => boolean }[] {
  const n = Math.abs(crowns), owe = crowns < 0;
  return [
    { rows: () => true, text: owe
      ? `You sold ${n} Crowns you didn't have, so the vault lent them to you. You'll need to buy ${n} back one day.`
      : `You bought ${n} Crowns, and they're sitting in the vault. You'll sell them one day.` },
    { rows: (i) => i === 3, text: `This row is right now. At today's price you're ${made >= 0 ? "up" : "down"} ${Math.abs(made)} Dinar.` },
    { rows: (i) => i < 3, text: owe
      ? "If Crowns get more expensive, buying them back costs you more. So you make less, or even lose."
      : "If Crowns get more expensive, yours are worth more. So you make more." },
    { rows: (i) => i > 3, text: owe
      ? "If Crowns get cheaper, buying them back costs you less. So you make more."
      : "If Crowns get cheaper, yours are worth less. So you make less, or even lose." },
  ];
}

/** The spot ladder as a picture: what you'd make at each price of a Crown. */
export function WhatIf({ book, spot, now = spot }: { book: Book; spot: number; now?: number }) {
  const { crowns } = book;
  return <Table book={book} spot={spot} now={now} focus={undefined} caption={
    crowns === 0 ? "You don't hold or owe any Crowns." : `You ${crowns > 0 ? "hold" : "owe"} ${Math.abs(crowns)} Crowns.`} />;
}

function Table({ book, spot, now, focus, caption }: { book: Book; spot: number; now: number; focus?: (i: number) => boolean; caption: string }) {
  return (
    <table className="board">
      <caption>{caption}</caption>
      <thead><tr><th scope="col">If a Crown costs</th><td /><th scope="col">you make</th></tr></thead>
      <tbody><Bars rows={ladder(book, spot).map((r) => ({ name: String(r.spot), value: r.profit, now: r.spot === now }))} focus={focus} /></tbody>
    </table>
  );
}

/** The same board, explained step by step. */
export function BoardLesson({ book, spot }: { book: Book; spot: number }) {
  const [i, setI] = useState(0);
  const steps = explain(book, book.dinar + book.crowns * spot), step = steps[i]!;
  return (
    <>
      <p className="tip"><b>Aldwin:</b> {step.text}</p>
      <Table book={book} spot={spot} now={spot} focus={step.rows} caption="Your board" />
      <div className="row end">
        <Dots at={i} of={steps.length} />
        <button onClick={() => (i < steps.length - 1 ? setI(i + 1) : learned("board"))}>{i < steps.length - 1 ? "Next" : "Got it"}</button>
      </div>
    </>
  );
}

export const Dots = ({ at, of }: { at: number; of: number }) => (
  <span className="dots" role="img" aria-label={`Step ${at + 1} of ${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i <= at ? "on" : ""} />)}</span>
);
export const useKnows = (what: string) => useGame((s) => s.progress.seen.includes(what));
