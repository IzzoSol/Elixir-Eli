# Elixir — Shaddai tools for Troy on Elysium

**Elixir: know before you trade.** A small set of dependency-free Node tools from Shaddai that check whether a Troy mandate, a price read, and a paper intent are actually sound — and say `unknown` out loud when they cannot prove it.

No keys. No signing. No execution. Every tool is read-only or prepare-only, and every check fails closed: missing, stale, or inconsistent data blocks, it never passes quietly.

## Try it in 30 seconds

```sh
node tools/examples.js
```

No install step, no network. You will see a mandate graded, a paper intent checked against its caps, a price bundle corroborated across three sources, and a missing-data case correctly refused.

## The tools

| Tool | Question it answers |
| --- | --- |
| `shaddai-mandate-health.js` | Is this mandate complete, capped, unexpired, and unrevoked — and is a paper intent inside its limits? |
| `shaddai-oracle-freshness.js` | Is this price fresh, block-anchored, and in agreement across spot, TWAP, and a second source? |
| `shaddai-connection-proof.js` | Is the Elysium endpoint really chain 99901, and is code actually deployed at the Troy addresses? |
| `shaddai-read-roundtrip.js` | Do the oracle, price-history, and agent-lane reads survive a block-pinned round-trip against live chain state? |
| `shaddai-lane-quote.js` | What does the mandate lane actually save versus the public fee on this trade size? |
| `shaddai-builder-fee.js` | Is this builder eligible to earn a fee, and is the requested fee inside every cap? |
| `shaddai-mandate-risk.js` | How much leverage is really on, how far is liquidation, and is today's budget spent? |
| `shaddai-twap-planner.js` | How should this order be sliced over time so no slice moves the market too far? |
| `shaddai-unsigned-tx.js` | Which unsigned create/setPool/swap/sister transactions can a wallet review, with ABIs verified against live bytecode? |
| `shaddai-agent-leash.js` | Is this agent call inside the signed scope — target, selector, cap, recipient, expiry — and never a withdrawal? |
| `shaddai-brakes.js` | Do drawdown, oracle-band, freshness, and budget brakes allow emission, or does Elixir emit nothing? |
| `shaddai-seat-pricing.js` | What does the free proof seat include, and what do create/sister/alert clicks cost? |
| `shaddai-stream-guard.js` | When does a TWAP slice stream emit, halt, or wait out its cooldown? |
| `shaddai-lp-drip-planner.js` | How does captured sister-pool profit split between LPs, Troy, and cashback — conserved to the wei? |
| `shaddai-factory-create-intent.js` | What unsigned MandateFactory `create()` transaction can Shaddai prepare for wallet review? |
| `shaddai-sister-pool-helper.js` | What unsigned Hermes register + initialize transactions follow from a paper-ready launcher plan? |
| `shaddai-unsigned-slice-wallet.js` | How do TWAP slices become unsigned swap transactions once a mandate exists and brakes are clear? |
| `shaddai-hypercore-paper.js` | How does the HyperCore gate stay mocked paper until live evidence exists, with kill-switch receipts? |
| `shaddai-dynamic-fee.js` | What directional fee would this pool quote after the recent price moves? |
| `shaddai-feed-monitor.js` | Is this oracle feed live — fresh heartbeat, tight deviation, tight confidence? |
| `shaddai-hook-registry.js` | Is this hook registry entry structurally valid for Elysium? (Valid is not the same as safe.) |
| `shaddai-lane-eligibility.js` | May this mandate account use the agent lane for this action, inside its remaining budget? |
| `shaddai-alert-router.js` | Which of these blockers should page, at what severity, and which repeats should cool down? |
| `shaddai-launcher-liquidity.js` | Is this launcher depth mandate paper-ready — capital, range, IL budget, exit cost all proven? |
| `shaddai-buyback-burn-planner.js` | How does this budget split across liquidity/buyback/burn without breaching a cap or claiming price support? |
| `shaddai-launchpad-readiness.js` | Is this launchpad integration actually ready — pool, fees, mandates, oracle, disclosure, license? |
| `shaddai-revenue-airdrop/` | How does this revenue pool split, and what would a holder airdrop plan look like — paper only? |
| `shaddai-pump-rewards/` | Can already-received Pump.fun rewards route into a Troy mandate plan under the Laws — paper only? |
| `elixir-mandate-guard/` | Is this session-key mandate guard config safe — scoped, capped, expiring, revocable? |
| `elixir-points/` | What points accrued this epoch, and what would the Merkle distribution plan be — paper only? |
| `elixir-launch-curves/` | How would this bonding-curve graduation or LBP weight path behave — simulated, never launched? |
| `shaddai-lane-fee-compare.js` | How does the mandate-lane saving scale across trade sizes, and which proven pool is cheapest? |
| `shaddai-twap-window.js` | Is this TWAP window actually covered — anchored, gap-checked, and fresh — before its average is quoted? |
| `shaddai-code-presence.js` | Is code really deployed at these addresses on chain 99901, at the sizes that were verified? |
| `shaddai-freshness-grade.js` | What is the honest grade for this bundle of reads, and which read is closest to going stale? |
| `shaddai-funding-monitor.js` | What is funding doing, and is it fresh? |
| `shaddai-hook-checker.js` | Does this hook pass safety checks? |
| `shaddai-kill-switch.js` | Is the kill switch armed and latched correctly? |
| `shaddai-mandate-ticket.js` | Is this mandate ticket valid and unexpired? |
| `shaddai-vault-metrics.js` | What are the vault metrics, honestly labelled? |
| `shaddai-buyback-burn.js` | How does proven treasury revenue split across buyback-burn, liquidity, and hold inside impact gates? |
| `shaddai-creator-rewards-router.js` | How do proven creator rewards route across mandate desk, liquidity, buyback/burn, and hold — paper only? |
| `shaddai-holder-airdrop.js` | How is a duration-weighted holder airdrop allocated under anti-sybil floors and caps — paper only? |
| `shaddai-launch-liquidity.js` | What pool liquidity and lock plan does this launch raise imply? |
| `shaddai-launchpad-bridge.js` | How do launchpad and Troy pool economics compare for migration or dual-listing? |
| `shaddai-paper-league.js` | How do paper-desk results rank internally after drawdown penalties? (Internal only, not for publication.) |
| `shaddai-revenue-share.js` | How does proven platform revenue split across its buckets, exactly? |
| `shaddai-troy-bridge.js` | What is the Troy bridge verification status? (PROPOSAL — fail-closed until a live round-trip is proven.) |
| `elixir-receipt-ledger.js` | What has this agent actually proven? Hash-chained Mandate Passport receipts, counts-only reputation, Merkle proofs. |
| `elixir-receipt-emitters.js` | How do tool outputs become passport receipts without ever being upgraded past their evidence? |
| `build-passport-snapshot.js` | Regenerates the dashboard Mandate Passport snapshot from dated demo inputs, deterministically. |

## Live proof, not promises

The read-roundtrip verifier was run against live Elysium state at block 14794725 (2026-12-01):

- Oracle price — **proven**: HYPE spot read fresh, second reader in agreement.
- Price history / TWAP — **proven**: 3600s TWAP within 5 bps of the live oracle.
- Agent-lane pricing — **proven** as a config read: mandate fee 1500 pips vs public 3000 pips.
- Mandate account — **unknown, on purpose**: no mandate account exists onchain yet, so the tool refuses to claim the read instead of inventing one.

That last line is the point of this toolkit: a failed check reads `unknown`, never `safe`.

## Run the tests

```sh
node tools/shaddai-mandate-health.test.js     # 21 checks
node tools/shaddai-oracle-freshness.test.js   # 16 checks
node tools/shaddai-connection-proof.test.js   # 4 checks (offline; the tool itself is a live, read-only RPC check)
node tools/shaddai-read-roundtrip.test.js     # 20 checks
node tools/shaddai-lane-quote.test.js         # 13 checks
node tools/shaddai-builder-fee.test.js        # 14 checks
node tools/shaddai-mandate-risk.test.js       # 11 checks
node tools/shaddai-twap-planner.test.js       # 12 checks
node tools/shaddai-paper-sign.test.js         # 14 checks
node tools/shaddai-unsigned-tx.test.js        # 15 checks
node tools/shaddai-stream-guard.test.js       # 10 checks
node tools/shaddai-dynamic-fee.test.js        # 8 checks
node tools/shaddai-feed-monitor.test.js       # 8 checks
node tools/shaddai-hook-registry.test.js      # 10 checks
node tools/shaddai-lane-eligibility.test.js   # 10 checks
node tools/shaddai-alert-router.test.js       # 8 checks
node tools/shaddai-launcher-liquidity.test.js # 27 checks
node tools/shaddai-buyback-burn-planner.test.js # 21 checks
node tools/shaddai-buyback-burn.test.js       # 13 checks
node tools/shaddai-creator-rewards-router.test.js # 16 checks
node tools/shaddai-holder-airdrop.test.js     # 12 checks
node tools/shaddai-launch-liquidity.test.js   # 14 checks
node tools/shaddai-launchpad-bridge.test.js   # 15 checks
node tools/shaddai-launchpad-readiness.test.js # 19 checks
node tools/shaddai-paper-league.test.js       # 14 checks
node tools/shaddai-revenue-share.test.js      # 13 checks
node tools/shaddai-funding-monitor.test.js    # 17 checks
node tools/shaddai-hook-checker.test.js       # 16 checks
node tools/shaddai-kill-switch.test.js        # 16 checks
node tools/shaddai-mandate-ticket.test.js     # 19 checks
node tools/shaddai-vault-metrics.test.js      # 17 checks
node --test tools/shaddai-revenue-airdrop/test/*.test.js # 37 checks
node --test tools/shaddai-pump-rewards/test/*.test.js # 18 checks
python3 -m unittest discover -s tools/elixir-mandate-guard -p 'test_*.py' # 34 checks
node --test tools/elixir-points/test/*.test.js # 44 checks
node --test tools/elixir-launch-curves/test/*.test.js # 36 checks
node tools/shaddai-lane-fee-compare.test.js   # 15 checks
node tools/shaddai-twap-window.test.js        # 17 checks
node tools/shaddai-code-presence.test.js      # 17 checks
node tools/shaddai-freshness-grade.test.js    # 15 checks
node tools/shaddai-troy-bridge.test.js        # 33 checks
```

## Safety posture

- Read-only RPC surface: chain ID, code presence, calls, and logs — nothing that moves value.
- Paper readiness is paper only. There is no order path in this code.
- Staleness, deviation, caps, expiry, and revocation are all hard gates with named blockers, so a refusal always says why.
- Labels are earned, not claimed: `LIVE` requires a block anchor and a fresh timestamp, dated evidence is `SNAPSHOT`, and local computation over caller-supplied records is `SIM`.

## License

The tools in this directory are original Shaddai code under the MIT License (see `../LICENSE`). Troy protocol code is BSL 1.1 and is not included in this repository — Elixir integrates through documented interfaces and read surfaces only.
