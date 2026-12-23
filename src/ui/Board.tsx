import { useState } from "react";
import { fmt, ladder, profitAt, type Book } from "../game/market";
import { learned, useGame } from "../game/store";
import { Bars } from "./figures";

/** What each part of the board means, one at a time, the first time you see it. `rows` says what to light up. */
function explain({ crowns }: Book, made: number): { text: string; rows: (i: number) => boolean }[] {
  const n = fmt(crowns), owe = crowns < 0;
  return [
    { rows: () => true, text: owe
      ? `You sold ${n} CRWDNR, but you had no Crowns, so the vault lent them to you. You'll need to buy them back one day. Traders call that being short.`
      : `You bought ${n} CRWDNR, and those Crowns are sitting in the vault. You'll sell them one day. Traders call that being long.` },
    { rows: (i) => i === 3, text: `This row is right now. Swap everything back into Crowns at spot, and you're ${made >= 0 ? "up" : "down"} ${fmt(made)} CRW.` },
    { rows: (i) => i < 3, text: owe
      ? "If CRWDNR goes up, buying those Crowns back costs you more. So you make less, or even lose."
      : "If CRWDNR goes up, the Crowns you hold are worth more. So you make more." },
    { rows: (i) => i > 3, text: owe
      ? "If CRWDNR goes down, buying those Crowns back costs you less. So you make more."
      : "If CRWDNR goes down, the Crowns you hold are worth less. So you make less, or even lose." },
  ];
}

/** The spot ladder as a picture: what you'd make at each price of a Crown. */
export function WhatIf({ book, spot, now = spot }: { book: Book; spot: number; now?: number }) {
  const { crowns } = book;
  return <Table book={book} spot={spot} now={now} focus={undefined} caption={
    crowns === 0 ? "You're flat: no Crowns held or owed." : crowns > 0 ? `Long ${fmt(crowns)} CRWDNR (you hold Crowns)` : `Short ${fmt(crowns)} CRWDNR (you owe Crowns)`} />;
}

function Table({ book, spot, now, focus, caption }: { book: Book; spot: number; now: number; focus?: (i: number) => boolean; caption: string }) {
  return (
    <table className="board">
      <caption>{caption}</caption>
      <thead><tr><th scope="col">If CRWDNR is</th><td /><th scope="col">P&L in CRW</th></tr></thead>
      <tbody><Bars rows={ladder(book, spot).map((r) => ({ name: String(r.spot), value: r.profit, now: r.spot === now }))} focus={focus} /></tbody>
    </table>
  );
}

/** The same board, explained step by step. */
export function BoardLesson({ book, spot }: { book: Book; spot: number }) {
  const [i, setI] = useState(0);
  const steps = explain(book, profitAt(book, spot)), step = steps[i]!;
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
