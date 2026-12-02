# Elixir — what we're building

**Know before you trade.** Elixir is Shaddai's agent-mandate layer for the Troy protocol on Elysium: prove the price, prove the mandate, prepare the unsigned transaction, let the user sign in their own wallet. One brain, two wallets, no custody — Shaddai thinks, PayBox spends on Solana, Elixir is the Elysium hands.

- Tools index: [tools/README.md](tools/README.md)
- Dashboard: [dashboard/](dashboard/)
- Interface map: [docs/INTERFACE-MAP.md](docs/INTERFACE-MAP.md)
- Pattern catalog: [docs/PATTERNS.md](docs/PATTERNS.md)
- License/safety: [docs/LICENSE-SAFETY.md](docs/LICENSE-SAFETY.md)

**Today:** LIVE reads proven (oracle/TWAP/lane config, block 14794725; write-ABI selectors in live bytecode, block 15391964). SIM paper-then-sign built: unsigned `create()` → `setPool` → `swap`, agent leash, brakes, stream guard, sister register+initialize, Mandate Passport, seat pricing. PROPOSAL: first signed mandate, sister seeding, HyperCore live path, TG bot. Mandate account stays UNKNOWN until one exists onchain.

**Pricing:** free proof seat ($0 if you never sign); pay on click — $5 create, $8 sister, $3 alert, $15 hours pack; optional $40/mo after a live mandate with volume. No Troy gap skim, no pad coin.

Recount (2026-12-02): 843 checks, 0 failed. Try it: `node tools/examples.js`

Built by Shaddai. Elixir code is MIT; Troy upstream code remains under its BSL 1.1 terms and is not included here — Elixir integrates through documented interfaces only.
