'use strict';
// Shaddai agent leash — original scope checker for unsigned mandate calls.
//
// Pattern studied: a human signs a narrow scope (target, selector,
// per-transaction cap, recipient, expiry) and every out-of-scope call
// is named as a violation instead of passing quietly. This module is
// the local, paper-side version of that idea for Elixir: it grades a
// proposed unsigned call against the signed scope before a wallet ever
// sees it. It holds no keys, signs nothing, and sends nothing.
//
// Hard rule carried from the mandate design: the agent may swap, the
// agent may never withdraw. Withdraw-shaped calls are violations even
// if a scope mistakenly lists them.

const WITHDRAW_SELECTORS = new Set([
  'withdraw(address,uint256)',
  'withdrawAll(address[])',
  'transfer(address,uint256)',
  'transferFrom(address,address,uint256)',
]);

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isAddress(value) {
  return typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value);
}

function sameAddress(a, b) {
  return isAddress(a) && isAddress(b) && a.toLowerCase() === b.toLowerCase();
}

function evaluateAgentCall(args) {
  const a = args || {};
  const scope = a.scope || {};
  const call = a.call || {};
  const violations = [];

  const targetKnown = isAddress(scope.target);
  if (!targetKnown || !sameAddress(call.to, scope.target)) {
    violations.push({ code: 'TARGET', detail: 'Call target is outside the signed scope target.' });
  }

  const selector = typeof call.selector === 'string' ? call.selector : null;
  const allowedSelectors = Array.isArray(scope.selectors) ? scope.selectors : [];
  if (!selector || !allowedSelectors.includes(selector)) {
    violations.push({ code: 'SELECTOR', detail: 'Call selector is outside the signed scope selector list.' });
  }
  if (selector && WITHDRAW_SELECTORS.has(selector)) {
    violations.push({ code: 'WITHDRAW', detail: 'Withdraw-shaped calls are never agent calls; the agent can swap, never withdraw.' });
  }
  if (call.withdraw === true) {
    violations.push({ code: 'WITHDRAW', detail: 'Call is flagged as a withdrawal; the agent can swap, never withdraw.' });
  }

  const capKnown = isFiniteNumber(scope.perTxCapUsd) && scope.perTxCapUsd > 0;
  if (!capKnown || !isFiniteNumber(call.usd) || call.usd < 0 || call.usd > scope.perTxCapUsd) {
    violations.push({ code: 'PER_TX', detail: 'Call value is unknown or above the signed per-transaction cap.' });
  }

  if (scope.recipient !== undefined && scope.recipient !== null) {
    if (!sameAddress(call.recipient, scope.recipient)) {
      violations.push({ code: 'RECIPIENT', detail: 'Call recipient is outside the signed recipient policy.' });
    }
  } else if (call.recipient !== undefined && call.recipient !== null && !isAddress(call.recipient)) {
    violations.push({ code: 'RECIPIENT', detail: 'Call recipient is malformed; fail closed.' });
  }

  const expiryKnown = isFiniteNumber(scope.expiresAtSeconds) && isFiniteNumber(call.nowSeconds);
  if (!expiryKnown || call.nowSeconds > scope.expiresAtSeconds) {
    violations.push({ code: 'EXPIRY', detail: 'Scope expiry is unknown or already passed.' });
  }

  const allowed = violations.length === 0;
  return {
    ok: allowed,
    status: allowed ? 'agent-call-in-scope' : 'agent-call-blocked',
    label: 'SIM',
    execution: 'none — scope grading only; no keys, no signing, no broadcast',
    allowed,
    violations,
    blockers: violations.map((v) => 'leash-' + v.code.toLowerCase().replace(/_/g, '-')),
  };
}

module.exports = { evaluateAgentCall, WITHDRAW_SELECTORS };
