'use strict';
// Shaddai sister-pool unsigned intent helper for Troy/Elysium.
//
// Original Shaddai code. Paper-then-sign only: launcher-liquidity can
// plan depth on paper; this helper turns a paper-ready plan plus
// verified PoolKeys into unsigned Hermes register + PoolManager
// initialize transactions for the user's wallet. It does not create
// pools, add liquidity, sign, or broadcast. Register/initialize ABIs
// were verified 2026-12-02 (interface signatures + selectors in live
// bytecode, block 15391964); liquidity seeding stays schema-only
// until a PositionManager surface is verified. Hermes is used as-is,
// never forked or replaced. No coin factory is built here.

const { buildSisterTxs, VERIFIED_ABI } = require('./shaddai-unsigned-tx.js');

const CHAIN_ID = 99901;
const POOL_MANAGER = '0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1';
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isAddress(value) {
  return typeof value === 'string' && ADDRESS_RE.test(value) && !/^0x0+$/.test(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function finding(name, pass, detail) {
  return { name, pass: !!pass, detail };
}

function prepareSisterPoolIntent(args) {
  const a = args || {};
  const planOutput = a.plan || {};
  const plan = planOutput.plan || {};
  const sister = a.sister || {};
  const findings = [];

  const planReady = planOutput.ok === true && planOutput.status === 'paper-ready' && !!planOutput.plan;
  findings.push(finding('launcher-plan-paper-ready', planReady,
    planReady ? 'Launcher liquidity plan is paper-ready.' : 'Launcher liquidity plan is not paper-ready; fail closed.'));
  const sourcePoolId = isNonEmptyString(plan.poolId) ? plan.poolId : planOutput.poolId;
  findings.push(finding('source-pool-known', isNonEmptyString(sourcePoolId),
    isNonEmptyString(sourcePoolId) ? 'Source pool: ' + sourcePoolId + '.' : 'Source pool id missing; fail closed.'));
  findings.push(finding('sister-pool-id-present', isNonEmptyString(sister.sisterPoolId),
    isNonEmptyString(sister.sisterPoolId) ? 'Sister pool: ' + sister.sisterPoolId + '.' : 'Sister pool id missing; fail closed.'));
  findings.push(finding('sister-pool-distinct',
    isNonEmptyString(sourcePoolId) && isNonEmptyString(sister.sisterPoolId) && sister.sisterPoolId !== sourcePoolId,
    'Sister pool must be distinct from the source pool.'));
  findings.push(finding('token0-address', isAddress(sister.token0),
    isAddress(sister.token0) ? 'Token0 address known.' : 'Token0 must be a non-zero EVM address; fail closed.'));
  findings.push(finding('token1-address', isAddress(sister.token1),
    isAddress(sister.token1) ? 'Token1 address known.' : 'Token1 must be a non-zero EVM address; fail closed.'));
  findings.push(finding('tokens-distinct',
    isAddress(sister.token0) && isAddress(sister.token1)
      && sister.token0.toLowerCase() !== sister.token1.toLowerCase(),
    'Sister pool tokens must be distinct.'));
  const hookKnown = sister.hook === undefined || sister.hook === null || isAddress(sister.hook);
  findings.push(finding('hook-state-known', hookKnown,
    hookKnown ? 'Hook state known.' : 'Hook supplied but malformed; fail closed.'));
  const feeKnown = sister.feePips === undefined
    || (Number.isInteger(sister.feePips) && sister.feePips >= 0 && sister.feePips <= 1000000);
  findings.push(finding('fee-pips-known', feeKnown,
    feeKnown ? 'Fee pips known or intentionally unset.' : 'Fee pips must be an integer within 0..1000000; fail closed.'));
  findings.push(finding('capital-known', isFiniteNumber(plan.capitalUsd) && plan.capitalUsd > 0,
    isFiniteNumber(plan.capitalUsd) ? 'Planned capital $' + plan.capitalUsd + '.' : 'Planned capital missing; fail closed.'));

  const inputBlockers = findings.filter((f) => !f.pass).map((f) => f.name);
  const schemaReady = inputBlockers.length === 0;
  const sisterTxs = schemaReady ? buildSisterTxs({
    sisterKey: sister.sisterKey,
    mainKey: sister.mainKey,
    quoteIs0: sister.quoteIs0,
    mainLive: sister.mainLive,
    mainHookApproved: sister.mainHookApproved,
    sisterRegistered: sister.sisterRegistered,
    sisterInitialized: sister.sisterInitialized,
    mainSqrtPriceX96: sister.mainSqrtPriceX96,
  }) : null;
  const blockers = schemaReady ? sisterTxs.blockers : inputBlockers;
  const intent = schemaReady ? {
    kind: 'open-sister-pool',
    chainId: CHAIN_ID,
    to: sisterTxs.txs ? sisterTxs.txs[0].to : null,
    targetCandidates: [
      { name: 'HermesHook', address: '0x36c08b0DFc91Ce8a0d47957bC428981F9939a0C0', bytecodeChecked: true },
      { name: 'Uniswap v4 PoolManager', address: POOL_MANAGER, bytecodeChecked: true },
    ],
    value: '0',
    method: sisterTxs.txs ? sisterTxs.txs[0].method : null,
    calldata: sisterTxs.txs ? sisterTxs.txs[0].calldata : null,
    txs: sisterTxs.txs || null,
    signable: sisterTxs.signable === true,
    signing: 'user-wallet-only',
    params: {
      sourcePoolId,
      sisterPoolId: sister.sisterPoolId,
      token0: sister.token0,
      token1: sister.token1,
      hook: isAddress(sister.hook) ? sister.hook : null,
      feePips: sister.feePips === undefined ? null : sister.feePips,
      capitalUsd: plan.capitalUsd,
      rangeMode: plan.rangeMode || null,
      rangeLowerPrice: plan.rangeLowerPrice === undefined ? null : plan.rangeLowerPrice,
      rangeUpperPrice: plan.rangeUpperPrice === undefined ? null : plan.rangeUpperPrice,
      horizonDays: plan.horizonDays === undefined ? null : plan.horizonDays,
      sisterPoolIdOnchain: sisterTxs.sisterPoolId,
      mainPoolIdOnchain: sisterTxs.mainPoolId,
    },
    seed: sisterTxs.seed,
    nextStep: 'User signs register + initialize in their wallet, then seeds liquidity from their wallet; Hermes is used as-is.',
  } : null;

  return {
    ok: schemaReady && sisterTxs.ok === true,
    status: schemaReady ? sisterTxs.status : 'intent-blocked',
    label: 'SIM',
    execution: 'none — unsigned sister-pool transactions prepared for wallet review; no pool creation, no signing, no broadcast',
    signable: schemaReady && sisterTxs.signable === true,
    intent,
    findings,
    blockers,
    abi: VERIFIED_ABI,
    checkedAt: isNonEmptyString(planOutput.checkedAt) ? planOutput.checkedAt : new Date().toISOString(),
  };
}

module.exports = { prepareSisterPoolIntent, CHAIN_ID, POOL_MANAGER };
