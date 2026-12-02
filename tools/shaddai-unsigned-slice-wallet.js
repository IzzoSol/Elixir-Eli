'use strict';
// Shaddai unsigned TWAP slice -> wallet intent preparer.
//
// Original Shaddai code. Paper-then-sign only: the TWAP planner can
// quote a slice schedule; this module turns each slice into an
// unsigned wallet intent draft plus verified read preflights. It does
// not sign, route, swap, or broadcast. Poseidon read calls use the
// verified read surface from the round-trip verifier. The mandate
// swap ABI and v4 PoolKey encoding were verified 2026-12-02, so swap
// calldata is encoded only when a mandate account exists onchain,
// the brakes are clear (fresh oracle/TWAP, in band, under drawdown
// and budget caps), and exact swap amounts are supplied. Stale
// oracle/TWAP emits nothing signable.

const { encodeCall } = require('./shaddai-read-roundtrip.js');
const { buildSwapTx, VERIFIED_ABI } = require('./shaddai-unsigned-tx.js');
const { evaluateBrakes } = require('./shaddai-brakes.js');

const CHAIN_ID = 99901;
const ADDRESSES = {
  hermesHook: '0x36c08b0DFc91Ce8a0d47957bC428981F9939a0C0',
  poseidonFeed: '0x289eCEa47D1342EF099c1E46a3501b74B488dB22',
  poseidonHook: '0x37B62C41D5eC37F34050dcf66c75630b104120c4',
  priceHistory: '0x48de455540928f19e152cc15136da9b1f666bd63',
  poolManager: '0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1',
};
const BYTES32_RE = /^0x[0-9a-fA-F]{64}$/;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function finding(name, pass, detail) {
  return { name, pass: !!pass, detail };
}

function readCall(to, signature, args) {
  return { kind: 'eth_call', chainId: CHAIN_ID, to, signature, data: encodeCall(signature, args), signable: false };
}

function prepareUnsignedSlices(args) {
  const a = args || {};
  const plan = a.plan || {};
  const mandate = a.mandate || {};
  const route = a.route || {};
  const findings = [];

  const planReady = plan.ok === true && plan.status === 'twap-plan-prepared' && Array.isArray(plan.schedule) && plan.schedule.length > 0;
  findings.push(finding('twap-plan-prepared', planReady,
    planReady ? 'TWAP slice schedule prepared.' : 'TWAP plan is not prepared; fail closed.'));
  findings.push(finding('pool-id-present', isNonEmptyString(route.poolId),
    isNonEmptyString(route.poolId) ? 'Pool: ' + route.poolId + '.' : 'Pool id missing; fail closed.'));
  findings.push(finding('pool-allowed',
    Array.isArray(mandate.allowedPools) && mandate.allowedPools.includes(route.poolId),
    'Slice pool must be in the mandate allowlist.'));
  const totalUsd = isFiniteNumber(a.totalUsd) ? a.totalUsd
    : planReady ? plan.schedule.reduce((sum, s) => sum + (isFiniteNumber(s.usd) ? s.usd : 0), 0) : null;
  findings.push(finding('total-known', isFiniteNumber(totalUsd) && totalUsd > 0,
    isFiniteNumber(totalUsd) ? 'Total slice value $' + Math.round(totalUsd * 1e6) / 1e6 + '.' : 'Total slice value unknown; fail closed.'));
  findings.push(finding('within-per-trade-cap',
    isFiniteNumber(totalUsd) && isFiniteNumber(mandate.perTradeCapUsd) && totalUsd <= mandate.perTradeCapUsd,
    'Total sliced value must not exceed the per-trade cap.'));
  findings.push(finding('within-per-day-cap',
    isFiniteNumber(totalUsd) && isFiniteNumber(mandate.perDayCapUsd) && isFiniteNumber(mandate.spentTodayUsd)
      && mandate.spentTodayUsd + totalUsd <= mandate.perDayCapUsd,
    'Spent today plus sliced value must not exceed the per-day cap.'));
  const hookKnown = route.hook === 'hermes' || route.hook === 'poseidon';
  findings.push(finding('hook-known', hookKnown,
    hookKnown ? 'Hook route: ' + route.hook + '.' : 'Hook route must be hermes or poseidon; fail closed.'));
  const assetKnown = Number.isInteger(route.assetId) && route.assetId >= 0;
  findings.push(finding('asset-id-known', assetKnown,
    assetKnown ? 'Oracle asset id ' + route.assetId + '.' : 'Oracle asset id missing; read preflight cannot be encoded.'));
  const feedKnown = route.feedId === undefined || (typeof route.feedId === 'string' && BYTES32_RE.test(route.feedId));
  findings.push(finding('feed-id-known', feedKnown,
    feedKnown ? 'TWAP feed id known or intentionally unset.' : 'Feed id malformed; fail closed.'));
  const windowKnown = route.twapWindowSeconds === undefined
    || (Number.isInteger(route.twapWindowSeconds) && route.twapWindowSeconds > 0);
  findings.push(finding('twap-window-known', windowKnown,
    windowKnown ? 'TWAP window known or intentionally unset.' : 'TWAP window must be a positive integer; fail closed.'));

  const swap = a.swap || {};
  const brakes = evaluateBrakes({
    nowSeconds: a.nowSeconds,
    killSwitchEngaged: a.killSwitchEngaged,
    mandate: {
      halted: mandate.halted, paused: mandate.paused, revoked: mandate.revoked,
      expiresAtSeconds: mandate.expiresAtSeconds,
      accountValueUsd: mandate.accountValueUsd, highWaterUsd: mandate.highWaterUsd,
      maxDrawdownBps: mandate.maxDrawdownBps,
      perTradeCapUsd: mandate.perTradeCapUsd, perDayCapUsd: mandate.perDayCapUsd,
      dailyUsedUsd: mandate.spentTodayUsd,
    },
    oracle: a.oracle,
    twap: a.twap,
    maxBandBps: a.maxBandBps,
    sliceUsd: totalUsd,
  });
  findings.push(finding('brakes-clear', brakes.clear,
    brakes.clear ? 'Brakes clear: fresh oracle/TWAP, in band, under caps.' : 'Brakes tripped: ' + brakes.blockers.join(', ') + '; emit nothing signable.'));
  findings.push(finding('mandate-account-exists', mandate.accountExists === true && typeof mandate.account === 'string',
    mandate.accountExists === true ? 'Mandate account exists onchain.' : 'Mandate account unknown; stop at paper until one exists onchain.'));
  findings.push(finding('swap-amounts-known',
    typeof swap.zeroForOne === 'boolean' && swap.amountIn !== undefined && swap.minOut !== undefined && swap.deadline !== undefined,
    'Exact swap amounts (zeroForOne, amountIn, minOut, deadline) must be supplied; USD slices alone cannot encode a swap.'));
  findings.push(finding('pool-key-known', !!route.key && typeof route.key === 'object',
    route.key ? 'PoolKey supplied.' : 'PoolKey missing; swap calldata cannot be encoded.'));

  const inputBlockers = findings.filter((f) => !f.pass).map((f) => f.name);
  const schemaReady = planReady && isNonEmptyString(route.poolId)
    && Array.isArray(mandate.allowedPools) && mandate.allowedPools.includes(route.poolId)
    && isFiniteNumber(totalUsd) && totalUsd > 0
    && isFiniteNumber(mandate.perTradeCapUsd) && totalUsd <= mandate.perTradeCapUsd
    && isFiniteNumber(mandate.perDayCapUsd) && isFiniteNumber(mandate.spentTodayUsd)
    && mandate.spentTodayUsd + totalUsd <= mandate.perDayCapUsd
    && hookKnown && assetKnown && feedKnown && windowKnown;
  const signableReady = schemaReady && brakes.clear && mandate.accountExists === true
    && typeof mandate.account === 'string' && !!route.key
    && typeof swap.zeroForOne === 'boolean' && swap.amountIn !== undefined
    && swap.minOut !== undefined && swap.deadline !== undefined;
  const blockers = schemaReady ? inputBlockers.filter((b) => b !== 'twap-plan-prepared') : inputBlockers;

  let slices = null;
  if (schemaReady) {
    const hookAddress = route.hook === 'hermes' ? ADDRESSES.hermesHook : ADDRESSES.poseidonHook;
    slices = plan.schedule.map((slice) => {
      const preflightReads = [
        readCall(ADDRESSES.poseidonFeed, 'oraclePx(uint32)', [{ t: 'uint', v: route.assetId }]),
        readCall(ADDRESSES.poseidonFeed, 'fresh(uint32)', [{ t: 'uint', v: route.assetId }]),
      ];
      if (typeof route.feedId === 'string' && BYTES32_RE.test(route.feedId)
        && Number.isInteger(route.twapWindowSeconds) && route.twapWindowSeconds > 0) {
        preflightReads.push(readCall(ADDRESSES.priceHistory, 'twap(bytes32,uint32)', [
          { t: 'bytes32', v: route.feedId }, { t: 'uint', v: route.twapWindowSeconds },
        ]));
      }
      const swapTx = signableReady ? buildSwapTx({
        account: mandate.account,
        accountExists: true,
        key: route.key,
        zeroForOne: swap.zeroForOne,
        amountIn: swap.amountIn,
        minOut: swap.minOut,
        deadline: swap.deadline,
        nowSeconds: a.nowSeconds,
        usd: slice.usd,
        brakes,
        scope: a.scope,
      }) : null;
      return {
        slice: slice.slice,
        atSecond: slice.atSecond,
        usd: slice.usd,
        preflightReads,
        walletIntent: {
          kind: 'twap-slice-swap',
          chainId: CHAIN_ID,
          to: swapTx && swapTx.ok ? swapTx.tx.to : null,
          targetCandidates: [
            { name: 'MandateAccount', address: typeof mandate.account === 'string' ? mandate.account : null, bytecodeChecked: mandate.accountExists === true },
            { name: route.hook === 'hermes' ? 'HermesHook' : 'PoseidonHook', address: hookAddress, bytecodeChecked: route.hook === 'hermes' },
            { name: 'Uniswap v4 PoolManager', address: ADDRESSES.poolManager, bytecodeChecked: true },
          ],
          value: '0',
          method: swapTx && swapTx.ok ? swapTx.tx.method : null,
          calldata: swapTx && swapTx.ok ? swapTx.tx.calldata : null,
          signable: !!(swapTx && swapTx.ok),
          signing: 'agent-wallet-only',
          params: { poolId: route.poolId, assetId: route.assetId, usd: slice.usd, atSecond: slice.atSecond },
          blockers: swapTx ? swapTx.blockers : blockers,
        },
      };
    });
  }

  return {
    ok: signableReady,
    status: signableReady ? 'unsigned-slice-txs-prepared' : schemaReady ? 'slice-intents-prepared-paper' : 'slice-intents-blocked',
    label: 'SIM',
    execution: 'none — unsigned slice transactions and read preflights only; no signing, no swap, no broadcast',
    signable: signableReady,
    totalUsd: isFiniteNumber(totalUsd) ? Math.round(totalUsd * 1e6) / 1e6 : null,
    slices,
    brakes,
    findings,
    blockers,
    abi: VERIFIED_ABI,
    checkedAt: isNonEmptyString(plan.checkedAt) ? plan.checkedAt : new Date().toISOString(),
  };
}

module.exports = { prepareUnsignedSlices, CHAIN_ID, ADDRESSES };
