'use strict';
// Tests for the paper-then-sign layer — run: node tools/shaddai-paper-sign.test.js
const assert = require('assert');
const { prepareFactoryCreateIntent } = require('./shaddai-factory-create-intent');
const { prepareSisterPoolIntent } = require('./shaddai-sister-pool-helper');
const { prepareUnsignedSlices } = require('./shaddai-unsigned-slice-wallet');
const { assessHyperCorePaper } = require('./shaddai-hypercore-paper');
const { planLauncherLiquidity } = require('./shaddai-launcher-liquidity');
const { planTwapSlices } = require('./shaddai-twap-planner');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('ok - ' + name);
}

const NOW = '2026-12-02T00:40:00.000Z';
const OWNER = '0x1111111111111111111111111111111111111111';
const AGENT = '0x2222222222222222222222222222222222222222';
const TOKEN0 = '0x3333333333333333333333333333333333333333';
const TOKEN1 = '0x4444444444444444444444444444444444444444';

function factoryArgs() {
  return {
    now: NOW,
    mandate: {
      owner: OWNER,
      agent: AGENT,
      allowedPools: ['pool-a'],
      perTradeCapUsd: 1000,
      perDayCapUsd: 5000,
      maxSlippageBps: 50,
      drawdownHaltPct: 10,
      cooldownSeconds: 60,
      expiresAt: '2027-06-01T00:00:00.000Z',
    },
  };
}

function launcherPlan() {
  return planLauncherLiquidity({
    now: '2026-12-01T12:00:00.000Z',
    proposal: {
      poolId: 'pool-a', capitalUsd: 10000, entryPrice: 100, rangeMode: 'concentrated',
      rangeLowerPrice: 80, rangeUpperPrice: 125, horizonDays: 30,
      targetDepthUsd: 50000, existingDepthUsd: 45000,
      scenarioPriceMultipliers: [0.5, 0.8, 1, 1.25, 2], ilBudgetPct: 35,
      feeAssumptions: { feeBps: 30, dailyVolumeUsd: 200000, existingPoolTvlUsd: 90000, inRangeFraction: 0.8 },
      exitAssumptions: { gasUsd: 5, slippageBps: 20, unwindFeeBps: 10, exitBudgetPct: 1 },
    },
    mandate: {
      owner: 'owner-1', agent: 'agent-1', allowedPools: ['pool-a'], capitalCapUsd: 20000,
      perDayCapUsd: 50000, spentTodayUsd: 0, maxPoolSharePct: 25, maxSlippageBps: 50,
      drawdownHaltPct: 10, drawdownPct: 2, expiresAt: '2027-06-01T00:00:00.000Z', revoked: false,
    },
    oracle: { price: 100.2, asOf: '2026-12-01T12:00:00.000Z' },
  });
}

function twapPlan() {
  return planTwapSlices({
    intent: { totalUsd: 1000, slices: 5, durationSeconds: 600, maxDeviationBps: 100 },
    market: { depthUsdAt1Pct: 100000, twapPx: 100, spotPx: 100.5 },
  });
}

function hyperArgs() {
  return {
    nowSeconds: 1000,
    observedAt: NOW,
    mandate: { revoked: false, expiresAtSeconds: 2000, dailyCapUsd: 5000, dailyUsedUsd: 100 },
    oracle: { updatedAtSeconds: 990 },
    refusalLog: [{ reason: 'cap-check', atSeconds: 900 }],
    hypercore: { live: false },
    hedge: { spotUsd: 1000, perpUsd: 950, basisBps: 12, maxBasisBps: 50, feeBps: 15 },
    ledger: [],
    ctx: { agentId: 'agent-1', mandateId: 'mandate-1' },
  };
}

check('factory create tx encodes verified create() for wallet review', () => {
  const r = prepareFactoryCreateIntent(factoryArgs());
  assert.strictEqual(r.status, 'unsigned-create-tx-prepared');
  assert.strictEqual(r.signable, true);
  assert.strictEqual(r.intent.calldata, '0xefc81a8c');
  assert.strictEqual(r.intent.method, 'create()');
  assert.strictEqual(r.intent.to, '0x6f043507729D617c78235dE20Bd4812b44be5E46');
  assert.deepStrictEqual(r.blockers, []);
  assert.strictEqual(r.intent.params.limits.maxTradeUsd1e6, '1000000000');
  assert.ok(r.intent.postSignReads.includes('limits()'));
});

check('factory create intent refuses non-address owner', () => {
  const a = factoryArgs(); a.mandate.owner = 'owner-1';
  const r = prepareFactoryCreateIntent(a);
  assert.strictEqual(r.intent, null);
  assert.ok(r.blockers.includes('owner-address'));
});

check('factory create intent refuses when an account already exists', () => {
  const a = factoryArgs(); a.existingAccount = TOKEN0;
  const r = prepareFactoryCreateIntent(a);
  assert.strictEqual(r.intent, null);
  assert.ok(r.blockers.includes('no-existing-account'));
});

check('sister-pool helper fails closed without PoolKeys and main price', () => {
  const r = prepareSisterPoolIntent({
    plan: launcherPlan(),
    sister: { sisterPoolId: 'pool-a-sister', token0: TOKEN0, token1: TOKEN1, feePips: 3000 },
  });
  assert.strictEqual(r.status, 'sister-txs-blocked');
  assert.strictEqual(r.intent.calldata, null);
  assert.strictEqual(r.intent.params.capitalUsd, 10000);
  assert.ok(r.blockers.includes('main-sqrt-price'));
  assert.ok(r.blockers.some((b) => b.includes('pool-key')));
});

check('sister-pool helper encodes register + initialize with verified PoolKeys', () => {
  const sisterKey = { currency0: TOKEN0, currency1: TOKEN1, fee: 3000, tickSpacing: 60, hooks: '0x36c08b0DFc91Ce8a0d47957bC428981F9939a0C0' };
  const mainKey = { currency0: TOKEN0, currency1: TOKEN1, fee: 3000, tickSpacing: 60, hooks: '0x0000000000000000000000000000000000000000' };
  const r = prepareSisterPoolIntent({
    plan: launcherPlan(),
    sister: {
      sisterPoolId: 'pool-a-sister', token0: TOKEN0, token1: TOKEN1, feePips: 3000,
      sisterKey, mainKey, quoteIs0: true, mainLive: true,
      mainSqrtPriceX96: '79228162514264337593543950336',
    },
  });
  assert.strictEqual(r.status, 'unsigned-sister-txs-prepared');
  assert.strictEqual(r.signable, true);
  assert.ok(r.intent.calldata.startsWith('0xfef2673f'));
  assert.strictEqual(r.intent.txs.length, 2);
  assert.strictEqual(r.intent.seed.signable, false);
});

check('sister-pool helper fails closed when launcher plan is blocked', () => {
  const blocked = launcherPlan(); blocked.ok = false; blocked.status = 'blocked'; blocked.plan = null;
  const r = prepareSisterPoolIntent({ plan: blocked, sister: { sisterPoolId: 'pool-a-sister', token0: TOKEN0, token1: TOKEN1 } });
  assert.strictEqual(r.intent, null);
  assert.ok(r.blockers.includes('launcher-plan-paper-ready'));
});

check('unsigned slices stay paper without mandate account and brakes inputs', () => {
  const r = prepareUnsignedSlices({
    plan: twapPlan(),
    mandate: { allowedPools: ['pool-a'], perTradeCapUsd: 2000, perDayCapUsd: 5000, spentTodayUsd: 0 },
    route: { poolId: 'pool-a', hook: 'hermes', assetId: 159, feedId: '0x' + 'ab'.repeat(32), twapWindowSeconds: 3600 },
  });
  assert.strictEqual(r.status, 'slice-intents-prepared-paper');
  assert.strictEqual(r.signable, false);
  assert.strictEqual(r.slices.length, 5);
  assert.strictEqual(r.slices[0].walletIntent.calldata, null);
  assert.strictEqual(r.slices[0].preflightReads.length, 3);
  assert.ok(/^0x[0-9a-f]+$/.test(r.slices[0].preflightReads[0].data));
  assert.ok(r.blockers.includes('mandate-account-exists'));
  assert.ok(r.blockers.includes('brakes-clear'));
});

check('unsigned slices encode swap calldata when account exists and brakes clear', () => {
  const NOW = 2000000000;
  const r = prepareUnsignedSlices({
    plan: twapPlan(),
    nowSeconds: NOW,
    mandate: {
      allowedPools: ['pool-a'], perTradeCapUsd: 2000, perDayCapUsd: 5000, spentTodayUsd: 0,
      account: '0x5555555555555555555555555555555555555555', accountExists: true,
      expiresAtSeconds: NOW + 100000, accountValueUsd: 10000, highWaterUsd: 10000, maxDrawdownBps: 1000,
    },
    oracle: { price: 100, updatedAtSeconds: NOW - 5, maxAgeSeconds: 30 },
    twap: { price: 100.1, updatedAtSeconds: NOW - 5, maxAgeSeconds: 120 },
    swap: { zeroForOne: true, amountIn: '1000000', minOut: '990000', deadline: NOW + 600 },
    route: {
      poolId: 'pool-a', hook: 'hermes', assetId: 159,
      key: { currency0: TOKEN0, currency1: TOKEN1, fee: 3000, tickSpacing: 60, hooks: '0x98e560081FE827BB718160a0fe5530E87331E0C4' },
    },
  });
  assert.strictEqual(r.status, 'unsigned-slice-txs-prepared');
  assert.strictEqual(r.signable, true);
  assert.ok(r.slices[0].walletIntent.calldata.startsWith('0xb43aa260'));
  assert.strictEqual(r.slices[0].preflightReads.length, 2);
});

check('unsigned slices emit nothing signable on stale oracle', () => {
  const NOW = 2000000000;
  const r = prepareUnsignedSlices({
    plan: twapPlan(),
    nowSeconds: NOW,
    mandate: {
      allowedPools: ['pool-a'], perTradeCapUsd: 2000, perDayCapUsd: 5000, spentTodayUsd: 0,
      account: '0x5555555555555555555555555555555555555555', accountExists: true,
      expiresAtSeconds: NOW + 100000, accountValueUsd: 10000, highWaterUsd: 10000, maxDrawdownBps: 1000,
    },
    oracle: { price: 100, updatedAtSeconds: NOW - 5000, maxAgeSeconds: 30 },
    twap: { price: 100.1, updatedAtSeconds: NOW - 5, maxAgeSeconds: 120 },
    swap: { zeroForOne: true, amountIn: '1000000', minOut: '990000', deadline: NOW + 600 },
    route: {
      poolId: 'pool-a', hook: 'poseidon', assetId: 159,
      key: { currency0: TOKEN0, currency1: TOKEN1, fee: 3000, tickSpacing: 60, hooks: '0x98e560081FE827BB718160a0fe5530E87331E0C4' },
    },
  });
  assert.strictEqual(r.signable, false);
  assert.strictEqual(r.slices[0].walletIntent.calldata, null);
  assert.ok(r.blockers.includes('brakes-clear'));
  assert.strictEqual(r.slices[0].preflightReads.length, 2);
});

check('unsigned slices fail closed outside mandate caps', () => {
  const r = prepareUnsignedSlices({
    plan: twapPlan(),
    mandate: { allowedPools: ['pool-a'], perTradeCapUsd: 500, perDayCapUsd: 5000, spentTodayUsd: 0 },
    route: { poolId: 'pool-a', hook: 'hermes', assetId: 159 },
  });
  assert.strictEqual(r.slices, null);
  assert.ok(r.blockers.includes('within-per-trade-cap'));
});

check('HyperCore paper stays mocked without live evidence and emits receipts', () => {
  const r = assessHyperCorePaper(hyperArgs());
  assert.strictEqual(r.status, 'hypercore-paper-mocked');
  assert.strictEqual(r.liveClaim, false);
  assert.strictEqual(r.signable, false);
  assert.strictEqual(r.paperPlan.mocked, true);
  assert.strictEqual(r.receipts.appended, 2);
  assert.strictEqual(r.receipts.ledgerVerified, true);
});

check('HyperCore paper refuses when kill switch trips', () => {
  const a = hyperArgs(); a.mandate.revoked = true;
  const r = assessHyperCorePaper(a);
  assert.strictEqual(r.status, 'hypercore-paper-refused');
  assert.strictEqual(r.paperPlan, null);
  assert.ok(r.blockers.includes('kill-switch-clear'));
  assert.strictEqual(r.receipts.appended, 1);
  assert.strictEqual(r.receipts.ledgerVerified, true);
});

check('HyperCore paper fails closed on basis breach', () => {
  const a = hyperArgs(); a.hedge.basisBps = 500;
  const r = assessHyperCorePaper(a);
  assert.strictEqual(r.status, 'hypercore-paper-unknown');
  assert.strictEqual(r.paperPlan, null);
  assert.ok(r.blockers.includes('basis-within-limit'));
});

check('paper-sign outputs never claim Elixir signing or execution', () => {
  const outputs = [
    prepareFactoryCreateIntent(factoryArgs()),
    prepareSisterPoolIntent({ plan: launcherPlan(), sister: { sisterPoolId: 'pool-a-sister', token0: TOKEN0, token1: TOKEN1 } }),
    prepareUnsignedSlices({ plan: twapPlan(), mandate: { allowedPools: ['pool-a'], perTradeCapUsd: 2000, perDayCapUsd: 5000, spentTodayUsd: 0 }, route: { poolId: 'pool-a', hook: 'hermes', assetId: 159 } }),
    assessHyperCorePaper(hyperArgs()),
  ];
  for (const r of outputs) {
    assert.strictEqual(r.label, 'SIM');
    assert.ok(/no signing|no orders|no broadcast|no swap/.test(r.execution));
  }
  // Wallet-ready calldata is not Elixir execution: HyperCore stays un-signable paper.
  assert.strictEqual(outputs[3].signable, false);
  assert.strictEqual(outputs[3].liveClaim, false);
});

console.log('\n' + passed + ' passed, 0 failed');
