'use strict';
// Shaddai alert router for Troy/Elysium integrations.
//
// Original Shaddai code. Prepare-only: it classifies findings into
// severities and prepares a notification manifest — it sends
// nothing, holds no credentials, and opens no network connections.
// Monitoring stacks pair condition checks with a severity model so
// a stale feed and a breached daily cap do not page the same way.
// This router takes the named blockers our other tools already
// produce, grades each one, and dedupes repeat alerts inside a
// cooldown window. Unknown conditions fail closed as high severity
// rather than being silently dropped.

const { evaluateBrakes } = require('./shaddai-brakes.js');

const SEVERITY = {
  'stale-feed': 'high',
  'oracle-fresh': 'high',
  'twap-fresh': 'high',
  'oracle-band': 'high',
  'drawdown-cap': 'critical',
  'per-trade-budget': 'medium',
  'daily-budget': 'high',
  'mandate-not-expired': 'medium',
  'mandate-not-halted': 'critical',
  'kill-switch-clear': 'critical',
  'mandate-account-unknown': 'medium',
  'leash-target': 'critical',
  'leash-selector': 'critical',
  'leash-per-tx': 'high',
  'leash-recipient': 'critical',
  'leash-expiry': 'medium',
  'leash-withdraw': 'critical',
  'deviation-breach': 'high',
  'wide-confidence': 'medium',
  'daily-circuit-breaker': 'high',
  'leverage-within-laws': 'critical',
  'liquidation-buffer': 'critical',
  'heartbeat-live': 'high',
  'account-exists-onchain': 'medium',
  'lane-authorized': 'medium',
  'not-revoked': 'high',
  'not-expired': 'medium',
  'within-remaining-budget': 'medium',
  'fee-within-venue-cap': 'medium',
  'fee-within-user-approval': 'medium',
  'builder-value-floor': 'low',
  'slice-impact-within-laws': 'high',
  'deviation-guard-clear': 'medium',
};

const RANK = { low: 1, medium: 2, high: 3, critical: 4, unknown: 3 };

function classifyBlocker(name) {
  return Object.prototype.hasOwnProperty.call(SEVERITY, name) ? SEVERITY[name] : 'unknown';
}

function routeAlerts(args) {
  const a = args || {};
  const events = Array.isArray(a.events) ? a.events : null;
  const cooldown = typeof a.cooldownSeconds === 'number' && a.cooldownSeconds >= 0
    ? a.cooldownSeconds : 300;
  const now = typeof a.nowSeconds === 'number' ? a.nowSeconds : null;
  const findings = [];

  findings.push({ name: 'events-known', pass: events !== null,
    detail: events !== null ? events.length + ' event(s) supplied.' : 'Events missing; fail closed.' });
  findings.push({ name: 'clock-known', pass: now !== null,
    detail: now !== null ? 'Routing at t=' + now + 's.' : 'Current time unknown; cooldown cannot be graded.' });

  const alerts = [];
  const suppressed = [];
  if (events !== null && now !== null) {
    const lastSeen = {};
    for (const ev of events) {
      const name = ev && typeof ev.blocker === 'string' ? ev.blocker : 'unnamed';
      const at = ev && typeof ev.atSeconds === 'number' ? ev.atSeconds : null;
      if (at === null) {
        alerts.push({ blocker: name, severity: 'unknown', atSeconds: null, reason: 'event time unknown; fail closed' });
        continue;
      }
      if (lastSeen[name] !== undefined && at - lastSeen[name] < cooldown) {
        suppressed.push({ blocker: name, atSeconds: at, reason: 'inside ' + cooldown + 's cooldown' });
        continue;
      }
      lastSeen[name] = at;
      alerts.push({ blocker: name, severity: classifyBlocker(name), atSeconds: at });
    }
  }
  alerts.sort((x, y) => (RANK[y.severity] || 0) - (RANK[x.severity] || 0));
  const blockers = findings.filter((f) => !f.pass);
  const routed = blockers.length === 0;
  return {
    ok: routed,
    status: routed ? 'alerts-routed' : 'unknown',
    label: 'SIM',
    execution: 'none — prepare-only manifest; nothing is sent and no credentials are held',
    highestSeverity: alerts.length > 0 ? alerts[0].severity : 'none',
    alerts,
    suppressed,
    findings,
    blockers: blockers.map((f) => f.name),
  };
}

// Mandate alert hookup: drawdown/freshness/budget brakes become
// routed alerts with severities. Prepare-only — nothing is sent.
function routeMandateAlerts(args) {
  const a = args || {};
  const brakes = evaluateBrakes(a);
  const events = brakes.blockers.map((blocker) => ({ blocker, atSeconds: a.nowSeconds }));
  if (a.mandate && a.mandate.accountExists !== true) {
    events.push({ blocker: 'mandate-account-unknown', atSeconds: a.nowSeconds });
  }
  const routed = routeAlerts({ events, nowSeconds: a.nowSeconds, cooldownSeconds: a.cooldownSeconds });
  return {
    ok: routed.ok,
    status: routed.status,
    label: 'SIM',
    execution: 'none — prepare-only manifest; nothing is sent and no credentials are held',
    brakes,
    highestSeverity: routed.highestSeverity,
    alerts: routed.alerts,
    suppressed: routed.suppressed,
    findings: routed.findings,
    blockers: routed.blockers,
  };
}

module.exports = { routeAlerts, routeMandateAlerts, classifyBlocker, SEVERITY };
