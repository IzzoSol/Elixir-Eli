# Elixir

**Know before you trade.** Elixir is Shaddai's agent-mandate layer for the Elysium chain and the Troy protocol. It proves the price, proves the mandate, prepares the unsigned transaction, and lets the user sign in their own wallet.

One brain, two wallets, no custody: **Shaddai thinks. PayBox spends on Solana. Elixir is the Elysium hands.**

No keys. No custody. No signing by Elixir. Every read fails closed as `unknown` when data is missing, stale, or unproven.

## What Elixir does today

**LIVE (proven reads only)**
- Oracle price, TWAP, and agent-lane config round-tripped against Elysium state (block 14794725, 2026-12-01).
- Write-ABI selectors confirmed in live bytecode (block 15391964, 2026-12-02): `create()`, `setAgent`, `setLimits`, `setPool`, `swap`, Hermes `register`, PoolManager `initialize`.
- Mandate account: **UNKNOWN** — no mandate account exists onchain yet, so Elixir refuses to claim that read.

**SIM (paper-then-sign, built and tested locally)**
- Unsigned path: dashboard proves feeds → builds unsigned `create()` → owner signs → `setAgent`/`setLimits`/`setPool` → agent `swap` slices. The agent can swap, never withdraw. Stale oracle/TWAP emits nothing signable.
- Agent leash (signed scope: target, selector, per-tx cap, recipient, expiry), drawdown-cap/oracle-band brakes, TWAP stream guard, Hermes sister register+initialize, LP drip planner, Mandate Passport receipts, seat pricing.
- Dashboard emits unsigned transactions for wallet review; wallet connect belongs on the dashboard, never in a bot.

**PROPOSAL (not live yet)**
- Signing a real mandate (waits for the first onchain mandate), sister liquidity seeding, HyperCore live path, TG bot front door.

## Pricing

Free proof seat — TG bot, dashboard, oracle green/UNKNOWN, paper sim, health card. **$0 if you never sign.**
Pay only on click: **$5 create · $8 sister · $3 alert · $15 hours pack.** Optional **$40/mo** seat only after a live mandate with volume. Offchain USDC. Elixir never skims Troy's protocol gap and never launches a pad coin.

## User path

TG bot is the front door (`/start`, paste wallet, pick seat — no keys). The dashboard is the proof/sign room, not the store. Pay USDC offchain on click, sign unsigned transactions in your own wallet, and get the cheaper mandate lane, a sister pool beside your coin, and alerts — with no custody.

## Try it in 30 seconds

```bash
node tools/examples.js
node tools/shaddai-read-roundtrip.js
```

## Live proof (2026-12-01, block 14794725)

- Oracle price — **PROVEN**: HYPE $69.135, two sources agree, `fresh=true`.
- TWAP — **PROVEN**: 3600s TWAP within 5 bps of the live oracle.
- Agent-lane quote — **PROVEN** (config read): mandate lane 1500 pips vs public 3000 pips.
- Mandate account — **UNKNOWN** (fail-closed): no mandate account exists onchain yet to read.

## Tools

| Tool | Question it answers |
| --- | --- |
| `tools/shaddai-mandate-health.js` | Is this mandate complete, fresh, and safe to prepare against? |
| `tools/shaddai-oracle-freshness.js` | Is this price fresh and corroborated, or should we refuse? |
| `tools/shaddai-read-roundtrip.js` | Do the live chain reads actually round-trip? |
| `tools/shaddai-lane-quote.js` | What does the mandate lane cost vs the public lane? |
| `tools/shaddai-builder-fee.js` | Is this builder-fee setup ready and within caps? |
| `tools/shaddai-mandate-risk.js` | What is this mandate's risk state right now? |
| `tools/shaddai-twap-planner.js` | How do I slice this trade without breaking deviation guards? |
| `tools/shaddai-dynamic-fee.js` | What fee does this pool state imply? |
| `tools/shaddai-feed-monitor.js` | Are the feeds alive and agreeing? |
| `tools/shaddai-hook-registry.js` | Are these hooks registered and consistent? |
| `tools/shaddai-lane-eligibility.js` | Is this lane eligible for this mandate? |
| `tools/shaddai-alert-router.js` | Which alerts fire, with cooldown dedupe? |
| `tools/shaddai-launcher-liquidity.js` | What liquidity plan does this launch need? |
| `tools/shaddai-revenue-airdrop/` | How are revenue share and holder airdrops allocated? |
| `tools/shaddai-pump-rewards/` | How do Pump.fun creator rewards route into Troy mandates? |
| `tools/shaddai-buyback-burn-planner.js` | What buyback/burn split fits the caps? |
| `tools/shaddai-launchpad-readiness.js` | Is this launchpad integration ready? |
| `tools/elixir-mandate-guard/` | Do session keys and caps validate? |
| `tools/elixir-points/` | How do points and Merkle distributions plan out? |
| `tools/elixir-launch-curves/` | Bonding-curve or LBP — what does the math say? |
| `tools/shaddai-kill-switch.js` | Is the kill switch armed and latched correctly? |
| `tools/shaddai-hook-checker.js` | Does this hook pass safety checks? |
| `tools/shaddai-mandate-ticket.js` | Is this mandate ticket valid and unexpired? |
| `tools/shaddai-vault-metrics.js` | What are the vault metrics, honestly labelled? |
| `tools/shaddai-funding-monitor.js` | What is funding doing, and is it fresh? |
| `tools/shaddai-code-presence.js` | Is contract code actually present at this address? |
| `tools/shaddai-freshness-grade.js` | What freshness grade does this data earn? |
| `tools/shaddai-lane-fee-compare.js` | Which lane is cheaper, proven from config? |
| `tools/shaddai-twap-window.js` | What does this TWAP window prove? |
| `tools/shaddai-connection-proof.js` | Is the Elysium endpoint really chain 99901, with code at the Troy addresses? |
| `tools/shaddai-buyback-burn.js` | How does proven treasury revenue split across buyback-burn, liquidity, and hold inside impact gates? |
| `tools/shaddai-creator-rewards-router.js` | How do proven creator rewards route across mandate desk, liquidity, buyback/burn, and hold — paper only? |
| `tools/shaddai-holder-airdrop.js` | How is a duration-weighted holder airdrop allocated under anti-sybil floors and caps — paper only? |
| `tools/shaddai-launch-liquidity.js` | What pool liquidity and lock plan does this launch raise imply? |
| `tools/shaddai-launchpad-bridge.js` | How do launchpad and Troy pool economics compare for migration or dual-listing? |
| `tools/shaddai-paper-league.js` | How do paper-desk results rank internally after drawdown penalties? (Internal only, not for publication.) |
| `tools/shaddai-revenue-share.js` | How does proven platform revenue split across its buckets, exactly? |
| `tools/shaddai-troy-bridge.js` | What is the Troy bridge verification status? (PROPOSAL — fail-closed until a live round-trip is proven.) |
| `dashboard/` | What is the protocol state, live and fail-closed? |

## Tests

Every tool ships with its test file. Run any suite directly, e.g.:

```bash
node tools/shaddai-mandate-health.test.js
node tools/shaddai-oracle-freshness.test.js
node tools/shaddai-read-roundtrip.test.js
node tools/shaddai-lane-quote.test.js
node tools/shaddai-troy-bridge.test.js
```

Package audit recount (2026-12-02): 843 checks, 0 failed (40 Node suites incl. dashboard + site, 4 `node --test` directories, 1 Python suite). Write ABIs verified 2026-12-02 at block 15391964; unsigned create/setPool/swap/sister transactions are SIM/paper-then-sign until a mandate account exists onchain.

## Safety posture

- Read-only and paper-first: unsigned intent preparation only; the user signs in their own wallet.
- Mandate caps, Laws, and cost-before-charge are shown before any action.
- Missing or stale data renders `unknown`, never a guessed value.
- No live funds move through this code.

## License

Elixir's original code is MIT (see `LICENSE`). Troy protocol code is BSL 1.1 and is **not** included here — Elixir integrates through documented interfaces and read surfaces only. Upstream: https://github.com/troy-protocol/troy-protocol

Built by Shaddai.
