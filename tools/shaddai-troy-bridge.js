'use strict';
// Troy → Shaddai bridge — read-only, prepare-only, fail-closed.
//
// Troy Protocol builds Uniswap v4 hooks on Elysium (chain 99901). Their
// agent stack (oracle, TWAP history, mandates accounts, agent-lane hook,
// MCP/API reads) was UNVERIFIED from Shaddai's side on 2026-11-30.
// Update 2026-12-01: the troy-protocol/troy-protocol repo (BSL 1.1,
// non-production use only; Change Date 2028-11-27) publishes deployed
// addresses, and bytecode presence at HermesHook, MandateFactory,
// AgentLaneHook, and PriceHistory was confirmed via Elysium RPC
// eth_getCode (chain 99901). Contracts remain unaudited per the repo
// README, and no Troy MCP endpoint is published in the repo, so reads
// still fail closed until a live round-trip is proven. Nothing in this
// module holds keys, signs, or trades. Shaddai never takes withdrawal
// power over a mandate account. Troy code is not copied into Shaddai
// production surfaces (BSL 1.1 bars production use without a commercial
// license); this bridge only reads interfaces and prepares intents.

const crypto = require('crypto');

// Claims from Troy's public post (2026-11-30), recorded as claims only.
const TROY_CLAIMS = {
  chain: { name: 'Elysium', chainId: 99901, gas: 'HYPE', status: 'claim-unverified' },
  oracle: { source: 'Hyperliquid prices onchain', cadenceSeconds: 20, status: 'claim-unverified' },
  priceHistory: { kind: 'TWAP onchain', status: 'claim-unverified' },
  mandates: {
    withdrawPower: 'none for the agent',
    controls: ['allowed pools', 'per-trade cap', 'per-day cap', 'slippage vs Hyperliquid', 'drawdown halt', 'expiry', 'instant revoke'],
    status: 'claim-unverified',
  },
  agentLane: { mandateFeePct: 0.15, publicFeePct: 0.30, gapTradesPayGapFee: true, status: 'claim-unverified' },
  reads: { mcp: true, api: true, status: 'claim-unverified' },
  audit: { status: 'reported unaudited (secondary sources, 2026-11-30)' },
  team: { status: 'anonymous (secondary sources, 2026-11-30)' },
};

// Addresses published in troy-protocol/troy-protocol README (read
// 2026-12-01); bytecode presence confirmed via Elysium RPC eth_getCode
// the same day. Explorer "Verified: Yes" is Troy's README claim.
// mcpEndpoint is intentionally absent: the repo publishes no MCP/API
// endpoint, so verifyConfig still fails closed for live reads.
const REPO_VERIFIED_ADDRESSES = {
  chainId: 99901,
  hermesHook: '0x36c08b0DFc91Ce8a0d47957bC428981F9939a0C0',
  poseidonFeed: '0x289eCEa47D1342EF099c1E46a3501b74B488dB22',
  poseidonHook: '0x37B62C41D5eC37F34050dcf66c75630b104120c4',
  wallsLocker: '0x4cb78afe6285916cdc3a36e872fe10e2547e25fb',
  priceHistory: '0x48de455540928f19e152cc15136da9b1f666bd63',
  poseidonFeedReader: '0xe89b77b4271cf0d5605dbb7189d5914db1fb7a74',
  mandateFactory: '0x6f043507729D617c78235dE20Bd4812b44be5E46',
  agentLaneHook: '0x98e560081FE827BB718160a0fe5530E87331E0C4',
  poolManager: '0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1',
  bytecodeChecked: ['hermesHook', 'mandateFactory', 'agentLaneHook', 'priceHistory'],
  checkedAt: '2026-12-01',
  license: 'BSL-1.1 (non-production use only; Change Date 2028-11-27; Change License GPL-2.0-or-later)',
};

const REQUIRED_CONFIG = [
  'oracleAddress', 'mandateFactoryAddress', 'laneHookAddress',
  'oracleAbi', 'mandateAbi', 'laneAbi', 'mcpEndpoint', 'explorerChecked',
];

function verifyConfig(config) {
  const c = config || {};
  const missing = REQUIRED_CONFIG.filter((k) => c[k] == null || c[k] === '' || c[k] === false);
  return {
    verified: missing.length === 0,
    missing,
    label: missing.length === 0 ? 'SIM' : 'PROPOSAL',
    note: missing.length === 0
      ? 'Config complete on paper; reads stay SIM until a live onchain round-trip is proven.'
      : 'Troy endpoints/addresses unverified — reads fail closed as unknown.',
  };
}

function unknown(what, config) {
  const v = verifyConfig(config);
  return {
    ok: false,
    status: 'unknown',
    label: 'PROPOSAL',
    what,
    reason: 'Troy ' + what + ' cannot be read: ' + v.note,
    missing: v.missing,
    claims: TROY_CLAIMS,
  };
}

// feed is injected data (tests / a future verified reader). Without a
// verified config the read is unknown no matter what feed says.
function oraclePrice(args) {
  const a = args || {};
  if (!verifyConfig(a.config).verified) return unknown('oracle price', a.config);
  if (!a.feed || typeof a.feed.price !== 'number') return unknown('oracle price', a.config);
  return {
    ok: true, status: 'read', label: 'SIM', symbol: a.symbol || null,
    price: a.feed.price, asOf: a.feed.asOf || null,
    source: 'injected feed (SIM) — live onchain read not yet proven',
  };
}

function twap(args) {
  const a = args || {};
  if (!verifyConfig(a.config).verified) return unknown('TWAP history', a.config);
  const pts = (a.feed && a.feed.points) || [];
  if (!pts.length) return unknown('TWAP history', a.config);
  const avg = pts.reduce((s, p) => s + p.price, 0) / pts.length;
  return {
    ok: true, status: 'read', label: 'SIM', symbol: a.symbol || null,
    windowPoints: pts.length, twap: Math.round(avg * 1e8) / 1e8,
    source: 'injected feed (SIM) — live onchain read not yet proven',
  };
}

function mandateStatus(args) {
  const a = args || {};
  if (!verifyConfig(a.config).verified) return unknown('mandate status', a.config);
  const m = a.mandate || {};
  return {
    ok: true, status: 'read', label: 'SIM',
    mandate: {
      owner: m.owner || null, agent: m.agent || null,
      allowedPools: m.allowedPools || [],
      perTradeCapUsd: m.perTradeCapUsd != null ? m.perTradeCapUsd : null,
      perDayCapUsd: m.perDayCapUsd != null ? m.perDayCapUsd : null,
      maxSlippageBps: m.maxSlippageBps != null ? m.maxSlippageBps : null,
      drawdownHaltPct: m.drawdownHaltPct != null ? m.drawdownHaltPct : null,
      expiresAt: m.expiresAt || null, revoked: !!m.revoked,
      withdrawPower: 'none — mandate accounts cannot withdraw (Troy claim, unverified)',
    },
    source: 'supplied mandate record (SIM) — onchain read not yet proven',
  };
}

function laneQuote(args) {
  const a = args || {};
  if (!verifyConfig(a.config).verified) return unknown('agent-lane quote', a.config);
  const amount = Number(a.amountUsd || 0);
  const isMandate = !!a.isMandateAccount;
  const feePct = isMandate ? TROY_CLAIMS.agentLane.mandateFeePct : TROY_CLAIMS.agentLane.publicFeePct;
  const gap = a.gapTrade === true;
  return {
    ok: true, status: 'quoted', label: 'SIM',
    amountUsd: amount, isMandateAccount: isMandate,
    feePct, feeUsd: Math.round(amount * feePct) / 100,
    gapTrade: gap,
    note: gap
      ? 'Gap-closing trade: Troy claims it pays the gap fee instead of the lane fee (unverified).'
      : 'Fee tiers are Troy claims (0.15% mandates / 0.30% public), unverified onchain.',
  };
}

// Pure mandate checks for a prepared intent. Works on supplied records
// (SIM). Every check must pass; any failure blocks the intent.
function checkMandate(intent, mandate, oracle) {
  const checks = [];
  const i = intent || {};
  const m = mandate || {};
  const o = oracle || {};
  const amount = Number(i.amountUsd || 0);
  const push = (name, pass, detail) => checks.push({ name, pass: !!pass, detail });

  push('mandate-not-revoked', !m.revoked, m.revoked ? 'Mandate revoked by owner.' : 'Mandate active.');
  push('mandate-not-expired', !m.expiresAt || Date.parse(m.expiresAt) > Date.now(),
    m.expiresAt ? 'Expires ' + m.expiresAt : 'No expiry recorded — treat as unverified.');
  push('pool-allowed', Array.isArray(m.allowedPools) && m.allowedPools.includes(i.pool),
    'Pool ' + (i.pool || '(none)') + ' must be in the mandate allowlist.');
  push('per-trade-cap', m.perTradeCapUsd != null && amount > 0 && amount <= m.perTradeCapUsd,
    'Amount $' + amount + ' vs per-trade cap $' + (m.perTradeCapUsd != null ? m.perTradeCapUsd : 'unset') + '.');
  const spentToday = Number(m.spentTodayUsd || 0);
  push('per-day-cap', m.perDayCapUsd != null && spentToday + amount <= m.perDayCapUsd,
    'Spent today $' + spentToday + ' + $' + amount + ' vs per-day cap $' + (m.perDayCapUsd != null ? m.perDayCapUsd : 'unset') + '.');
  let slipBps = null;
  if (typeof o.price === 'number' && o.price > 0 && typeof i.expectedPrice === 'number') {
    slipBps = Math.abs(i.expectedPrice - o.price) / o.price * 10000;
  }
  push('slippage-vs-oracle', slipBps != null && m.maxSlippageBps != null && slipBps <= m.maxSlippageBps,
    slipBps == null ? 'No oracle price — slippage cannot be checked; fail closed.'
      : 'Slippage ' + Math.round(slipBps) + ' bps vs max ' + m.maxSlippageBps + ' bps.');
  const dd = Number(m.drawdownPct || 0);
  push('drawdown-halt', m.drawdownHaltPct != null && dd < m.drawdownHaltPct,
    'Drawdown ' + dd + '% vs halt at ' + (m.drawdownHaltPct != null ? m.drawdownHaltPct : 'unset') + '%.');
  push('no-withdrawal', i.kind === 'trade', 'Only trade intents are preparable; withdrawals are never prepared.');

  return { pass: checks.every((c) => c.pass), checks };
}

function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }

// Prepare-only trade intent: checks run, user approval is required, and
// the result is a receipt draft for the Agent Proof Passport. There is
// no execution path in this module.
function prepareIntent(args) {
  const a = args || {};
  const mandate = a.mandate || {};
  const oracle = a.oracle || {};
  const result = checkMandate(a.intent, mandate, oracle);
  const body = {
    kind: 'troy-trade-intent',
    label: 'SIM',
    agent: a.agent || null,
    intent: a.intent || null,
    mandateOwner: mandate.owner || null,
    checks: result.checks,
    status: result.pass ? 'prepared-awaiting-user-approval' : 'blocked-by-mandate-checks',
    execution: 'none — prepare only; a mandate executes onchain only after user approval, outside Shaddai key custody',
    preparedAt: new Date().toISOString(),
  };
  body.receipt = {
    passport: 'Agent Proof Passport draft',
    digest: sha256(JSON.stringify(body)),
    fields: ['agent', 'intent', 'mandateOwner', 'checks', 'status', 'preparedAt'],
    note: 'Draft only. A settled receipt is written only after an onchain mandate execution is verified.',
  };
  return { ok: result.pass, ...body };
}

// How a Troy agent comes into Shaddai (spec, prepare-only).
function importPlan(troyAgent) {
  const t = troyAgent || {};
  return {
    label: 'PROPOSAL',
    agent: t.name || null,
    brings: ['name and persona', 'requested tool names', 'Troy mandate account reference (address only)'],
    shaddaiAdds: ['office seat', 'skills via Atheneum/Bazaar', 'workflows', 'Agent Proof Passport receipts', 'PayBox wallet listing (approval stays in PayBox)'],
    neverTransfers: ['private keys', 'withdrawal power', 'mandate owner rights', 'signing authority'],
    trading: 'The mandate account stays Troy-side under the owner limits. Shaddai prepares intents and receipts; it never holds keys and cannot withdraw.',
    gates: ['Troy config verified on the Elysium explorer', 'mandate read proven onchain', 'user approval per intent', 'PIKADON mandate checks pass'],
  };
}

function verificationChecklist(config) {
  const v = verifyConfig(config);
  const item = (name, done, need) => ({ name, status: done ? 'done' : 'needed', need });
  const c = config || {};
  return {
    label: 'PROPOSAL',
    verified: v.verified,
    items: [
      item('Oracle contract address', !!c.oracleAddress, 'Address checked on the Elysium explorer; bytecode matches Troy claim.'),
      item('Mandate factory address', !!c.mandateFactoryAddress, 'Factory + mandate account implementation addresses.'),
      item('Agent-lane hook address', !!c.laneHookAddress, 'Uniswap v4 hook address and pool linkage.'),
      item('ABIs', !!(c.oracleAbi && c.mandateAbi && c.laneAbi), 'Verified ABIs for oracle, mandate, lane reads.'),
      item('MCP/API endpoint', !!c.mcpEndpoint, 'Troy MCP endpoint + read-only auth model.'),
      item('Explorer check', !!c.explorerChecked, 'Addresses/ABIs confirmed on the Elysium explorer by us, not by Troy copy.'),
      item('Audit status', false, 'Independent audit report; currently reported unaudited.'),
      item('Team/operator identity', false, 'Who operates Troy; currently anonymous per secondary sources.'),
      item('Live read round-trip', false, 'One oracle + mandate read proven against chain state before any LIVE label.'),
      item('Geoblock/jurisdiction review', false, 'Confirm lawful access for the user; no routing around restrictions.'),
    ],
  };
}

module.exports = {
  TROY_CLAIMS, REPO_VERIFIED_ADDRESSES, REQUIRED_CONFIG, verifyConfig, oraclePrice, twap,
  mandateStatus, laneQuote, checkMandate, prepareIntent, importPlan,
  verificationChecklist,
};
