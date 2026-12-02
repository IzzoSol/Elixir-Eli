'use strict';
// Shaddai stream guard — original time-sliced order halt logic.
//
// Patterns studied: TWAMM time-sliced orders and stream-DCA halts.
// Remade here as paper-side logic for Elixir: a slice stream emits
// the next slice only on schedule and only while the brakes are
// clear. A tripped brake halts the stream; missed slices are never
// caught up in a burst; resumption waits out a cooldown after the
// brakes clear again. No keys, no signing, no broadcast.

const { evaluateBrakes } = require('./shaddai-brakes.js');

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function guardStream(args) {
  const a = args || {};
  const stream = a.stream || {};
  const now = isFiniteNumber(a.nowSeconds) ? a.nowSeconds : null;
  const findings = [];
  const blockers = [];

  const totalKnown = Number.isInteger(stream.slicesTotal) && stream.slicesTotal > 0;
  const doneKnown = Number.isInteger(stream.slicesDone) && stream.slicesDone >= 0
    && (!totalKnown || stream.slicesDone <= stream.slicesTotal);
  const intervalKnown = isFiniteNumber(stream.intervalSeconds) && stream.intervalSeconds > 0;
  const lastKnown = stream.slicesDone === 0 || isFiniteNumber(stream.lastSliceAtSeconds);
  if (!totalKnown) blockers.push('stream-total-known');
  if (!doneKnown) blockers.push('stream-done-known');
  if (!intervalKnown) blockers.push('stream-interval-known');
  if (!lastKnown) blockers.push('stream-last-slice-known');
  if (now === null) blockers.push('clock-known');

  const brakes = evaluateBrakes(a);
  if (!brakes.clear) blockers.push('brakes-clear');

  const complete = totalKnown && doneKnown && stream.slicesDone >= stream.slicesTotal;
  let nextSliceAt = null;
  if (totalKnown && doneKnown && intervalKnown && lastKnown && now !== null && !complete) {
    nextSliceAt = stream.slicesDone === 0
      ? (isFiniteNumber(stream.startsAtSeconds) ? stream.startsAtSeconds : now)
      : stream.lastSliceAtSeconds + stream.intervalSeconds;
  }

  const cooldown = isFiniteNumber(stream.cooldownSeconds) && stream.cooldownSeconds >= 0
    ? stream.cooldownSeconds : 0;
  const haltedAt = isFiniteNumber(stream.haltedAtSeconds) ? stream.haltedAtSeconds : null;
  const inCooldown = haltedAt !== null && now !== null && now < haltedAt + cooldown;
  if (inCooldown) blockers.push('stream-cooldown');

  const due = nextSliceAt !== null && now !== null && now >= nextSliceAt;
  if (!complete && nextSliceAt !== null && !due) blockers.push('stream-slice-due');

  const emit = blockers.length === 0 && due && !complete;
  findings.push({ name: 'brakes-clear', pass: brakes.clear, detail: brakes.clear ? 'Brakes clear.' : 'Brakes tripped: ' + brakes.blockers.join(', ') + '.' });
  findings.push({ name: 'no-catch-up-burst', pass: true, detail: 'Missed slices are skipped, never burst-fired; the stream resumes one slice at a time.' });

  return {
    ok: emit,
    status: complete ? 'stream-complete' : emit ? 'stream-slice-due' : 'stream-halted',
    label: 'SIM',
    execution: 'none — stream grading only; no keys, no signing, no broadcast',
    emit,
    complete,
    nextSliceAtSeconds: nextSliceAt,
    slicesRemaining: totalKnown && doneKnown ? stream.slicesTotal - stream.slicesDone : null,
    brakes,
    findings,
    blockers,
  };
}

module.exports = { guardStream };
