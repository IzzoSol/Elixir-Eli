'use strict';
// Shaddai mandate brakes — original halt logic for paper-then-sign.
//
// Patterns studied: circuit-breaker, drawdown-cap, oracle-band,
// agent-budget, and time-sliced order halts. Remade here as one
// fail-closed gate: stale oracle/TWAP, an out-of-band price, a
// drawdown breach, a spent budget, an expired/halted mandate, or an
// engaged kill switch each stop unsigned transaction emission. When
// the brakes trip, Elixir emits nothing — the refusal is the output.

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function finding(name, pass, detail) {
  return { name, pass: !!pass, detail };
}

function evaluateBrakes(args) {
  const a = args || {};
  const mandate = a.mandate || {};
  const oracle = a.oracle || {};
  const twap = a.twap || {};
  const now = isFiniteNumber(a.nowSeconds) ? a.nowSeconds : null;
  const findings = [];

  findings.push(finding('clock-known', now !== null,
    now !== null ? 'Evaluation time known.' : 'Evaluation time unknown; fail closed.'));
  findings.push(finding('kill-switch-clear', a.killSwitchEngaged !== true,
    a.killSwitchEngaged === true ? 'Kill switch engaged; emission halted.' : 'Kill switch clear.'));
  findings.push(finding('mandate-not-halted', mandate.halted !== true && mandate.paused !== true && mandate.revoked !== true,
    mandate.halted === true || mandate.paused === true || mandate.revoked === true
      ? 'Mandate is halted, paused, or revoked.' : 'Mandate not halted, paused, or revoked.'));
  findings.push(finding('mandate-not-expired',
    now !== null && isFiniteNumber(mandate.expiresAtSeconds) && now <= mandate.expiresAtSeconds,
    'Mandate expiry must be known and in the future.'));

  const oracleFresh = now !== null && isFiniteNumber(oracle.updatedAtSeconds)
    && isFiniteNumber(oracle.maxAgeSeconds) && oracle.maxAgeSeconds > 0
    && now - oracle.updatedAtSeconds <= oracle.maxAgeSeconds
    && isFiniteNumber(oracle.price) && oracle.price > 0;
  findings.push(finding('oracle-fresh', oracleFresh,
    oracleFresh ? 'Oracle price is fresh.' : 'Oracle price is stale, missing, or unpriced; emit nothing.'));

  const twapFresh = now !== null && isFiniteNumber(twap.updatedAtSeconds)
    && isFiniteNumber(twap.maxAgeSeconds) && twap.maxAgeSeconds > 0
    && now - twap.updatedAtSeconds <= twap.maxAgeSeconds
    && isFiniteNumber(twap.price) && twap.price > 0;
  findings.push(finding('twap-fresh', twapFresh,
    twapFresh ? 'TWAP is fresh.' : 'TWAP is stale or missing; emit nothing.'));

  const bandBps = isFiniteNumber(a.maxBandBps) ? a.maxBandBps : 500;
  let bandPass = false;
  let bandDetail = 'Oracle/TWAP band cannot be graded; fail closed.';
  if (oracleFresh && twapFresh) {
    const diffBps = Math.abs(oracle.price - twap.price) * 10000 / oracle.price;
    bandPass = diffBps <= bandBps;
    bandDetail = 'Oracle vs TWAP differs by ' + Math.round(diffBps * 100) / 100 + ' bps (band ' + bandBps + ').';
  }
  findings.push(finding('oracle-band', bandPass, bandDetail));

  let drawdownPass = false;
  let drawdownDetail = 'Drawdown cannot be graded; fail closed.';
  if (isFiniteNumber(mandate.accountValueUsd) && isFiniteNumber(mandate.highWaterUsd)
    && mandate.highWaterUsd > 0 && isFiniteNumber(mandate.maxDrawdownBps)) {
    if (mandate.maxDrawdownBps === 0) {
      drawdownPass = true;
      drawdownDetail = 'Drawdown cap is off (0 bps) in the mandate limits.';
    } else {
      const drawdownBps = Math.max(0, (mandate.highWaterUsd - mandate.accountValueUsd) * 10000 / mandate.highWaterUsd);
      drawdownPass = drawdownBps < mandate.maxDrawdownBps;
      drawdownDetail = 'Drawdown ' + Math.round(drawdownBps * 100) / 100 + ' bps vs cap ' + mandate.maxDrawdownBps + ' bps.';
    }
  }
  findings.push(finding('drawdown-cap', drawdownPass, drawdownDetail));

  const sliceUsd = isFiniteNumber(a.sliceUsd) ? a.sliceUsd : null;
  findings.push(finding('per-trade-budget',
    sliceUsd !== null && sliceUsd > 0 && isFiniteNumber(mandate.perTradeCapUsd) && sliceUsd <= mandate.perTradeCapUsd,
    'Slice value must be known and within the per-trade cap.'));
  findings.push(finding('daily-budget',
    sliceUsd !== null && isFiniteNumber(mandate.dailyUsedUsd) && isFiniteNumber(mandate.perDayCapUsd)
      && mandate.dailyUsedUsd + sliceUsd <= mandate.perDayCapUsd,
    'Daily used plus slice value must stay within the per-day cap.'));

  const blockers = findings.filter((f) => !f.pass).map((f) => f.name);
  const clear = blockers.length === 0;
  return {
    ok: clear,
    status: clear ? 'brakes-clear' : 'brakes-tripped',
    label: 'SIM',
    execution: 'none — halt grading only; no keys, no signing, no broadcast',
    clear,
    emit: clear,
    findings,
    blockers,
  };
}

module.exports = { evaluateBrakes };
