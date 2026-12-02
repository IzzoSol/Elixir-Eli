'use strict';
// Tests for verified-ABI unsigned txs, agent leash, brakes, seat pricing.
// Run: node tools/shaddai-unsigned-tx.test.js
const assert = require('assert');
const {
  VERIFIED_ABI, SIGNATURES, ADDRESSES, validatePoolKey, poolId,
  buildCreateTx, buildSetAgentTx, buildSetLimitsTx, buildSetPoolTx, buildSwapTx, buildSisterTxs,
} = require('./shaddai-unsigned-tx');
const { evaluateAgentCall } = require('./shaddai-agent-leash');
const { evaluateBrakes } = require('./shaddai-brakes');
const { quoteSeat } = require('./shaddai-seat-pricing');
const { routeMandateAlerts } = require('./shaddai-alert-router');

let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok - ' + name); }

const ACCOUNT = '0x5555555555555555555555555555555555555555';
const AGENT = '0x2222222222222222222222222222222222222222';
const KEY = {
  currency0: '0x3333333333333333333333333333333333333333',
  currency1: '0x4444444444444444444444444444444444444444',
  fee: 3000,
  tickSpacing: 60,
  hooks: ADDRESSES.agentLaneHook,
};
const SISTER_KEY = { ...KEY, hooks: ADDRESSES.hermesHook };
const MAIN_KEY = { ...KEY, hooks: '0x0000000000000000000000000000000000000000' };
const NOW = 2000000000;

function brakesClear() {
  return evaluateBrakes({
    nowSeconds: NOW,
    mandate: {
      expiresAtSeconds: NOW + 100000, accountValueUsd: 10000, highWaterUsd: 10000,
      maxDrawdownBps: 1000, perTradeCapUsd: 2000, perDayCapUsd: 5000, dailyUsedUsd: 0,
    },
    oracle: { price: 100, updatedAtSeconds: NOW - 5, maxAgeSeconds: 30 },
    twap: { price: 100.1, updatedAtSeconds: NOW - 5, maxAgeSeconds: 120 },
    sliceUsd: 1000,
  });
}

check('verified ABI selectors match live-checked signatures', () => {
  assert.strictEqual(VERIFIED_ABI.block, 15391964);
  assert.strictEqual(VERIFIED_ABI.selectors.create, '0xefc81a8c');
  assert.strictEqual(VERIFIED_ABI.selectors.setPool, '0x3cd93105');
  assert.strictEqual(VERIFIED_ABI.selectors.swap, '0xb43aa260');
  assert.strictEqual(VERIFIED_ABI.selectors.hermesRegister, '0xfef2673f');
  assert.strictEqual(VERIFIED_ABI.selectors.poolInitialize, '0x6276cbbe');
});

check('pool key validates order and encodes a pool id', () => {
  assert.deepStrictEqual(validatePoolKey(KEY), []);
  assert.ok(/^0x[0-9a-f]{64}$/.test(poolId(KEY)));
  assert.ok(validatePoolKey({ ...KEY, currency0: KEY.currency1, currency1: KEY.currency0 }).includes('pool-key-currency-order'));
});

check('create tx encodes verified create() for wallet review', () => {
  const r = buildCreateTx({ owner: ACCOUNT });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.tx.to, ADDRESSES.mandateFactory);
  assert.strictEqual(r.tx.calldata, '0xefc81a8c');
  assert.strictEqual(r.tx.signable, true);
  assert.ok(/no signing/.test(r.execution));
});

check('setPool stops at paper until mandate exists', () => {
  const r = buildSetPoolTx({ account: ACCOUNT, accountExists: false, key: KEY });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.tx, null);
  assert.ok(r.blockers.includes('mandate-account-unknown'));
});

check('setPool encodes AgentLane key once account exists', () => {
  const r = buildSetPoolTx({ account: ACCOUNT, accountExists: true, key: KEY });
  assert.strictEqual(r.ok, true);
  assert.ok(r.tx.calldata.startsWith('0x3cd93105'));
  assert.strictEqual(r.tx.calldata.length, 2 + 8 + 64 * 8);
  assert.ok(/^0x[0-9a-f]{64}$/.test(r.poolId));
});

check('setAgent and setLimits encode owner setup txs', () => {
  const a = buildSetAgentTx({ account: ACCOUNT, accountExists: true, agent: AGENT });
  assert.strictEqual(a.ok, true);
  assert.ok(a.tx.calldata.startsWith('0xbcf685ed'));
  const l = buildSetLimitsTx({
    account: ACCOUNT, accountExists: true,
    limits: { maxTradeUsd1e6: '1000000000', maxDailyUsd1e6: '5000000000', maxSlippageBps: 50, maxDrawdownBps: 1000, cooldownSeconds: 60, expiry: NOW + 100000 },
  });
  assert.strictEqual(l.ok, true);
  assert.ok(l.tx.calldata.startsWith('0x4908484d'));
});

check('swap encodes only with brakes clear and account existing', () => {
  const r = buildSwapTx({
    account: ACCOUNT, accountExists: true, key: KEY, zeroForOne: true,
    amountIn: '1000000', minOut: '990000', deadline: NOW + 600, nowSeconds: NOW,
    brakes: brakesClear(),
  });
  assert.strictEqual(r.ok, true);
  assert.ok(r.tx.calldata.startsWith('0xb43aa260'));
  assert.ok(/never withdraw/.test(r.caller));
});

check('swap emits nothing when brakes trip on stale oracle', () => {
  const stale = evaluateBrakes({
    nowSeconds: NOW,
    mandate: { expiresAtSeconds: NOW + 100000, accountValueUsd: 10000, highWaterUsd: 10000, maxDrawdownBps: 1000, perTradeCapUsd: 2000, perDayCapUsd: 5000, dailyUsedUsd: 0 },
    oracle: { price: 100, updatedAtSeconds: NOW - 5000, maxAgeSeconds: 30 },
    twap: { price: 100, updatedAtSeconds: NOW - 5, maxAgeSeconds: 120 },
    sliceUsd: 1000,
  });
  assert.strictEqual(stale.clear, false);
  assert.ok(stale.blockers.includes('oracle-fresh'));
  const r = buildSwapTx({
    account: ACCOUNT, accountExists: true, key: KEY, zeroForOne: true,
    amountIn: '1000000', minOut: '990000', deadline: NOW + 600, nowSeconds: NOW, brakes: stale,
  });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.tx, null);
  assert.ok(r.blockers.includes('brakes-clear'));
});

check('brakes trip on drawdown cap and oracle band', () => {
  const dd = evaluateBrakes({
    nowSeconds: NOW,
    mandate: { expiresAtSeconds: NOW + 100000, accountValueUsd: 8000, highWaterUsd: 10000, maxDrawdownBps: 1000, perTradeCapUsd: 2000, perDayCapUsd: 5000, dailyUsedUsd: 0 },
    oracle: { price: 100, updatedAtSeconds: NOW - 5, maxAgeSeconds: 30 },
    twap: { price: 110, updatedAtSeconds: NOW - 5, maxAgeSeconds: 120 },
    sliceUsd: 1000,
  });
  assert.strictEqual(dd.clear, false);
  assert.ok(dd.blockers.includes('drawdown-cap'));
  assert.ok(dd.blockers.includes('oracle-band'));
});

check('agent leash blocks withdraw, wrong target, over-cap, expired scope', () => {
  const scope = { target: ACCOUNT, selectors: [SIGNATURES.swap], perTxCapUsd: 1000, recipient: ACCOUNT, expiresAtSeconds: NOW + 1000 };
  const ok = evaluateAgentCall({ scope, call: { to: ACCOUNT, selector: SIGNATURES.swap, usd: 500, recipient: ACCOUNT, nowSeconds: NOW } });
  assert.strictEqual(ok.allowed, true);
  const wd = evaluateAgentCall({ scope, call: { to: ACCOUNT, selector: 'withdraw(address,uint256)', usd: 1, recipient: ACCOUNT, nowSeconds: NOW } });
  assert.ok(wd.blockers.includes('leash-withdraw'));
  const bad = evaluateAgentCall({ scope, call: { to: AGENT, selector: SIGNATURES.swap, usd: 5000, recipient: AGENT, nowSeconds: NOW + 2000 } });
  assert.ok(bad.blockers.includes('leash-target'));
  assert.ok(bad.blockers.includes('leash-per-tx'));
  assert.ok(bad.blockers.includes('leash-recipient'));
  assert.ok(bad.blockers.includes('leash-expiry'));
});

check('sister txs register on Hermes then initialize at main price', () => {
  const r = buildSisterTxs({
    sisterKey: SISTER_KEY, mainKey: MAIN_KEY, quoteIs0: true,
    mainLive: true, mainSqrtPriceX96: '79228162514264337593543950336',
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.txs.length, 2);
  assert.strictEqual(r.txs[0].to, ADDRESSES.hermesHook);
  assert.ok(r.txs[0].calldata.startsWith('0xfef2673f'));
  assert.strictEqual(r.txs[1].to, ADDRESSES.poolManager);
  assert.ok(r.txs[1].calldata.startsWith('0x6276cbbe'));
  assert.strictEqual(r.seed.signable, false);
});

check('sister txs fail closed without main price or approved main hook', () => {
  const r = buildSisterTxs({ sisterKey: SISTER_KEY, mainKey: KEY, quoteIs0: true, mainLive: true });
  assert.strictEqual(r.ok, false);
  assert.ok(r.blockers.includes('main-sqrt-price'));
  assert.ok(r.blockers.includes('main-hook-approved'));
});

check('seat pricing: free proof seat, click fees, optional seat gated', () => {
  const free = quoteSeat({});
  assert.strictEqual(free.freeProofSeat.priceUsd, 0);
  assert.strictEqual(free.clickFeeUsd, 0);
  assert.strictEqual(free.optionalSeat.eligible, false);
  assert.strictEqual(quoteSeat({ action: 'create' }).clickFeeUsd, 5);
  assert.strictEqual(quoteSeat({ action: 'sister' }).clickFeeUsd, 8);
  assert.strictEqual(quoteSeat({ action: 'alert' }).clickFeeUsd, 3);
  assert.strictEqual(quoteSeat({ action: 'hoursPack' }).clickFeeUsd, 15);
  const seat = quoteSeat({ action: 'proof', hasLiveMandate: true, volumeUsd: 1000 });
  assert.strictEqual(seat.optionalSeat.monthlyUsd, 40);
  assert.strictEqual(seat.troyGapSkim, false);
  assert.strictEqual(seat.padCoin, false);
});

check('mandate alerts route drawdown and freshness blockers by severity', () => {
  const r = routeMandateAlerts({
    nowSeconds: NOW,
    mandate: { expiresAtSeconds: NOW + 100000, accountValueUsd: 8000, highWaterUsd: 10000, maxDrawdownBps: 1000, perTradeCapUsd: 2000, perDayCapUsd: 5000, dailyUsedUsd: 0, accountExists: false },
    oracle: { price: 100, updatedAtSeconds: NOW - 5000, maxAgeSeconds: 30 },
    twap: { price: 100, updatedAtSeconds: NOW - 5, maxAgeSeconds: 120 },
    sliceUsd: 1000,
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.highestSeverity, 'critical');
  assert.ok(r.alerts.some((a) => a.blocker === 'drawdown-cap' && a.severity === 'critical'));
  assert.ok(r.alerts.some((a) => a.blocker === 'oracle-fresh' && a.severity === 'high'));
  assert.ok(r.alerts.some((a) => a.blocker === 'mandate-account-unknown'));
});

check('unsigned outputs never claim execution by Elixir', () => {
  const outputs = [
    buildCreateTx({ owner: ACCOUNT }),
    buildSetPoolTx({ account: ACCOUNT, accountExists: true, key: KEY }),
    buildSwapTx({ account: ACCOUNT, accountExists: true, key: KEY, zeroForOne: false, amountIn: '10', minOut: '9', deadline: NOW + 60, nowSeconds: NOW, brakes: brakesClear() }),
    buildSisterTxs({ sisterKey: SISTER_KEY, mainKey: MAIN_KEY, quoteIs0: false, mainLive: true, mainSqrtPriceX96: '1000' }),
    quoteSeat({ action: 'create' }),
  ];
  for (const r of outputs) {
    assert.strictEqual(r.label, 'SIM');
    assert.ok(/no signing|no charge/.test(r.execution));
  }
});

console.log('\n' + passed + ' passed, 0 failed');
