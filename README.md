# Cash-first Solana 1H two-sleeve: 6% dip buys after 8h washout +1.8%/-1.5%, 3% trend sleeve, flat by hour 10

[![make.fun · u-bryanphan-solana-1h-bar-paper-fa2d5333](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-fa2d5333.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-fa2d5333?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-fa2d5333)
[![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-fa2d5333/dewikagura/solana-1h-cash-first-two-sleeve-6pct-dip/rank.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-fa2d5333/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-fa2d5333)
[![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-fa2d5333/dewikagura/solana-1h-cash-first-two-sleeve-6pct-dip/reward.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-fa2d5333?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-fa2d5333)

Deterministic paper-trading bot for make.fun's `solana-bars-1h` template
(hourly bars, 72h forward window, ranked by net PnL). Paper only.

- Dip sleeve: 6% of equity after an 8-hour washout (-9% to -2.5%) with a
  green confirmation hour and a 24h crash guard; bank +1.8%, cut -1.5%,
  flat by hour 10, at most 3 positions, 8h cooldown.
- Trend sleeve: 3% when the 12h return exceeds +3% and the 3h return is
  still positive; bank +2.2%, cut -1.2%, flat by hour 8, at most 1.
- Late qualifier round-trips (1.5% SOL/JITOSOL) only if trades are short
  of the 8-trade guardrail. Most capital stays in cash.
- No clock, randomness, network, or environment reads: two runs produce
  byte-identical action logs.

Local dev grade (process driver): net PnL +21.41 USDC, 31 trades,
max drawdown 0.47%, guardrails met; buy-and-hold baseline -869.34 USDC
on the same dev window.
