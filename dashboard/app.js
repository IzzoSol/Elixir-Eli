// Troy/Elysium dashboard logic. Fail-closed: any failed read renders
// UNKNOWN. No keys, no signing, no custody — intent prep is unsigned.
(function () {
  var cfg = window.SHADDAI_ELYSIUM_CONFIG || {};
  var q = new URLSearchParams(location.search);
  var netName = q.get('network') || cfg.network || 'mainnet';
  var net = (cfg.networks || {})[netName] || {};
  var rpc = q.get('rpc') || net.rpc || '';
  var explorer = q.get('explorer') || net.explorer || '';
  document.getElementById('netTag').textContent = (net.label || netName) + ' · chain ' + (net.chainId || '?');

  function rpcCall(method, params) {
    if (!rpc) return Promise.reject(new Error('no rpc configured'));
    return fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: method, params: params || [] }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j.error) throw new Error(j.error.message || 'rpc error'); return j.result; });
  }

  var tbody = document.getElementById('contracts');
  (cfg.contracts || []).forEach(function (c) {
    var tr = document.createElement('tr');
    var addr = explorer ? '<a href="' + explorer + '/address/' + c.address + '">' + c.address + '</a>' : c.address;
    tr.innerHTML = '<td>' + c.name + '</td><td class="addr">' + addr + '</td><td>' + c.role + '</td><td class="code" data-code="' + c.address + '">UNKNOWN</td>';
    tbody.appendChild(tr);
  });

  var ad = document.getElementById('adapters');
  (cfg.adapters || []).forEach(function (a) {
    var p = document.createElement('p');
    p.innerHTML = '<span class="tag">' + a.status + '</span> <b>' + a.name + '</b> — ' + a.kind + '<br><span class="small">' + a.note + '</span>';
    ad.appendChild(p);
  });

  var Laws = window.SHADDAI_ELYSIUM_LAWS;
  var refusalLog = Laws.createRefusalLog();
  var killSwitch = Laws.createKillSwitch();
  var chainRead = 'unknown';

  function renderRefusals() {
    var el = document.getElementById('refusalLog');
    if (!el) return;
    el.textContent = refusalLog.entries.length
      ? refusalLog.entries.map(function (e) { return '#' + e.seq + ' ' + e.at + ' ' + e.code + ' — ' + e.reason; }).join('\n')
      : 'No refusals logged.';
  }
  function renderKillSwitch() {
    var el = document.getElementById('ksState');
    if (el) el.textContent = killSwitch.engaged ? 'ENGAGED (' + killSwitch.reason + ')' : 'clear';
  }

  function setLive(text, cls) {
    ['liveTag', 'protoTag'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.textContent = text; el.className = cls; }
    });
  }
  function refresh() {
    rpcCall('eth_chainId').then(function (hex) {
      var id = parseInt(hex, 16);
      if (id === net.chainId) {
        chainRead = 'ok';
        document.getElementById('chainId').textContent = id + ' ✓';
        setLive('LIVE read: ok', 'tag ok');
      } else {
        chainRead = 'mismatch';
        document.getElementById('chainId').textContent = id + ' (MISMATCH — fail closed)';
        setLive('LIVE read: MISMATCH — fail closed', 'tag bad');
      }
    }).catch(function () {
      chainRead = 'unknown';
      document.getElementById('chainId').textContent = 'UNKNOWN';
      setLive('LIVE read: UNKNOWN', 'tag bad');
    });
    rpcCall('eth_blockNumber').then(function (hex) {
      document.getElementById('blockNum').textContent = parseInt(hex, 16);
    }).catch(function () { document.getElementById('blockNum').textContent = 'UNKNOWN'; });
    (cfg.contracts || []).forEach(function (c) {
      rpcCall('eth_getCode', [c.address, 'latest']).then(function (code) {
        var el = document.querySelector('[data-code="' + c.address + '"]');
        if (el) el.textContent = code && code !== '0x' ? 'deployed ✓' : 'NO CODE';
      }).catch(function () {});
    });
  }
  document.getElementById('refresh').addEventListener('click', refresh);
  refresh();

  function quote() {
    var amt = parseFloat(document.getElementById('amt').value);
    var pc = cfg.poolConfig || {};
    var laneEl = document.getElementById('laneCost'), pubEl = document.getElementById('pubCost'), savEl = document.getElementById('saving');
    if (!(amt > 0) || !(pc.baseFeePips > 0) || !(pc.agentFeePips >= 0)) {
      // Fail closed in the display too: an unprovable cost reads UNKNOWN,
      // never a stale or invented number.
      laneEl.textContent = 'UNKNOWN'; pubEl.textContent = 'UNKNOWN'; savEl.textContent = 'UNKNOWN';
      return;
    }
    var lane = Laws.laneFeeUsd(amt, pc.agentFeePips), pub = Laws.laneFeeUsd(amt, pc.baseFeePips);
    laneEl.textContent = '$' + lane.toFixed(4);
    pubEl.textContent = '$' + pub.toFixed(4);
    savEl.textContent = '$' + (pub - lane).toFixed(4);
  }
  document.getElementById('amt').addEventListener('input', quote); quote();

  document.getElementById('prep').addEventListener('click', function () {
    var result = Laws.evaluatePrepare({
      amountUsd: parseFloat(document.getElementById('amt').value),
      leverage: parseFloat(document.getElementById('lev').value),
      priceImpactPct: parseFloat(document.getElementById('impact').value),
      costAcknowledged: document.getElementById('costAck').checked === true,
    }, {
      killSwitchEngaged: killSwitch.engaged,
      killSwitchReason: killSwitch.reason,
      laneFeePips: (cfg.poolConfig || {}).agentFeePips,
      network: netName,
      chainId: net.chainId,
      chainRead: chainRead,
      log: refusalLog,
    });
    renderRefusals();
    document.getElementById('intentOut').textContent = JSON.stringify(
      result.ok ? result.intent : { status: result.status, code: result.code, reason: result.reason, refusal: result.refusal }, null, 2);
  });

  document.getElementById('ksEngage').addEventListener('click', function () {
    Laws.engageKillSwitch(killSwitch, 'engaged from dashboard');
    renderKillSwitch();
  });
  document.getElementById('ksRelease').addEventListener('click', function () {
    var r = Laws.releaseKillSwitch(killSwitch, document.getElementById('ksOwnerConfirm').checked === true, null, refusalLog);
    if (r.ok) document.getElementById('ksOwnerConfirm').checked = false;
    renderKillSwitch();
    renderRefusals();
  });
  renderKillSwitch();
  renderRefusals();

  // Unsigned transaction emission (SIM / paper-then-sign). Selectors
  // verified 2026-12-02 in live bytecode (block 15391964). Encoding
  // only — no wallet connect, no signing, no broadcast from this page.
  var TX = {
    factory: '0x6f043507729D617c78235dE20Bd4812b44be5E46',
    agentLaneHook: '0x98e560081FE827BB718160a0fe5530E87331E0C4',
    hermesHook: '0x36c08b0DFc91Ce8a0d47957bC428981F9939a0C0',
    poolManager: '0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1',
    selCreate: '0xefc81a8c', selSetPool: '0x3cd93105', selSwap: '0xb43aa260',
    selRegister: '0xfef2673f', selInitialize: '0x6276cbbe',
  };
  function txOut(obj) { document.getElementById('txOut').textContent = JSON.stringify(obj, null, 2); }
  function isAddr(v) { return /^0x[0-9a-fA-F]{40}$/.test(v || ''); }
  function wAddr(v) { return v.toLowerCase().replace(/^0x/, '').padStart(64, '0'); }
  function wUint(v) {
    try { var b = BigInt(v); if (b < 0n) return null; return b.toString(16).padStart(64, '0'); } catch (e) { return null; }
  }
  function wInt(v) {
    try { var b = BigInt(v); return (b < 0n ? (1n << 256n) + b : b).toString(16).padStart(64, '0'); } catch (e) { return null; }
  }
  function wBool(v) { return (v ? '1' : '0').padStart(64, '0'); }
  function poolKeyWords(hooks) {
    var c0 = document.getElementById('txC0').value.trim();
    var c1 = document.getElementById('txC1').value.trim();
    var fee = wUint(document.getElementById('txFee').value);
    var tick = wInt(document.getElementById('txTick').value);
    if (!isAddr(c0) || !isAddr(c1) || !fee || !tick) return null;
    try { if (BigInt(c0) >= BigInt(c1)) return null; } catch (e) { return null; }
    return wAddr(c0) + wAddr(c1) + fee + tick + wAddr(hooks);
  }
  function accountGate() {
    var account = document.getElementById('txAccount').value.trim();
    var exists = document.getElementById('txAccountExists').checked === true;
    if (!isAddr(account) || !exists) return null;
    return account;
  }
  function unsignedTx(to, method, data) {
    return { kind: 'unsigned-tx', chainId: 99901, to: to, value: '0', method: method, data: data, calldata: data,
      signable: true, signing: 'user-wallet-only', label: 'SIM',
      execution: 'none — unsigned transaction prepared for wallet review; no keys, no signing, no broadcast' };
  }
  function txBlocked(blockers) {
    txOut({ status: 'UNKNOWN', label: 'SIM', signable: false, blockers: blockers,
      execution: 'none — no unsigned transaction emitted; stale or unproven inputs fail closed' });
  }
  document.getElementById('txCreate').addEventListener('click', function () {
    if (killSwitch.engaged) return txBlocked(['kill-switch-clear']);
    txOut(unsignedTx(TX.factory, 'create()', TX.selCreate));
  });
  document.getElementById('txSetPool').addEventListener('click', function () {
    var account = accountGate(); var key = poolKeyWords(TX.agentLaneHook);
    if (killSwitch.engaged) return txBlocked(['kill-switch-clear']);
    if (!account) return txBlocked(['mandate-account-unknown']);
    if (!key) return txBlocked(['pool-key']);
    txOut(unsignedTx(account, 'setPool((address,address,uint24,int24,address),bool,bool,uint64)',
      TX.selSetPool + key + wBool(true) + wBool(false) + wUint(0)));
  });
  document.getElementById('txSwap').addEventListener('click', function () {
    var account = accountGate(); var key = poolKeyWords(TX.agentLaneHook);
    var amountIn = wUint(document.getElementById('txAmountIn').value.trim());
    var minOut = wUint(document.getElementById('txMinOut').value.trim());
    var deadline = wUint(document.getElementById('txDeadline').value);
    var brakes = document.getElementById('txBrakesClear').checked === true;
    if (killSwitch.engaged) return txBlocked(['kill-switch-clear']);
    if (!account) return txBlocked(['mandate-account-unknown']);
    if (!brakes) return txBlocked(['brakes-clear']);
    if (!key || !amountIn || !minOut || !deadline) return txBlocked(['swap-inputs']);
    txOut(unsignedTx(account, 'swap((address,address,uint24,int24,address),bool,uint256,uint256,uint256)',
      TX.selSwap + key + wBool(document.getElementById('txZeroForOne').checked === true) + amountIn + minOut + deadline));
  });
  document.getElementById('txSister').addEventListener('click', function () {
    var sister = poolKeyWords(TX.hermesHook);
    var main = poolKeyWords('0x0000000000000000000000000000000000000000');
    if (killSwitch.engaged) return txBlocked(['kill-switch-clear']);
    if (!sister || !main) return txBlocked(['pool-key']);
    txOut({ status: 'sister-register-prepared', label: 'SIM', signable: true,
      note: 'Register on Hermes first; initialize at the main pool sqrt price and seed from your wallet next. Main-pool liveness/price must be proven before signing.',
      tx: unsignedTx(TX.hermesHook, 'register((address,address,uint24,int24,address),(address,address,uint24,int24,address),bool)',
        TX.selRegister + sister + main + wBool(true)) });
  });
})();
