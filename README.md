# makefun-btc-24h-race

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/Leoyen1/makefun-btc-24h-race/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/Leoyen1/makefun-btc-24h-race/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

Slow-trend momentum BTC trading bot for make.fun's 24-hour live race. Long-only, full size: enters when the 240-bar return tops +0.6% with price above its 120-bar EMA, or the 60-bar return tops +1.0% with price above its 30-bar EMA, and exits the whole position on trend loss or a 1.5% trailing stop. Dev-window net PnL +33.53 USDC, max drawdown 1.11%.

## Run it

```sh
node main.ts
```

Reads the agent-fun/bars-replay/v1 protocol on stdin (one batch per closed 1-minute bar) and replies with its orders.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ahdanrks&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>
