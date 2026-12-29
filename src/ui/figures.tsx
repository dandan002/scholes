// The teaching pictures. Drawn as SVG so they stay sharp, with real text so they can be read aloud.
import { useEffect, useId, useState, type ReactNode } from "react";
import { fmt, legs, signed, type Side } from "../game/market";

/** Earning is blue and losing is red (not green and red, which many people can't tell apart). Signs back them up. */
const EARN = "#1a64b0", LOSE = "#a8283a", INK = "#26222e", SOFT = "#6a4527", LEAVE = "#b9a77f";

/** A Crown is gold with a crown on it. A Dinar is copper with a sun. */
export function Coin({ kind, x, y, r = 22 }: { kind: "crown" | "dinar"; x: number; y: number; r?: number }) {
  const k = r / 22;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <circle r={22} fill={kind === "crown" ? "#b07c22" : "#7c3f22"} />
      <circle r={18} fill={kind === "crown" ? "#e9b941" : "#c9764a"} />
      {kind === "crown"
        ? <path d="M-10 8V-5l5 5 5-9 5 9 5-5V8z" fill="#7a5212" />
        : <g fill="#5d2a14"><circle r={5.5} />{Array.from({ length: 8 }, (_, i) => <rect key={i} x={-1.3} y={-12} width={2.6} height={4.6} transform={`rotate(${i * 45})`} />)}</g>}
    </g>
  );
}

function Fig({ w = 320, h, label, children }: { w?: number; h: number; label: string; children: ReactNode }) {
  return <svg className="fig" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>{children}</svg>;
}
const T = ({ x, y, size = 16, bold, fill = INK, anchor = "middle", children }: {
  x: number; y: number; size?: number; bold?: boolean; fill?: string; anchor?: "start" | "middle" | "end"; children: ReactNode;
}) => <text x={x} y={y} fontSize={size} fontWeight={bold ? 700 : 400} fill={fill} textAnchor={anchor}>{children}</text>;

export function TwoCoins() {
  return (
    <Fig h={112} label="Crown, CRW, is our home money here in Aurelia. Dinar, DNR, is used in Veshara, in the desert.">
      <Coin kind="crown" x={80} y={38} r={32} /><T x={80} y={90} bold>Crown (CRW)</T><T x={80} y={107} size={14} fill={SOFT}>our home money</T>
      <Coin kind="dinar" x={240} y={38} r={32} /><T x={240} y={90} bold>Dinar (DNR)</T><T x={240} y={107} size={14} fill={SOFT}>used in desert Veshara</T>
      <path d="M130 32h52m-8-7 9 7-9 7M190 48h-52m8-7-9 7 9 7" fill="none" stroke={SOFT} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Fig>
  );
}

/** How a currency pair is written, and what each part of it means. */
export function Pair({ spot }: { spot: number }) {
  return (
    <Fig h={132} label={`CRWDNR ${spot} means 1 Crown costs ${spot} Dinar`}>
      <T x={132} y={42} size={38} bold anchor="end">CRW</T><T x={133} y={42} size={38} bold fill={SOFT} anchor="start">DNR</T><T x={272} y={42} size={38} bold>{spot}</T>
      <g stroke={SOFT} strokeWidth={2} fill="none"><path d="M96 52l-10 13M170 52l12 13M272 52v14" /></g>
      <Coin kind="crown" x={84} y={82} r={14} /><Coin kind="dinar" x={184} y={82} r={14} />
      <T x={84} y={112} size={14}>one of these</T><T x={184} y={112} size={14}>costs, in these</T><T x={272} y={88} size={14}>this many</T>
      <T x={160} y={130} size={14} fill={SOFT}>{`1 Crown costs ${spot} Dinar`}</T>
    </Fig>
  );
}

/** Dinar profit, swapped back into home money. */
export function BackToCrowns({ dnr, spot }: { dnr: number; spot: number }) {
  return (
    <Fig h={92} label={`${fmt(dnr)} DNR divided by ${spot} is ${fmt(dnr / spot)} CRW`}>
      <Coin kind="dinar" x={62} y={32} r={26} /><Coin kind="crown" x={258} y={32} r={26} />
      <path d="M104 40h112m-10-8 10 8-10 8" fill="none" stroke={SOFT} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      <T x={160} y={26} bold>÷ {spot}</T>
      <T x={62} y={84} bold>{fmt(dnr)} DNR</T><T x={258} y={84} bold>{fmt(dnr / spot)} CRW</T>
    </Fig>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Today"];
/** A week of prices. Tapping a day shows what a Crown cost then. */
export function Week({ spot, picked, onPick }: { spot: number; picked: number | null; onPick: (day: number, price: number) => void }) {
  const prices = [2, 5, -3, -8, -2, 3, 0].map((d) => spot + d);
  const x = (i: number) => 28 + i * 44, y = (p: number) => 64 - (p - spot) * 5.2;
  return (
    <div className="week">
      <Fig h={142} label={`CRWDNR over a week: ${DAYS.map((d, i) => `${d} ${prices[i]}`).join(", ")}`}>
        <line x1={12} x2={308} y1={y(spot)} y2={y(spot)} stroke={LEAVE} strokeWidth={1} />
        <polyline points={prices.map((p, i) => `${x(i)},${y(p)}`).join(" ")} fill="none" stroke={SOFT} strokeWidth={3} strokeLinejoin="round" />
        {prices.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p)} r={picked === i ? 9 : 6} fill={picked === i ? LOSE : SOFT} stroke="#efddb0" strokeWidth={2} />
            {(picked === i || i === 6) && <T x={x(i)} y={y(p) - 14} bold>{p}</T>}
            <T x={x(i)} y={136} size={14} bold={i === 6} fill={i === 6 ? INK : SOFT}>{DAYS[i]}</T>
          </g>
        ))}
      </Fig>
      <div className="days">
        {DAYS.map((d, i) => <button key={d} aria-label={`${d}`} aria-pressed={picked === i} onClick={() => onPick(i, prices[i]!)} />)}
      </div>
    </div>
  );
}

const person = (x: number, name: string, colour: string) => (
  <g><circle cx={x} cy={28} r={15} fill="#e8b48c" /><path d={`M${x - 21} 74q0-28 21-28t21 28z`} fill={colour} /><T x={x} y={92} size={15} bold>{name}</T></g>
);

/** One trade, two legs: Crowns go one way and Dinar the other. `show` is how many legs to draw. */
export function Legs({ side, amount, price, name, show = 2 }: { side: Side; amount: number; price: number; name: string; show?: 0 | 1 | 2 }) {
  const leg = legs(side, amount, price), sold = side === "buys";
  const arrow = (y: number, right: boolean) => <path d={right ? `M78 ${y}h160m-9-7 10 7-10 7` : `M239 ${y}h-160m9-7-10 7 10 7`} fill="none" stroke={SOFT} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />;
  return (
    <Fig h={98} label={show === 0 ? `You and ${name}` : `You ${leg.did} CRWDNR. ${show === 2 ? `${leg.out} goes to ${name}, and ${leg.in} comes to you.` : `${fmt(amount)} CRW goes to ${sold ? name : "you"}.`}`}>
      {person(38, "You", "#5e8c4a")}{person(282, name, "#2f9c95")}
      {show >= 1 && <g><Coin kind="crown" x={106} y={17} r={11} /><T x={174} y={22} bold>{fmt(amount)} CRW</T>{arrow(38, sold)}</g>}
      {show >= 2 && <g><Coin kind="dinar" x={106} y={64} r={11} /><T x={174} y={69} bold>{fmt(amount * price)} DNR</T>{arrow(85, !sold)}</g>}
    </Fig>
  );
}

/** Buy a little below, sell a little above, keep the gap. `step` is how much of the story to show. */
export function Middleman({ spot, step }: { spot: number; step: 0 | 1 | 2 }) {
  const low = spot - 2, high = spot + 2;
  return (
    <Fig h={150} label={step === 0 ? "You stand between Gus, who is selling, and Samira, who is buying" : step === 1 ? `Gus sells you 1,000 CRWDNR at ${low}` : `You buy 1,000 CRWDNR from Gus at ${low} and sell it to Samira at ${high}, keeping ${high - low} DNR on each`}>
      {person(38, "Gus", "#9c6b3f")}{person(160, "You", "#5e8c4a")}{person(282, "Samira", "#2f9c95")}
      {step >= 1 && <g><Coin kind="crown" x={99} y={30} r={13} /><path d="M70 52h54m-8-6 9 6-9 6" fill="none" stroke={SOFT} strokeWidth={3} strokeLinecap="round" /><T x={99} y={74} size={14}>you buy at</T><T x={99} y={92} bold>{low}</T></g>}
      {step >= 2 && <g><Coin kind="crown" x={221} y={30} r={13} /><path d="M192 52h54m-8-6 9 6-9 6" fill="none" stroke={SOFT} strokeWidth={3} strokeLinecap="round" /><T x={221} y={74} size={14}>you sell at</T><T x={221} y={92} bold>{high}</T></g>}
      {step >= 2 && <g><rect x={40} y={106} width={240} height={36} rx={6} fill={EARN} /><T x={160} y={130} bold fill="#fff8e6">{`${high - low} DNR × 1,000 = ${fmt((high - low) * 1000)} DNR kept`}</T></g>}
    </Fig>
  );
}

const SPAN = 8;
/** Which way is good depends on the side. Selling: above today's price. Buying: below it. */
export type Zone = "lose" | "even" | "earn" | "leave";
export const zoneOf = (side: Side, price: number, spot: number): Zone => {
  const e = side === "buys" ? price - spot : spot - price;
  return e < 0 ? "lose" : e === 0 ? "even" : e <= 3 ? "earn" : "leave";
};

/** Today's price in the middle, with your price sliding along beside it. */
export function PriceLine({ side, value, spot, zones, label, onChange }: {
  side: Side; value: number; spot: number; zones: boolean; label: string; onChange?: (v: number) => void;
}) {
  const id = useId();
  const min = spot - SPAN, max = spot + SPAN;
  const x = (p: number) => 14 + ((p - min) / (SPAN * 2)) * 292;
  const flip = side === "sells";
  const band = (a: number, b: number) => { const [p, q] = flip ? [spot - b, spot - a] : [spot + a, spot + b]; return { x: x(p) + 1, width: x(q) - x(p) - 2 }; };
  const mid = (a: number, b: number) => (flip ? x(spot - (a + b) / 2) : x(spot + (a + b) / 2));
  const zone = zoneOf(side, value, spot);
  return (
    <div className="line">
      <div className="dial">
        <button aria-label={`${label}: lower`} disabled={value <= min} onClick={() => onChange?.(value - 1)}>−</button>
        <span><label htmlFor={id}>{label}</label><output>{value}</output></span>
        <button aria-label={`${label}: higher`} disabled={value >= max} onClick={() => onChange?.(value + 1)}>+</button>
      </div>
      <div className="track">
        <svg className="fig" viewBox="0 0 320 74" aria-hidden="true">
          {zones ? (
            <>
              <rect {...band(-SPAN, 0)} y={24} height={16} rx={3} fill={LOSE} opacity={zone === "lose" ? 1 : .55} />
              <rect {...band(0, 3)} y={24} height={16} rx={3} fill={EARN} opacity={zone === "earn" ? 1 : .55} />
              <rect {...band(3, SPAN)} y={24} height={16} rx={3} fill={LEAVE} />
              <T x={mid(-SPAN, 0)} y={70} size={14} bold={zone === "lose"}>you lose</T>
              <T x={mid(0, 3)} y={70} size={14} bold={zone === "earn"}>you earn</T>
              <T x={mid(3, SPAN)} y={70} size={14} bold={zone === "leave"}>they leave</T>
            </>
          ) : <rect x={14} y={28} width={292} height={8} rx={4} fill={LEAVE} />}
          <line x1={x(spot)} x2={x(spot)} y1={17} y2={50} stroke={INK} strokeWidth={3} />
          <T x={x(spot)} y={12} size={14} bold>spot {spot}</T>
          <circle cx={x(value)} cy={32} r={12} fill="#fff8e6" stroke={INK} strokeWidth={3} />
        </svg>
        <input id={id} type="range" aria-label={label} min={min} max={max} value={value} onChange={(e) => onChange?.(Number(e.target.value))} />
      </div>
    </div>
  );
}

/** Two prices on one line, with the gap between them marked. */
export function Gap({ spot, price, name, reveal, sum }: { spot: number; price: number; name: string; reveal?: string; sum?: string }) {
  const reach = Math.max(6, Math.abs(price - spot) + 3);
  const x = (p: number) => 160 + ((p - spot) / reach) * 128;
  const a = Math.min(x(price), x(spot)), b = Math.max(x(price), x(spot));
  const same = price === spot, side = price > spot ? 1 : -1;
  // Close together, the two names would run into each other, so push them apart.
  const spread = Math.max(0, 100 - (b - a)) / 2;
  return (
    <Fig h={sum ? 118 : reveal ? 96 : 62} label={`Spot is ${spot}. ${name} ${price}.${reveal ? ` ${reveal}` : ""}${sum ? ` ${sum}` : ""}`}>
      <rect x={14} y={42} width={292} height={6} rx={3} fill={LEAVE} />
      {!same && reveal && <rect x={a} y={41} width={b - a} height={8} fill={SOFT} />}
      <line x1={x(spot)} x2={x(spot)} y1={32} y2={58} stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <T x={x(spot) - side * spread} y={24} size={15} bold>{same ? `both ${spot}` : `spot ${spot}`}</T>
      {!same && <><circle cx={x(price)} cy={45} r={9} fill={LOSE} stroke="#efddb0" strokeWidth={2} /><T x={x(price) + side * spread} y={24} size={15} bold>{name} {price}</T></>}
      {reveal && <T x={160} y={84} size={16} bold={!sum}>{reveal}</T>}
      {sum && <T x={160} y={110} size={19} bold>{sum}</T>}
    </Fig>
  );
}

export function BothSides({ spot }: { spot: number }) {
  const low = spot - 2, high = spot + 2;
  return (
    <Fig h={128} label={`You buy at ${low}, below spot at ${spot}, and sell at ${high}, above it. Either way you earn 2 DNR on each CRW.`}>
      <rect x={14} y={50} width={292} height={6} rx={3} fill={LEAVE} />
      <rect x={82} y={48} width={156} height={10} fill={EARN} />
      <line x1={160} x2={160} y1={36} y2={70} stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <T x={160} y={26} bold>spot {spot}</T>
      <circle cx={82} cy={53} r={11} fill="#fff8e6" stroke={INK} strokeWidth={3} /><circle cx={238} cy={53} r={11} fill="#fff8e6" stroke={INK} strokeWidth={3} />
      <T x={82} y={90} bold>I buy at {low}</T><T x={238} y={90} bold>I sell at {high}</T>
      <T x={82} y={110} size={14} fill={SOFT}>2 below: you earn</T><T x={238} y={110} size={14} fill={SOFT}>2 above: you earn</T>
    </Fig>
  );
}

/** Rows of gains and losses, growing right or left from the middle. */
export function Bars({ rows, focus }: { rows: { name: string; value: number; now?: boolean }[]; focus?: (i: number) => boolean }) {
  const most = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <>
      {rows.map((r, i) => (
        <tr key={r.name} className={[r.now ? "now" : "", focus && !focus(i) ? "dim" : ""].join(" ")}>
          <th scope="row">{r.name}{r.now && <small>now</small>}</th>
          <td className="bar" aria-hidden="true">
            <i style={{ background: r.value < 0 ? LOSE : EARN, width: `${(Math.abs(r.value) / most) * 50}%`, [r.value < 0 ? "right" : "left"]: "50%", borderRadius: r.value < 0 ? "4px 0 0 4px" : "0 4px 4px 0" }} />
          </td>
          <td>{signed(r.value)}</td>
        </tr>
      ))}
    </>
  );
}

/** The price drifting from today's to tomorrow's. Calls back when it gets there. */
export function Overnight({ spot, move, onDone }: { spot: number; move: number; onDone: () => void }) {
  const N = 24;
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= N) { onDone(); return; }
    const t = setTimeout(() => setN(n + 1), 70);
    return () => clearTimeout(t);
  }, [n, onDone]);
  const at = (i: number) => {
    const k = i / N, wobble = Math.sin(i * 1.9) * 0.9 + Math.sin(i * 0.8) * 1.1;
    return spot + move * k * k * (3 - 2 * k) + wobble * Math.sin(k * Math.PI);
  };
  const x = (i: number) => 52 + (i / N) * 216, y = (p: number) => 52 - (p - spot) * 5.5;
  const pts = Array.from({ length: n + 1 }, (_, i) => `${x(i)},${y(at(i))}`).join(" ");
  return (
    <Fig h={108} label={`Overnight CRWDNR went from ${spot} to ${spot + move}`}>
      <line x1={52} x2={268} y1={y(spot)} y2={y(spot)} stroke={LEAVE} strokeWidth={2} strokeDasharray="4 5" />
      <polyline points={pts} fill="none" stroke={SOFT} strokeWidth={3} strokeLinejoin="round" />
      <circle cx={52} cy={y(spot)} r={6} fill={INK} /><circle cx={x(n)} cy={y(at(n))} r={7} fill={INK} stroke="#efddb0" strokeWidth={2} />
      <T x={40} y={y(spot) + 6} size={18} bold anchor="end">{spot}</T>
      {n >= N && <T x={280} y={y(spot + move) + 6} size={18} bold anchor="start">{spot + move}</T>}
      <T x={52} y={104} size={14} fill={SOFT}>tonight</T><T x={268} y={104} size={14} fill={SOFT}>morning</T>
    </Fig>
  );
}
