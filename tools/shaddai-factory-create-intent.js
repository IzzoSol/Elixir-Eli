'use strict';
// Shaddai MandateFactory create-intent preparer for Troy/Elysium.
//
// Original Shaddai code. Paper-then-sign only: this module prepares an
// unsigned create transaction for the user's wallet. It holds no keys,
// signs nothing, and broadcasts nothing. The factory create() ABI was
// verified 2026-12-02 (interface signature + selector present in live
// bytecode, block 15391964), so create calldata is encoded for wallet
// review; setAgent/setLimits/setPool stay paper until the created
// account exists onchain and AccountCreated is observed.

const { buildCreateTx, VERIFIED_ABI } = require('./shaddai-unsigned-tx.js');

const CHAIN_ID = 99901;
const MANDATE_FACTORY = '0x6f043507729D617c78235dE20Bd4812b44be5E46';
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isAddress(value) {
  return typeof value === 'string' && ADDRESS_RE.test(value) && !/^0x0+$/.test(value);
}

function parseTime(value) {
  if (typeof value !== 'string' || value.length === 0) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function finding(name, pass, detail) {
  return { name, pass: !!pass, detail };
}

function usd1e6(value) {
  return isFiniteNumber(value) && value >= 0 ? String(Math.round(value * 1e6)) : null;
}

function prepareFactoryCreateIntent(args) {
  const a = args || {};
  const mandate = a.mandate || {};
  const nowParsed = parseTime(a.now);
  const now = nowParsed != null ? nowParsed : Date.now();
  const findings = [];

  findings.push(finding('now-known', a.now === undefined || nowParsed != null,
    a.now === undefined || nowParsed != null ? 'Evaluation time known.' : 'Evaluation time unparseable; fail closed.'));
  findings.push(finding('owner-address', isAddress(mandate.owner),
    isAddress(mandate.owner) ? 'Owner is a non-zero EVM address.' : 'Owner must be a non-zero EVM address for a factory intent; fail closed.'));
  findings.push(finding('agent-address', isAddress(mandate.agent),
    isAddress(mandate.agent) ? 'Agent is a non-zero EVM address.' : 'Agent must be a non-zero EVM address for a factory intent; fail closed.'));
  findings.push(finding('owner-agent-distinct',
    isAddress(mandate.owner) && isAddress(mandate.agent)
      && mandate.owner.toLowerCase() !== mandate.agent.toLowerCase(),
    'Owner and agent must be distinct addresses.'));
  const poolsValid = Array.isArray(mandate.allowedPools) && mandate.allowedPools.length > 0
    && mandate.allowedPools.every((p) => typeof p === 'string' && p.length > 0);
  findings.push(finding('pool-allowlist-present', poolsValid,
    poolsValid ? 'Allowed pools: ' + mandate.allowedPools.join(', ') + '.' : 'Allowed-pool list missing, empty, or malformed; fail closed.'));
  findings.push(finding('per-trade-cap-set', isFiniteNumber(mandate.perTradeCapUsd) && mandate.perTradeCapUsd > 0,
    isFiniteNumber(mandate.perTradeCapUsd) ? 'Per-trade cap $' + mandate.perTradeCapUsd + '.' : 'Per-trade cap missing; fail closed.'));
  findings.push(finding('per-day-cap-set', isFiniteNumber(mandate.perDayCapUsd) && mandate.perDayCapUsd > 0,
    isFiniteNumber(mandate.perDayCapUsd) ? 'Per-day cap $' + mandate.perDayCapUsd + '.' : 'Per-day cap missing; fail closed.'));
  findings.push(finding('cap-order-consistent',
    isFiniteNumber(mandate.perTradeCapUsd) && isFiniteNumber(mandate.perDayCapUsd)
      && mandate.perDayCapUsd >= mandate.perTradeCapUsd,
    'Per-day cap must be greater than or equal to per-trade cap.'));
  findings.push(finding('slippage-limit-set',
    Number.isInteger(mandate.maxSlippageBps) && mandate.maxSlippageBps >= 0 && mandate.maxSlippageBps <= 10000,
    Number.isInteger(mandate.maxSlippageBps) ? 'Max slippage ' + mandate.maxSlippageBps + ' bps.' : 'Slippage limit must be an integer bps value; fail closed.'));
  findings.push(finding('drawdown-halt-set',
    isFiniteNumber(mandate.drawdownHaltPct) && mandate.drawdownHaltPct > 0 && mandate.drawdownHaltPct <= 100,
    isFiniteNumber(mandate.drawdownHaltPct) ? 'Drawdown halt at ' + mandate.drawdownHaltPct + '%.' : 'Drawdown halt missing; fail closed.'));
  const cooldownValid = mandate.cooldownSeconds === undefined
    || (Number.isInteger(mandate.cooldownSeconds) && mandate.cooldownSeconds >= 0);
  findings.push(finding('cooldown-known', cooldownValid,
    cooldownValid ? 'Cooldown known.' : 'Cooldown must be a non-negative integer when supplied; fail closed.'));
  const expiresAt = parseTime(mandate.expiresAt);
  findings.push(finding('expiry-known-and-future', expiresAt != null && expiresAt > now,
    expiresAt == null ? 'Expiry missing or invalid; fail closed.' : 'Expires ' + mandate.expiresAt + '.'));
  const existingKnown = a.existingAccount === undefined || a.existingAccount === null || isAddress(a.existingAccount);
  findings.push(finding('existing-account-state-known', existingKnown,
    existingKnown ? 'Existing-account state known.' : 'Existing account supplied but malformed; fail closed.'));
  findings.push(finding('no-existing-account', existingKnown && !isAddress(a.existingAccount),
    isAddress(a.existingAccount)
      ? 'A mandate account already exists; grade it with health/risk instead of preparing a create intent.'
      : 'No existing mandate account supplied; create intent is the missing step.'));

  const inputBlockers = findings.filter((f) => !f.pass).map((f) => f.name);
  const schemaReady = inputBlockers.length === 0;
  const createTx = schemaReady ? buildCreateTx({ owner: mandate.owner }) : null;
  const blockers = schemaReady ? createTx.blockers : inputBlockers;
  const intent = schemaReady ? {
    kind: 'mandate-factory-create',
    chainId: CHAIN_ID,
    to: MANDATE_FACTORY,
    value: createTx.tx.value,
    method: createTx.tx.method,
    calldata: createTx.tx.calldata,
    signable: true,
    signing: 'user-wallet-only',
    params: {
      owner: mandate.owner,
      agent: mandate.agent,
      allowedPools: [...mandate.allowedPools],
      limits: {
        maxTradeUsd1e6: usd1e6(mandate.perTradeCapUsd),
        maxDailyUsd1e6: usd1e6(mandate.perDayCapUsd),
        maxSlippageBps: mandate.maxSlippageBps,
        maxDrawdownBps: Math.round(mandate.drawdownHaltPct * 100),
        cooldownSeconds: mandate.cooldownSeconds === undefined ? 0 : mandate.cooldownSeconds,
        expiry: Math.floor(expiresAt / 1000),
      },
      limitsMapping: 'verified Limits tuple (uint64,uint64,uint16,uint16,uint32,uint40) for setLimits after create',
    },
    setupNext: createTx.setupNext,
    postSignReads: ['isAccount(address)', 'accountsOf(address)', 'owner()', 'agent()', 'limits()', 'dailyUsedUsd()'],
    nextStep: 'User signs create() in their wallet; after AccountCreated is observed, prepare setAgent/setLimits/setPool unsigned txs and grade the account with mandate health/risk.',
  } : null;

  return {
    ok: schemaReady,
    status: schemaReady ? 'unsigned-create-tx-prepared' : 'intent-blocked',
    label: 'SIM',
    execution: 'none — unsigned create transaction prepared for wallet review; no keys, no signing, no broadcast',
    signable: schemaReady,
    intent,
    findings,
    blockers,
    abi: VERIFIED_ABI,
    checkedAt: new Date(now).toISOString(),
  };
}

module.exports = { prepareFactoryCreateIntent, CHAIN_ID, MANDATE_FACTORY };
