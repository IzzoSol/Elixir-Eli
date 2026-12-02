'use strict';
// Tests for stream guard + LP drip planner. Run: node tools/shaddai-stream-guard.test.js
const assert = require('assert');
const { guardStream } = require('./shaddai-stream-guard');
const { planLpDrip } = require('./shaddai-lp-drip-planner');

let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('ok - ' + name); }
const NOW = 2000000000;

function baseArgs() {
  return {
    nowSeconds: NOW,
    stream: { slicesTotal: 10, slicesDone: 3, intervalSeconds: 600, lastSliceAtSeconds: NOW - 600, cooldownSeconds: 300 },
    mandate: { expiresAtSeconds: NOW + 100000, accountValueUsd: 10000, highWaterUsd: 10000, maxDrawdownBps: 1000, perTradeCapUsd: 2000, perDayCapUsd: 5000, dailyUsedUsd: 0 },
    oracle: { price: 100, updatedAtSeconds: NOW - 5, maxAgeSeconds: 30 },
    twap: { price: 100.1, updatedAtSeconds: NOW - 5, maxAgeSeconds: 120 },
    sliceUsd: 500,
  };
}

check('stream emits next slice on schedule with brakes clear', () => {
  const r = guardStream(baseArgs());
  assert.strictEqual(r.emit, true);
  assert.strictEqual(r.status, 'stream-slice-due');
  assert.strictEqual(r.slicesRemaining, 7);
});

check('stream halts when brakes trip on stale TWAP', () => {
  const a = baseArgs(); a.twap.updatedAtSeconds = NOW - 5000;
  const r = guardStream(a);
  assert.strictEqual(r.emit, false);
  assert.strictEqual(r.status, 'stream-halted');
  assert.ok(r.blockers.includes('brakes-clear'));
});

check('stream waits when slice is not due yet', () => {
  const a = baseArgs(); a.stream.lastSliceAtSeconds = NOW - 60;
  const r = guardStream(a);
  assert.strictEqual(r.emit, false);
  assert.ok(r.blockers.includes('stream-slice-due'));
  assert.strictEqual(r.nextSliceAtSeconds, NOW + 540);
});

check('stream respects cooldown after a halt', () => {
  const a = baseArgs(); a.stream.haltedAtSeconds = NOW - 100;
  const r = guardStream(a);
  assert.strictEqual(r.emit, false);
  assert.ok(r.blockers.includes('stream-cooldown'));
});

check('stream completes without emitting', () => {
  const a = baseArgs(); a.stream.slicesDone = 10;
  const r = guardStream(a);
  assert.strictEqual(r.status, 'stream-complete');
  assert.strictEqual(r.emit, false);
  assert.strictEqual(r.slicesRemaining, 0);
});

check('stream fails closed on unknown stream state', () => {
  const r = guardStream({ nowSeconds: NOW, stream: {}, mandate: {}, oracle: {}, twap: {} });
  assert.strictEqual(r.emit, false);
  assert.ok(r.blockers.includes('stream-total-known'));
});

check('lp drip split conserves to the wei with remainder to LPs', () => {
  const r = planLpDrip({ profitWei: '1000003', splitBps: { lp: 6000, troy: 2500, cashback: 1500 } });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.plan.conserved, true);
  const sum = BigInt(r.plan.lpWei) + BigInt(r.plan.troyWei) + BigInt(r.plan.cashbackWei);
  assert.strictEqual(sum, 1000003n);
});

check('lp drip refuses splits that do not total 10000 bps', () => {
  const r = planLpDrip({ profitWei: '1000', splitBps: { lp: 5000, troy: 2500, cashback: 1500 } });
  assert.strictEqual(r.ok, false);
  assert.ok(r.blockers.includes('split-conserves-10000bps'));
});

check('lp drip refuses shares above stated caps', () => {
  const r = planLpDrip({ profitWei: '1000', splitBps: { lp: 6000, troy: 2500, cashback: 1500 }, capsBps: { troy: 2000 } });
  assert.strictEqual(r.ok, false);
  assert.ok(r.blockers.includes('cap-troy'));
});

check('lp drip fails closed on unknown profit', () => {
  const r = planLpDrip({ splitBps: { lp: 10000, troy: 0, cashback: 0 } });
  assert.strictEqual(r.ok, false);
  assert.ok(r.blockers.includes('profit-known'));
});

console.log('\n' + passed + ' passed, 0 failed');
