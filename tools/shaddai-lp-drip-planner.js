'use strict';
// Shaddai LP drip planner — original sister-pool profit split planning.
//
// Patterns studied: bounded hook fees conserved to the wei, and
// buyback/autocompound pots that split captured value between LPs,
// protocol, and traders. Remade here as paper planning for Hermes
// sister pools: given a captured profit amount and a bps split, the
// plan conserves the total exactly (integer remainder goes to LPs),
// every share is bounded by a stated cap, and nothing is claimed as
// live yield. No keys, no signing, no broadcast.

const MAX_TOTAL_BPS = 10000;

function toBigInt(value) {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isInteger(value)) return BigInt(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return BigInt(value.trim());
  return null;
}

function planLpDrip(args) {
  const a = args || {};
  const blockers = [];
  const profit = toBigInt(a.profitWei);
  if (profit === null || profit < 0n) blockers.push('profit-known');
  const split = a.splitBps || {};
  const parts = ['lp', 'troy', 'cashback'];
  let totalBps = 0;
  for (const p of parts) {
    if (!Number.isInteger(split[p]) || split[p] < 0 || split[p] > MAX_TOTAL_BPS) blockers.push('split-' + p + '-known');
    else totalBps += split[p];
  }
  if (blockers.length === 0 && totalBps !== MAX_TOTAL_BPS) blockers.push('split-conserves-10000bps');
  const caps = a.capsBps || {};
  for (const p of parts) {
    if (caps[p] !== undefined && Number.isInteger(split[p]) && split[p] > caps[p]) blockers.push('cap-' + p);
  }

  let plan = null;
  if (blockers.length === 0) {
    const troy = (profit * BigInt(split.troy)) / 10000n;
    const cashback = (profit * BigInt(split.cashback)) / 10000n;
    const lp = profit - troy - cashback; // remainder to LPs: conserved to the wei
    plan = {
      profitWei: profit.toString(),
      lpWei: lp.toString(),
      troyWei: troy.toString(),
      cashbackWei: cashback.toString(),
      conserved: lp + troy + cashback === profit,
      splitBps: { lp: split.lp, troy: split.troy, cashback: split.cashback },
      note: 'Paper split plan only; Hermes settles the live drip onchain. No yield is promised.',
    };
  }

  return {
    ok: blockers.length === 0,
    status: blockers.length === 0 ? 'lp-drip-plan-prepared' : 'lp-drip-plan-blocked',
    label: 'SIM',
    execution: 'none — paper split planning only; no keys, no signing, no broadcast',
    plan,
    blockers,
  };
}

module.exports = { planLpDrip, MAX_TOTAL_BPS };
