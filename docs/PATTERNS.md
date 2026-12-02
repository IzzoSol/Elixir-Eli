# Pattern catalog — studied, remade as originals

Elixir studies open-source hook/agent patterns and remakes the useful
capability as original Shaddai code. Exact code is taken only where a
license clearly permits it; restricted or unlicensed capability is
remade feature-for-feature. Troy production source (BSL 1.1) is a
read-only reference — Elixir calls live Troy contracts through
documented interfaces and merges no Troy source.

| Pattern source | License verdict (checked 2026-12-02) | What Elixir took, as originals |
| --- | --- | --- |
| Agent session-scope enforcement (human-signed target/selector/cap/recipient/expiry, violations named at settlement) | MIT (hook); demo repo has no license file — pattern only | `shaddai-agent-leash.js`: scope grading with TARGET/SELECTOR/PER_TX/RECIPIENT/EXPIRY/WITHDRAW violations; agent can swap, never withdraw |
| Hook safety patterns (circuit-breaker, drawdown-cap, oracle-band, agent-budget, stream halts) | Apache-2.0 | `shaddai-brakes.js` + `shaddai-stream-guard.js`: fail-closed halt grading; stale oracle/TWAP emits nothing |
| TWAMM time-sliced orders | No license file at repo root — pattern only | `shaddai-twap-planner.js` + stream guard: scheduled slices, no catch-up bursts, cooldown after halts |
| Uniswap AI developer skills (v4 security foundations, swap planning, viem-style unsigned tx writing) | MIT | Unsigned-tx discipline in `shaddai-unsigned-tx.js`: verified selectors, exact amounts, deadline checks, wallet-review JSON |
| Bounded hook fees conserved to the wei | README claims MIT, no license file — pattern only | `shaddai-seat-pricing.js` (honest click-fee constant) + `shaddai-lp-drip-planner.js` (exact conservation, remainder to LPs) |
| Buyback/autocompound pot + LP fee donation | BSL 1.1 — pattern only | LP drip planner for Hermes sister pools; Hermes itself is used as-is, never forked or replaced |
| Uniswap v4 core/periphery (PoolKey, PoolManager initialize, PositionManager patterns) | Core: BUSL + MIT license files; periphery: MIT | PoolKey encoding + `initialize` signature from the MIT interface surface; PositionManager seeding stays blocked until an Elysium deployment is verified |

## License line

- Elixir's own code is MIT (see `../LICENSE`).
- Troy protocol code is BSL 1.1 and is not included in this repository.
- Interfaces are used to call live contracts; production hook code is never copied or redeployed from a fork.
