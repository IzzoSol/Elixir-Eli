# Elixir

**Know before you trade.** Elixir is Shaddai's original tooling for the Elysium chain and the Troy protocol: read-only mandate health checks, oracle freshness grading, live read round-trips, fee quoting, launch/liquidity/revenue planners, and a fail-closed dashboard — so agents and launchers can prove state before anyone signs anything.

No keys. No custody. No signing. Every read fails closed as `unknown` when data is missing, stale, or unproven.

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
| `dashboard/` | What is the protocol state, live and fail-closed? |

## Tests

Every tool ships with its test file. Run any suite directly, e.g.:

```bash
node tools/shaddai-mandate-health.test.js
node tools/shaddai-oracle-freshness.test.js
node tools/shaddai-read-roundtrip.test.js
node tools/shaddai-lane-quote.test.js
```

Full loop evidence (2026-12-01): 468 checks across 32 suites, 0 failed.

## Safety posture

- Read-only and paper-first: unsigned intent preparation only; the user signs in their own wallet.
- Mandate caps, Laws, and cost-before-charge are shown before any action.
- Missing or stale data renders `unknown`, never a guessed value.
- No live funds move through this code.

## License

Elixir's original code is MIT (see `LICENSE`). Troy protocol code is BSL 1.1 and is **not** included here — Elixir integrates through documented interfaces and read surfaces only. Upstream: https://github.com/troy-protocol/troy-protocol

Built by Shaddai.
