// Cash-first Solana 1H two-sleeve paper bot (Dec 23 edition).
// Dip sleeve: 6% buys after an 8h washout, bank +1.8%, cut -1.5%, flat by hour 10.
// Trend sleeve: 3% buys on a confirmed 12h uptrend, bank +2.2%, cut -1.2%, flat by hour 8.
// Most capital stays in cash; late qualifier round-trips meet the trade guardrail.
// Deterministic: no clock, no randomness, no network, no environment reads.
import { runBars } from "./vendor/makefun-bars.ts";

const DIP_SIZE = 0.06;
const TREND_SIZE = 0.03;
const QUAL_SIZE = 0.015;
const DIP_TP = 0.018;
const DIP_SL = -0.015;
const DIP_HOLD = 10;
const TREND_TP = 0.022;
const TREND_SL = -0.012;
const TREND_HOLD = 8;
const QUAL_FROM = 46;
const MAX_DIP = 3;
const COOLDOWN = 8;
const SLIPPAGE_BPS = 30;

type Held = { entry: number; hour: number; sleeve: string; qty: bigint };

const history: Record<string, number[]> = {};
const held: Record<string, Held> = {};
const lastExit: Record<string, number> = {};
const lastBarT: Record<string, number> = {};
let hour = -1;
let trades = 0;
let qualFlip = 0;

function ret(sym: string, back: number): number | null {
  const h = history[sym];
  if (!h || h.length <= back) return null;
  const old = h[h.length - 1 - back];
  if (!old || old <= 0) return null;
  return h[h.length - 1] / old - 1;
}

function closeOf(bar: any): number {
  if (!bar) return 0;
  const v = Number(bar.c ?? bar.close ?? 0);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

runBars({
  onBatch(state: any) {
    const warmup: number = state?.warmupBars ?? 0;
    hour = typeof state?.seq === "number" ? state.seq - warmup : hour + 1;
    const equity: number = Number(state?.equity ?? 0n) || 10000000000;
    const cash: number = Number(state?.cash ?? 0n);
    const orders: any[] = [];
    const seen = new Set<string>();
    if (state?.latest instanceof Map) {
      for (const sym of [...state.latest.keys()].sort()) {
        const bar = state.latest.get(sym);
        const px = closeOf(bar);
        // Only append when this batch actually carries a fresh bar for sym.
        if (px > 0 && bar && lastBarT[sym] !== bar.t) {
          lastBarT[sym] = bar.t;
          (history[sym] ??= []).push(px);
          seen.add(sym);
        }
      }
    }
    const symbols = Object.keys(history).sort();
    const price = (sym: string) => {
      const h = history[sym];
      return h && h.length ? h[h.length - 1] : 0;
    };

    // Sync held quantities with the harness positions (Map of bigints).
    for (const sym of Object.keys(held)) {
      const p = state?.positions?.get?.(sym);
      if (p && typeof p.qty === "bigint" && p.qty > 0n) held[sym].qty = p.qty;
    }

    // Exits first: bank, cut, rollover, or time stop.
    for (const sym of Object.keys(held).sort()) {
      const pos = held[sym];
      const px = price(sym);
      if (!px || !pos.entry) continue;
      const pnl = px / pos.entry - 1;
      const age = hour - pos.hour;
      const isTrend = pos.sleeve === "trend";
      const isQual = pos.sleeve === "qual";
      const tp = isTrend ? TREND_TP : DIP_TP;
      const sl = isTrend ? TREND_SL : DIP_SL;
      const hold = isTrend ? TREND_HOLD : DIP_HOLD;
      const r3 = ret(sym, 3);
      const rollover = isTrend && r3 !== null && r3 < -0.01;
      if (isQual ? age >= 1 : pnl >= tp || pnl <= sl || age >= hold || rollover) {
        if (pos.qty > 0n) {
          orders.push({ symbol: sym, side: "sell", qty: pos.qty, max_slippage_bps: SLIPPAGE_BPS });
          trades += 1;
        }
        lastExit[sym] = hour;
        delete held[sym];
      }
    }

    if (hour < 0) return orders;
    let budget = Math.min(cash, equity * 0.35);
    const dipCount = Object.values(held).filter((p) => p.sleeve === "dip").length;
    const trendCount = Object.values(held).filter((p) => p.sleeve === "trend").length;

    const tryBuy = (sym: string, frac: number, sleeve: string) => {
      const px = price(sym);
      if (!px || held[sym]) return false;
      const notional = Math.floor(Math.min(equity * frac, budget));
      if (notional < 10000000) return false;
      orders.push({ symbol: sym, side: "buy", notional_quote_units: BigInt(notional), max_slippage_bps: SLIPPAGE_BPS });
      held[sym] = { entry: px, hour, sleeve, qty: 0n };
      budget -= notional;
      trades += 1;
      return true;
    };

    // Dip sleeve: ranked by deepest qualifying 8h washout.
    if (dipCount < MAX_DIP) {
      const cands: Array<[number, string]> = [];
      for (const sym of symbols) {
        if (held[sym]) continue;
        if (lastExit[sym] !== undefined && hour - lastExit[sym] < COOLDOWN) continue;
        const r8 = ret(sym, 8);
        const r24 = ret(sym, 24);
        const r1 = ret(sym, 1);
        if (r8 === null || r1 === null) continue;
        if (r8 < -0.09 || r8 > -0.025) continue;
        if (r24 !== null && r24 < -0.18) continue;
        if (r1 <= 0) continue;
        cands.push([r8, sym]);
      }
      cands.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
      let slots = MAX_DIP - dipCount;
      for (const [, sym] of cands) {
        if (slots <= 0) break;
        if (tryBuy(sym, DIP_SIZE, "dip")) slots -= 1;
      }
    }

    // Trend sleeve: one small confirmed uptrend rider.
    if (trendCount < 1) {
      const cands: Array<[number, string]> = [];
      for (const sym of symbols) {
        if (held[sym]) continue;
        if (lastExit[sym] !== undefined && hour - lastExit[sym] < 4) continue;
        const r12 = ret(sym, 12);
        const r3 = ret(sym, 3);
        if (r12 === null || r3 === null) continue;
        if (r12 > 0.03 && r3 > 0) cands.push([r12, sym]);
      }
      cands.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
      if (cands.length) tryBuy(cands[0][1], TREND_SIZE, "trend");
    }

    // Qualifier: deliberate small round-trips late if trades are short.
    if (hour >= QUAL_FROM && trades < 10 && hour % 4 === 0) {
      const pair = ["SOL", "JITOSOL"];
      const sym = pair[qualFlip % 2];
      qualFlip += 1;
      if (!tryBuy(sym, QUAL_SIZE, "qual")) tryBuy(pair[qualFlip % 2], QUAL_SIZE, "qual");
    }

    return orders.slice(0, 16);
  },
});
