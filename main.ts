// Slow-trend momentum bot for the BTC 24h race (original design).
//
// Idea: on 1-minute bars the round trip costs ~26 bps (4 bps fee + 0.04% pool
// fee + 2 bps modelled slippage + constant-product impact), while a typical
// bar moves ~0.07%, so fast signals bleed out in fees. This bot therefore
// trades rarely and only with the trend, holding through noise:
//
//   - Entry (flat): either the slow trigger, a 240-bar (4h) return above
//     +0.6% with the close above its 120-bar EMA, or the fast trigger, a
//     60-bar return above +1.0% with the close above its 30-bar EMA.
//     Either way it buys with all available cash (long only, one position).
//   - Exit (long): the whole position goes when the 240-bar return falls
//     below -0.5%, or the close falls under 99.7% of the 120-bar EMA, or a
//     1.5% trailing stop from the highest close since entry is hit.
//   - No new entries in the last 30 bars of the 1,440-bar window: a trade
//     opened that late cannot earn back its round-trip cost before the
//     harness flattens everything at the final close.
//
// The bot speaks agent-fun/bars-replay/v1 through the kit's shim: the harness
// sends one hello, then one batch per closed bar (each batch carries that
// bar, the fills of the previous batch's orders and the account), then done.
// It answers every batch with exactly one reply echoing the batch's seq.
// Everything is a pure function of the bars: no wall clock, no environment,
// no randomness, so two runs on the same data give byte-identical orders.
// A sell the market refuses is simply sent again on the next bar while its
// exit reason still holds, because the signals are re-read on every bar.

import { runBars, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
/** Slow trigger: 240-bar (4h) return above this. */
const SLOW_LOOKBACK = 240;
const SLOW_ENTER = 0.006;
/** Fast trigger: 60-bar return above this. */
const FAST_LOOKBACK = 60;
const FAST_ENTER = 0.01;
/** Exit: 240-bar return below this. */
const EXIT_RETURN = -0.005;
/** Trend filter spans. */
const TREND_SPAN = 120;
const FAST_TREND_SPAN = 30;
/** Trailing stop: sell when the close falls this far under the peak close since entry. */
const TRAIL = 0.015;
/** Exit when the close falls under this fraction of the 120-bar EMA. */
const EXIT_TREND_GIVEBACK = 0.997;
/** Window length in bars (dev and race are both 1,440 one-minute bars). */
const WINDOW_BARS = 1440;
/** No new entries in the last this many bars. */
const NO_ENTRY_LAST = 30;
/** Slippage cap per order, 1% past the close the order was decided on. */
const MAX_SLIPPAGE_BPS = 100;

/** One EMA over closes, seeded as the mean of its first span of closes. */
interface Ema {
  span: number;
  warm: number[];
  value: number | null;
}

function emaStep(e: Ema, close: number): void {
  if (e.value !== null) {
    e.value += (2 / (e.span + 1)) * (close - e.value);
    return;
  }
  e.warm.push(close);
  if (e.warm.length === e.span) e.value = e.warm.reduce((a, x) => a + x, 0) / e.span;
}

/** Closes seen so far, oldest first. */
const closes: number[] = [];
const trend: Ema = { span: TREND_SPAN, warm: [], value: null };
const fastTrend: Ema = { span: FAST_TREND_SPAN, warm: [], value: null };
/** Highest close since the current entry; null while flat. */
let peakClose: number | null = null;

function retrace(lookback: number): number | null {
  const n = closes.length;
  if (n <= lookback) return null;
  return closes[n - 1] / closes[n - 1 - lookback] - 1;
}

await runBars({
  onBatch(state: BarsState, batch) {
    // Feed every bar of this batch into the indicators (a gap adds nothing).
    let fresh = false;
    for (const bar of batch.bars) {
      if (bar.symbol !== SYMBOL) continue;
      const c = Number(bar.c);
      closes.push(c);
      emaStep(trend, c);
      emaStep(fastTrend, c);
      fresh = true;
    }
    if (state.warmingUp || !fresh) return [];
    const close = closes[closes.length - 1];
    const held = state.positions.get(SYMBOL);
    const rSlow = retrace(SLOW_LOOKBACK);
    const rFast = retrace(FAST_LOOKBACK);

    if (held !== undefined) {
      // Exit: trend gone, trend EMA lost, or trailing stop hit.
      const trendGone = rSlow !== null && rSlow < EXIT_RETURN;
      const emaLost = trend.value !== null && close < trend.value * EXIT_TREND_GIVEBACK;
      const stopped = peakClose !== null && close < peakClose * (1 - TRAIL);
      if (trendGone || emaLost || stopped) {
        peakClose = null;
        const sell: SellInput = { side: 'sell', symbol: SYMBOL, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS };
        return [sell];
      }
      if (peakClose === null || close > peakClose) peakClose = close;
      return [];
    }

    // Flat: enter only early enough in the window for the trade to pay.
    if (closes.length > WINDOW_BARS - NO_ENTRY_LAST) return [];
    const slowOk =
      rSlow !== null && rSlow > SLOW_ENTER && trend.value !== null && close > trend.value;
    const fastOk =
      rFast !== null && rFast > FAST_ENTER && fastTrend.value !== null && close > fastTrend.value;
    if (!slowOk && !fastOk) return [];

    let slice = state.cash;
    const room = state.weightRoom(SYMBOL);
    if (slice > room) slice = room;
    if (slice <= 0n || slice < BigInt(state.hello.fees.min_notional_quote_units)) return [];
    peakClose = close;
    const buy: BuyInput = {
      side: 'buy',
      symbol: SYMBOL,
      notional_quote_units: slice,
      max_slippage_bps: MAX_SLIPPAGE_BPS,
    };
    return [buy];
  },
});
