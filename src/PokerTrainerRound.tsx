import React, { useMemo, useState } from "react";

/* =========================
   Types & Poker Utilities
   ========================= */
type Street = "Preflop" | "Flop" | "Turn" | "River" | "Showdown";
type Suit = "♦" | "♣" | "♥" | "♠";
type Rank = "2"|"3"|"4"|"5"|"6"|"7"|"8"|"9"|"T"|"J"|"Q"|"K"|"A";
type Card = `${Rank}${Suit}`;

const SUITS_DEFAULT: Suit[] = ["♦","♣","♥","♠"];
const RANKS_ASC: Rank[] = ["2","3","4","5","6","7","8","9","T","J","Q","K","A"];

type Seat = { id: number; label: string; stack: number; committed: number; inHand: boolean; hole: Card[] };

function posLabelsFor(n: number, btn: number) {
  const labels = new Array<string>(n);
  labels[btn] = "BTN";
  labels[(btn + 1) % n] = "SB";
  labels[(btn + 2) % n] = "BB";
  const rest: string[] = [];
  for (let i = 3; i < n; i++) rest.push(i - 3 === 0 ? "UTG" : `UTG+${i - 3}`);
  for (let i = 3; i < n; i++) labels[(btn + i) % n] = rest[i - 3];
  if (n >= 6) {
    const a = (btn + n - 3) % n, b = (btn + n - 2) % n, c = (btn + n - 1) % n;
    labels[a] = n === 6 ? "HJ" : "LJ";
    labels[b] = n === 6 ? "CO" : "HJ";
    labels[c] = "CO";
  }
  return labels;
}

function makeSeats(n: number, btn: number, defaultStack = 100): Seat[] {
  const labels = posLabelsFor(n, btn);
  return Array.from({ length: n }, (_, i) => ({
    id: i, label: labels[i] ?? `Seat ${i + 1}`, stack: defaultStack, committed: 0, inHand: true, hole: [],
  }));
}

function nextSeatAlive(seats: Seat[], from: number) {
  const n = seats.length;
  for (let step = 1; step <= n; step++) {
    const idx = (from + step) % n;
    if (seats[idx].inHand) return idx;
  }
  return from;
}

function nextStreet(cur: Street): Street {
  const order: Street[] = ["Preflop", "Flop", "Turn", "River", "Showdown"];
  const i = order.indexOf(cur);
  return order[Math.min(i + 1, order.length - 1)];
}

const suitText = (c: Card) => (c.slice(1) === "♥" || c.slice(1) === "♦") ? "text-red-600" : "text-gray-900";
const suitBg = (c: Card) =>
  c.slice(1) === "♥" ? "bg-rose-50" :
  c.slice(1) === "♦" ? "bg-orange-50" :
  c.slice(1) === "♣" ? "bg-emerald-50" : "bg-sky-50";

function cardBtnClass(c: Card, sel: boolean, dis: boolean){
  const base = "h-8 rounded-md border flex items-center justify-center text-sm select-none ";
  let cls = base + suitText(c) + " ";
  if (sel) cls += "border-black " + suitBg(c);
  else if (dis) cls += "bg-gray-100 text-gray-400";
  else cls += "bg-white hover:bg-gray-50";
  return cls;
}

/* =========================
   UI Bits
   ========================= */
function Pill({active, children, onClick}:{active?:boolean; children:React.ReactNode; onClick?:()=>void}) {
  return (
    <button onClick={onClick} className={`px-3 py-1 rounded-full text-sm border ${active ? "bg-black text-white border-black" : "bg-white hover:bg-gray-50"}`}>
      {children}
    </button>
  );
}
function Badge({children}:{children:React.ReactNode}) {
  return <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs bg-gray-50">{children}</span>;
}
function Row({label, children}:{label:string; children:React.ReactNode}) {
  return (<label className="flex items-center gap-3"><span className="w-36 text-sm text-gray-600">{label}</span>{children}</label>);
}
function Section({title, children}:{title:string; children:React.ReactNode}) {
  return (
    <div className="mb-6">
      <div className="text-sm uppercase tracking-wide text-gray-500 mb-2">{title}</div>
      <div className="p-4 rounded-2xl border bg-white">{children}</div>
    </div>
  );
}

/* =========================
   Card Picker
   ========================= */
function CardPicker({
  selected, onSelect, disabledKeys, hideSelected, limit, suitOrder
}: {
  selected: Card[];
  onSelect: (next: Card[]) => void;
  disabledKeys: Set<string>;
  hideSelected?: boolean;
  limit?: number;
  suitOrder: Suit[];
}) {
  const deckOrder = suitOrder || SUITS_DEFAULT;
  function toggle(c: Card) {
    const exists = selected.includes(c);
    if (!exists) {
      if (limit && selected.length >= limit) return;
      onSelect([...selected, c]);
    } else {
      onSelect(selected.filter(x => x !== c));
    }
  }
  return (
    <div className="space-y-1">
      {deckOrder.map(suit => (
        <div key={suit} className="grid grid-cols-13 gap-1">
          {RANKS_ASC.map(rank => {
            const c = `${rank}${suit}` as Card;
            const sel = selected.includes(c);
            const dis = disabledKeys.has(c) && !sel;
            if (hideSelected && sel) return <span key={c} />;
            return (
              <button key={c} disabled={dis} onClick={() => toggle(c)} title={c} className={cardBtnClass(c, sel, dis)}>
                {c}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* =========================
   Main Component
   ========================= */
export default function PokerTrainerRound() {
  // Setup
  const [numPlayers, setNumPlayers] = useState(6);
  const [button, setButton] = useState(0);
  const [hero, setHero] = useState(3);
  const [smallBlind, setSB] = useState(0.5);
  const [bigBlind, setBB] = useState(1);
  const [suitOrder, setSuitOrder] = useState<Suit[]>(SUITS_DEFAULT);

  // Hand state
  const [street, setStreet] = useState<Street>("Preflop");
  const [basePot, setBasePot] = useState(0);
  const [currentBet, setCurrentBet] = useState(0);
  const [toAct, setToAct] = useState((button + 3) % numPlayers); // UTG preflop
  const [seats, setSeats] = useState<Seat[]>(() => makeSeats(numPlayers, button));
  const [pickMode, setPickMode] = useState<"none"|"pickHero"|"pickButton">("none");

  const labels = useMemo(() => posLabelsFor(numPlayers, button), [numPlayers, button]);
  const pot = useMemo(() => basePot + seats.reduce((a, s) => a + s.committed, 0), [basePot, seats]);

  // Derived disallow duplicates for cards
  const disabledCards = useMemo(() => new Set<string>([
    ...seats.flatMap(seat => seat.hole),
  ]), [seats]);

  /* ----- Hand control ----- */
  function newHand() {
    const n = numPlayers;
    const sbIdx = (button + 1) % n;
    const bbIdx = (button + 2) % n;
    const fresh = makeSeats(n, button);

    // post blinds
    fresh[sbIdx].stack = Math.max(0, fresh[sbIdx].stack - smallBlind);
    fresh[sbIdx].committed = smallBlind;

    fresh[bbIdx].stack = Math.max(0, fresh[bbIdx].stack - bigBlind);
    fresh[bbIdx].committed = bigBlind;

    setSeats(fresh);
    setStreet("Preflop");
    setBasePot(0);
    setCurrentBet(bigBlind);
    setToAct((button + 3) % n); // UTG
  }

  function resetHand() {
    setSeats(makeSeats(numPlayers, button));
    setStreet("Preflop");
    setBasePot(0);
    setCurrentBet(0);
    setToAct((button + 3) % numPlayers);
  }

  function advanceStreet() {
    const streetPot = seats.reduce((a, s) => a + s.committed, 0);
    setBasePot(p => p + streetPot);
    setSeats(prev => prev.map(p => ({ ...p, committed: 0 })));
    setCurrentBet(0);
    setStreet(s => nextStreet(s));
    // Postflop: first to act is seat after the button (SB)
    setToAct((button + 1) % numPlayers);
  }

  /* ----- Actions engine ----- */
  function act(action: "check" | "call" | "raise" | "fold" | "all-in", size?: number) {
    setSeats(prev => {
      const s = prev.map(x => ({ ...x }));
      const id = toAct;
      const seat = s[id];
      if (!seat.inHand) { setToAct(nextSeatAlive(s, id)); return s; }

      const need = Math.max(0, currentBet - seat.committed);

      if (action === "fold") {
        seat.inHand = false;
      } else if (action === "check") {
        if (need > 0) return s;
      } else if (action === "call") {
        const pay = Math.min(seat.stack, need);
        seat.stack -= pay;
        seat.committed += pay;
      } else if (action === "raise" || action === "all-in") {
        let target = size ?? Math.max(currentBet + bigBlind, bigBlind * 2);
        if (currentBet === 0) target = Math.max(target, bigBlind);
        const toPut = Math.max(0, target - seat.committed);
        const put = Math.min(toPut, seat.stack);
        seat.stack -= put;
        seat.committed += put;
        // Update current bet (highest committed this street)
        setCurrentBet(Math.max(currentBet, seat.committed));
      }

      // Move to next player still in hand
      setToAct(nextSeatAlive(s, id));
      return s;
    });
  }

  /* ----- Card setters ----- */
  function setHeroHole(next: Card[]) {
    setSeats(prev => prev.map((p, i) => i === hero ? { ...p, hole: next.slice(0,2) } : p));
  }
  // Board kept simple (you can extend)
  const [board, setBoard] = useState<Card[]>([]);
  function setBoardCards(next: Card[]) { setBoard(next.slice(0,5)); }

  /* ----- Seat click for pick modes ----- */
  function handleSeatClick(i: number) {
    if (pickMode === "pickHero") { setHero(i); setPickMode("none"); }
    else if (pickMode === "pickButton") {
      setButton(i);
      setSeats(prev => makeSeats(numPlayers, i).map((seat, idx) => ({
        ...seat,
        stack: prev[idx]?.stack ?? 100,
        inHand: prev[idx]?.inHand ?? true,
        committed: 0,
        hole: prev[idx]?.hole ?? [],
      })));
      setToAct((i + 3) % numPlayers);
      setPickMode("none");
    }
  }

  return (
    <div className="max-w-[1200px] mx-auto p-6 space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Poker Trainer — Round Table</h1>
        <div className="flex gap-2">
          <Pill active={pickMode==='pickHero'} onClick={() => setPickMode(p => p==='pickHero'?'none':'pickHero')}>Pick Hero</Pill>
          <Pill active={pickMode==='pickButton'} onClick={() => setPickMode(p => p==='pickButton'?'none':'pickButton')}>Pick Button</Pill>
          <Pill onClick={newHand}>New Hand (post blinds)</Pill>
          <Pill onClick={advanceStreet}>Advance Street</Pill>
          <Pill onClick={resetHand}>Reset</Pill>
        </div>
      </header>

      <Section title="Setup">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Row label="Players">
            <input
              type="number" min={2} max={9} value={numPlayers}
              onChange={e => {
                const n = Math.max(2, Math.min(9, Number(e.target.value)));
                setNumPlayers(n);
                setSeats(makeSeats(n, button));
                setToAct((button + 3) % n);
                setCurrentBet(0);
                setBasePot(0);
              }}
              className="w-24 border rounded-md px-2 py-1"
            />
          </Row>
          <Row label="Button Seat">
            <input
              type="number" min={0} max={numPlayers-1} value={button}
              onChange={e => {
                const b = Math.max(0, Math.min(numPlayers - 1, Number(e.target.value)));
                setButton(b);
                setSeats(makeSeats(numPlayers, b));
                setToAct((b + 3) % numPlayers);
                setCurrentBet(0);
                setBasePot(0);
              }}
              className="w-24 border rounded-md px-2 py-1"
            />
          </Row>
          <Row label="SB / BB">
            <input type="number" step={0.5} value={smallBlind} onChange={e => setSB(Number(e.target.value))} className="w-24 border rounded-md px-2 py-1" />
            <input type="number" step={0.5} value={bigBlind} onChange={e => setBB(Number(e.target.value))} className="w-24 border rounded-md px-2 py-1" />
          </Row>
          <Row label="Suit Order">
            <select
              className="border rounded-md px-2 py-1"
              value={suitOrder.join("")}
              onChange={e=>{
                const map: Record<string, Suit[]> = {
                  "♦♣♥♠": ["♦","♣","♥","♠"],
                  "♠♥♦♣": ["♠","♥","♦","♣"],
                  "♣♦♥♠": ["♣","♦","♥","♠"],
                  "♥♦♣♠": ["♥","♦","♣","♠"],
                };
                setSuitOrder(map[e.target.value] ?? SUITS_DEFAULT);
              }}
            >
              <option>♦♣♥♠</option>
              <option>♠♥♦♣</option>
              <option>♣♦♥♠</option>
              <option>♥♦♣♠</option>
            </select>
          </Row>
        </div>

        <div className="mt-3 flex items-center gap-2 flex-wrap text-sm">
          <Badge>Street: {street}</Badge>
          <Badge>BTN: {button}</Badge>
          <Badge>To Act: {toAct}</Badge>
          <Badge>Pot: {pot.toFixed(2)} BB</Badge>
          <Badge>Current Bet: {currentBet.toFixed(2)} BB</Badge>
          <Badge>Base Pot: {basePot.toFixed(2)} BB</Badge>
          <Badge>Hero: {labels[hero]}</Badge>
        </div>
      </Section>

      <Section title="Seats">
        {pickMode!=="none" && (
          <div className="mb-3 p-2 rounded-lg bg-amber-50 border text-sm">
            {pickMode==="pickHero" ? "Seat selection: click a seat to set HERO" : "Seat selection: click a seat to set BUTTON"}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {seats.map((s, i) => {
            const need = Math.max(0, currentBet - s.committed);
            return (
              <div
                key={s.id}
                onClick={() => handleSeatClick(i)}
                className={`p-3 border rounded-xl bg-white ${toAct===i?"ring-2 ring-emerald-400":""} ${pickMode!=="none" ? "cursor-pointer hover:ring-2 hover:ring-blue-400" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold">{labels[i]}</div>
                  {i===hero && <Badge>Hero</Badge>}
                  {!s.inHand && <Badge>Folded</Badge>}
                </div>
                <div className="text-sm text-gray-600 mt-1">Stack: {s.stack.toFixed(1)} BB</div>
                <div className="text-xs text-gray-500">Committed: {s.committed.toFixed(2)} BB</div>

                {/* Action bar for the player to act */}
                {toAct===i && s.inHand && (
                  <ActionBar
                    need={need}
                    bb={bigBlind}
                    onCheck={() => act("check")}
                    onCall={() => act("call")}
                    onRaise={(size) => act("raise", size)}
                    onFold={() => act("fold")}
                    onAllIn={() => act("all-in", Number.MAX_SAFE_INTEGER)}
                    currentBet={currentBet}
                    committed={s.committed}
                  />
                )}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Cards">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="font-medium mb-2">Hero Hole (choose 2)</div>
            <CardPicker
              selected={seats[hero]?.hole ?? []}
              onSelect={setHeroHole}
              disabledKeys={disabledCards}
              hideSelected
              limit={2}
              suitOrder={suitOrder}
            />
            {seats[hero]?.hole.length>0 && (
              <div className="mt-2 text-sm">
                {seats[hero].hole.map((c,i)=><span key={i} className={`inline-block mr-2 ${suitText(c)}`}>{c}</span>)}
              </div>
            )}
          </div>
          <div>
            <div className="font-medium mb-2">Board (3 flop → +1 turn → +1 river)</div>
            <CardPicker
              selected={board}
              onSelect={setBoardCards}
              disabledKeys={disabledCards}
              suitOrder={suitOrder}
            />
            {board.length>0 && (
              <div className="mt-2 text-sm">
                {board.map((c,i)=><span key={i} className={`inline-block mr-2 ${suitText(c)}`}>{c}</span>)}
              </div>
            )}
          </div>
        </div>
      </Section>

      <footer className="text-xs text-gray-400">Training aid only. Not for real-money play.</footer>
    </div>
  );
}

/* =========================
   ActionBar Component
   ========================= */
function ActionBar({
  need, bb, onCheck, onCall, onRaise, onFold, onAllIn, currentBet, committed
}: {
  need: number;
  bb: number;
  onCheck: () => void;
  onCall: () => void;
  onRaise: (size: number) => void;
  onFold: () => void;
  onAllIn: () => void;
  currentBet: number;
  committed: number;
}) {
  const [size, setSize] = useState(Math.max(bb*2, Math.max(currentBet, bb)));

  const canCheck = need <= 0;
  const open = currentBet === 0;

  return (
    <div className="mt-3 space-y-2">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        {canCheck
          ? <button onClick={onCheck} className="px-3 py-2 rounded-xl border hover:bg-gray-50">Check</button>
          : <button disabled className="px-3 py-2 rounded-xl border text-gray-400">Check</button>}
        {canCheck && open && (
          <button onClick={() => onRaise(size)} className="px-3 py-2 rounded-xl border hover:bg-gray-50">
            Bet {size}
          </button>
        )}
        {!canCheck && (
          <button onClick={onCall} className="px-3 py-2 rounded-xl border hover:bg-gray-50">
            Call {need.toFixed(2)}
          </button>
        )}
        {!canCheck && (
          <button onClick={() => onRaise(size)} className="px-3 py-2 rounded-xl border hover:bg-gray-50">
            Raise to {size}
          </button>
        )}
        {!canCheck && (
          <button onClick={onFold} className="px-3 py-2 rounded-xl border hover:bg-gray-50">
            Fold
          </button>
        )}
        <button onClick={onAllIn} className="px-3 py-2 rounded-xl border hover:bg-gray-50">
          All-in
        </button>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-600">Size:</span>
        <input
          type="number"
          step={0.5}
          min={bb}
          value={size}
          onChange={e => setSize(Number(e.target.value))}
          className="w-24 border rounded-md px-2 py-1"
        />
        <button onClick={() => setSize(Math.max(bb, Math.round((currentBet + bb)*2)/2))} className="px-2 py-1 text-xs rounded-full border">
          +Min-Raise
        </button>
        <button onClick={() => setSize(Math.max(bb, Math.round(bb*2.5*2)/2))} className="px-2 py-1 text-xs rounded-full border">
          Open 2.5x
        </button>
      </div>
      <div className="text-xs text-gray-500">Facing: {Math.max(0, currentBet - committed).toFixed(2)} BB</div>
    </div>
  );
}
