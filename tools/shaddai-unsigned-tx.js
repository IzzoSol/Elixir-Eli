'use strict';
// Shaddai unsigned transaction builder for Troy/Elysium — paper-then-sign.
//
// Original Shaddai code. One brain, two wallets, no custody: Shaddai
// thinks, the user signs in their own wallet, Elixir is the Elysium
// hands. This module only encodes unsigned transactions for a wallet
// to review. It holds no keys, signs nothing, broadcasts nothing,
// launches no coin, and skims no protocol gap.
//
// ABI verification (2026-12-02): write signatures were read from the
// Troy mandate/Hermes interface surface and each selector was found
// in live deployed bytecode on Elysium chain 99901 at block 15391964
// via eth_getCode. Troy production source stays read-only reference;
// only interface signatures are used here. Calldata is encoded only
// where that verification holds; everything else fails closed with a
// named blocker. SetPool/swap stay paper until a mandate account
// actually exists onchain.

const { selector, keccak256 } = require('./shaddai-read-roundtrip.js');
const { evaluateAgentCall } = require('./shaddai-agent-leash.js');

const CHAIN_ID = 99901;
const ADDRESSES = {
  mandateFactory: '0x6f043507729D617c78235dE20Bd4812b44be5E46',
  agentLaneHook: '0x98e560081FE827BB718160a0fe5530E87331E0C4',
  hermesHook: '0x36c08b0DFc91Ce8a0d47957bC428981F9939a0C0',
  poolManager: '0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1',
};
const POOL_KEY_TYPE = '(address,address,uint24,int24,address)';
const SIGNATURES = {
  create: 'create()',
  setAgent: 'setAgent(address)',
  setLimits: 'setLimits((uint64,uint64,uint16,uint16,uint32,uint40))',
  setPool: 'setPool(' + POOL_KEY_TYPE + ',bool,bool,uint64)',
  swap: 'swap(' + POOL_KEY_TYPE + ',bool,uint256,uint256,uint256)',
  hermesRegister: 'register(' + POOL_KEY_TYPE + ',' + POOL_KEY_TYPE + ',bool)',
  poolInitialize: 'initialize(' + POOL_KEY_TYPE + ',uint160)',
};
const VERIFIED_ABI = {
  checkedAt: '2026-12-02T12:33:21.160Z',
  chainId: CHAIN_ID,
  block: 15391964,
  method: 'interface signatures read from Troy mandate/Hermes surface; selectors confirmed present in live bytecode via eth_getCode',
  selectors: Object.fromEntries(Object.entries(SIGNATURES).map(([k, s]) => [k, selector(s)])),
  bytecodeBytes: { mandateFactory: 23483, hermesHook: 12264, poolManager: 24009, agentLaneHook: 14462 },
};

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

function isAddress(value, allowZero) {
  return typeof value === 'string' && ADDRESS_RE.test(value) && (allowZero === true || !/^0x0+$/.test(value));
}

function sameAddress(a, b) {
  return isAddress(a, true) && isAddress(b, true) && a.toLowerCase() === b.toLowerCase();
}

function toBigInt(value) {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isInteger(value)) return BigInt(value);
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return BigInt(value.trim());
  return null;
}

function wordUint(value, bits) {
  const v = toBigInt(value);
  if (v === null || v < 0n || v >= (1n << BigInt(bits))) return null;
  return v.toString(16).padStart(64, '0');
}

function wordInt(value, bits) {
  const v = toBigInt(value);
  const min = -(1n << BigInt(bits - 1));
  const max = (1n << BigInt(bits - 1)) - 1n;
  if (v === null || v < min || v > max) return null;
  return (v < 0n ? (1n << 256n) + v : v).toString(16).padStart(64, '0');
}

function wordAddress(value) {
  return isAddress(value, true) ? value.toLowerCase().replace(/^0x/, '').padStart(64, '0') : null;
}

function wordBool(value) {
  return typeof value === 'boolean' ? (value ? '1' : '0').padStart(64, '0') : null;
}

function validatePoolKey(key) {
  const k = key || {};
  const blockers = [];
  if (!isAddress(k.currency0, true)) blockers.push('pool-key-currency0');
  if (!isAddress(k.currency1, false)) blockers.push('pool-key-currency1');
  if (isAddress(k.currency0, true) && isAddress(k.currency1, false)
    && BigInt(k.currency0) >= BigInt(k.currency1)) blockers.push('pool-key-currency-order');
  if (wordUint(k.fee, 24) === null) blockers.push('pool-key-fee');
  if (wordInt(k.tickSpacing, 24) === null || toBigInt(k.tickSpacing) === 0n) blockers.push('pool-key-tick-spacing');
  if (!isAddress(k.hooks, true)) blockers.push('pool-key-hooks');
  return blockers;
}

function encodePoolKey(key) {
  if (validatePoolKey(key).length) return null;
  return wordAddress(key.currency0) + wordAddress(key.currency1)
    + wordUint(key.fee, 24) + wordInt(key.tickSpacing, 24) + wordAddress(key.hooks);
}

function poolId(key) {
  const encoded = encodePoolKey(key);
  if (!encoded) return null;
  return '0x' + keccak256(Buffer.from(encoded, 'hex')).toString('hex');
}

function encodeLimits(limits) {
  const l = limits || {};
  const words = [
    wordUint(l.maxTradeUsd1e6, 64), wordUint(l.maxDailyUsd1e6, 64),
    wordUint(l.maxSlippageBps, 16), wordUint(l.maxDrawdownBps, 16),
    wordUint(l.cooldownSeconds, 32), wordUint(l.expiry, 40),
  ];
  return words.every((w) => w !== null) ? words.join('') : null;
}

function tx(to, signature, data, extra) {
  return Object.assign({
    kind: 'unsigned-tx',
    chainId: CHAIN_ID,
    to,
    value: '0',
    method: signature,
    selector: selector(signature),
    data,
    calldata: data,
    signable: true,
    signing: 'user-wallet-only',
    label: 'SIM',
    execution: 'none — unsigned transaction prepared for wallet review; no keys, no signing, no broadcast',
  }, extra || {});
}

function blocked(status, blockers, extra) {
  return Object.assign({
    ok: false,
    status,
    label: 'SIM',
    execution: 'none — no unsigned transaction emitted; no keys, no signing, no broadcast',
    signable: false,
    tx: null,
    blockers,
    abi: VERIFIED_ABI,
  }, extra || {});
}

function buildCreateTx(args) {
  const a = args || {};
  const blockers = [];
  if (a.owner !== undefined && !isAddress(a.owner, false)) blockers.push('owner-address');
  const value = a.valueWei === undefined ? '0' : a.valueWei;
  if (wordUint(value, 256) === null) blockers.push('value-wei');
  if (blockers.length) return blocked('create-tx-blocked', blockers);
  const data = selector(SIGNATURES.create);
  return {
    ok: true,
    status: 'unsigned-create-tx-prepared',
    label: 'SIM',
    execution: 'none — unsigned transaction prepared for wallet review; no keys, no signing, no broadcast',
    signable: true,
    tx: tx(ADDRESSES.mandateFactory, SIGNATURES.create, data, { value: String(toBigInt(value)) }),
    returns: 'MandateAccount (owner is msg.sender; AccountCreated names the account)',
    setupNext: ['setAgent(address)', 'setLimits((uint64,uint64,uint16,uint16,uint32,uint40))', 'setPool(PoolKey,bool,bool,uint64)'],
    blockers: [],
    abi: VERIFIED_ABI,
  };
}

function accountGate(a) {
  const blockers = [];
  if (!isAddress(a.account, false)) blockers.push('mandate-account-address');
  if (a.accountExists !== true) blockers.push('mandate-account-unknown');
  return blockers;
}

function buildSetAgentTx(args) {
  const a = args || {};
  const blockers = accountGate(a);
  if (!isAddress(a.agent, false)) blockers.push('agent-address');
  if (blockers.length) return blocked('set-agent-tx-blocked', blockers);
  const data = selector(SIGNATURES.setAgent) + wordAddress(a.agent);
  return { ok: true, status: 'unsigned-set-agent-tx-prepared', label: 'SIM', execution: 'none — unsigned transaction prepared for wallet review; no keys, no signing, no broadcast', signable: true, tx: tx(a.account, SIGNATURES.setAgent, data), blockers: [], abi: VERIFIED_ABI };
}

function buildSetLimitsTx(args) {
  const a = args || {};
  const blockers = accountGate(a);
  const encoded = encodeLimits(a.limits);
  if (!encoded) blockers.push('limits-encoding');
  if (blockers.length) return blocked('set-limits-tx-blocked', blockers);
  const data = selector(SIGNATURES.setLimits) + encoded;
  return { ok: true, status: 'unsigned-set-limits-tx-prepared', label: 'SIM', execution: 'none — unsigned transaction prepared for wallet review; no keys, no signing, no broadcast', signable: true, tx: tx(a.account, SIGNATURES.setLimits, data), blockers: [], abi: VERIFIED_ABI };
}

function buildSetPoolTx(args) {
  const a = args || {};
  const blockers = accountGate(a);
  blockers.push(...validatePoolKey(a.key));
  if (a.key && !sameAddress(a.key.hooks, ADDRESSES.agentLaneHook)) blockers.push('pool-key-agent-lane-hook');
  const allowed = a.allowed === undefined ? true : a.allowed;
  const unpricedOk = a.unpricedOk === undefined ? false : a.unpricedOk;
  const maxUnpricedUsd = a.maxUnpricedUsd === undefined ? 0 : a.maxUnpricedUsd;
  if (typeof allowed !== 'boolean' || typeof unpricedOk !== 'boolean' || wordUint(maxUnpricedUsd, 64) === null) blockers.push('set-pool-params');
  if (blockers.length) return blocked('set-pool-tx-blocked', blockers, { poolId: poolId(a.key) });
  const data = selector(SIGNATURES.setPool) + encodePoolKey(a.key) + wordBool(allowed) + wordBool(unpricedOk) + wordUint(maxUnpricedUsd, 64);
  return { ok: true, status: 'unsigned-set-pool-tx-prepared', label: 'SIM', execution: 'none — unsigned transaction prepared for wallet review; no keys, no signing, no broadcast', signable: true, tx: tx(a.account, SIGNATURES.setPool, data), poolId: poolId(a.key), blockers: [], abi: VERIFIED_ABI };
}

function buildSwapTx(args) {
  const a = args || {};
  const blockers = accountGate(a);
  blockers.push(...validatePoolKey(a.key));
  if (typeof a.zeroForOne !== 'boolean') blockers.push('zero-for-one');
  if (wordUint(a.amountIn, 256) === null || toBigInt(a.amountIn) <= 0n) blockers.push('amount-in');
  if (wordUint(a.minOut, 256) === null || toBigInt(a.minOut) <= 0n) blockers.push('min-out');
  if (wordUint(a.deadline, 256) === null || toBigInt(a.deadline) <= 0n) blockers.push('deadline');
  if (typeof a.nowSeconds === 'number' && toBigInt(a.deadline) !== null && toBigInt(a.deadline) <= BigInt(Math.floor(a.nowSeconds))) blockers.push('deadline-future');
  if (!a.brakes || a.brakes.clear !== true) blockers.push('brakes-clear');
  let leash = null;
  if (a.scope) {
    leash = evaluateAgentCall({
      scope: a.scope,
      call: { to: a.account, selector: SIGNATURES.swap, usd: a.usd, recipient: a.account, nowSeconds: a.nowSeconds },
    });
    if (!leash.allowed) blockers.push(...leash.blockers);
  }
  if (blockers.length) return blocked('swap-tx-blocked', blockers, { poolId: poolId(a.key), leash });
  const data = selector(SIGNATURES.swap) + encodePoolKey(a.key) + wordBool(a.zeroForOne)
    + wordUint(a.amountIn, 256) + wordUint(a.minOut, 256) + wordUint(a.deadline, 256);
  return {
    ok: true,
    status: 'unsigned-swap-tx-prepared',
    label: 'SIM',
    execution: 'none — unsigned transaction prepared for wallet review; no keys, no signing, no broadcast',
    signable: true,
    tx: tx(a.account, SIGNATURES.swap, data),
    poolId: poolId(a.key),
    caller: 'agent wallet only (mandate gate requires msg.sender == agent); agent can swap, never withdraw',
    leash,
    blockers: [],
    abi: VERIFIED_ABI,
  };
}

function buildSisterTxs(args) {
  const a = args || {};
  const blockers = [];
  blockers.push(...validatePoolKey(a.sisterKey).map((b) => 'sister-' + b));
  blockers.push(...validatePoolKey(a.mainKey).map((b) => 'main-' + b));
  if (a.sisterKey && !sameAddress(a.sisterKey.hooks, ADDRESSES.hermesHook)) blockers.push('sister-key-hermes-hook');
  if (a.mainKey && sameAddress(a.mainKey.hooks, ADDRESSES.hermesHook)) blockers.push('main-key-not-hermes');
  if (a.sisterKey && a.mainKey
    && !(sameAddress(a.sisterKey.currency0, a.mainKey.currency0) && sameAddress(a.sisterKey.currency1, a.mainKey.currency1))) {
    blockers.push('sister-main-currencies-match');
  }
  if (typeof a.quoteIs0 !== 'boolean') blockers.push('quote-is0');
  if (a.mainLive !== true) blockers.push('main-pool-live');
  if (a.mainKey && !sameAddress(a.mainKey.hooks, ZERO_ADDRESS) && a.mainHookApproved !== true) blockers.push('main-hook-approved');
  if (a.sisterInitialized === true) blockers.push('sister-not-initialized');
  const sqrtPrice = a.mainSqrtPriceX96;
  if (wordUint(sqrtPrice, 160) === null || toBigInt(sqrtPrice) <= 0n) blockers.push('main-sqrt-price');
  if (blockers.length) {
    return blocked('sister-txs-blocked', blockers, {
      sisterPoolId: poolId(a.sisterKey),
      mainPoolId: poolId(a.mainKey),
      seed: { status: 'seed-schema-only', signable: false, blockers: ['position-manager-unverified'], note: 'User seeds liquidity from their wallet after register + initialize; no seed calldata is invented.' },
    });
  }
  const txs = [];
  if (a.sisterRegistered !== true) {
    txs.push(tx(ADDRESSES.hermesHook, SIGNATURES.hermesRegister,
      selector(SIGNATURES.hermesRegister) + encodePoolKey(a.sisterKey) + encodePoolKey(a.mainKey) + wordBool(a.quoteIs0),
      { step: 'register-sister' }));
  }
  txs.push(tx(ADDRESSES.poolManager, SIGNATURES.poolInitialize,
    selector(SIGNATURES.poolInitialize) + encodePoolKey(a.sisterKey) + wordUint(sqrtPrice, 160),
    { step: 'initialize-sister-at-main-price' }));
  return {
    ok: true,
    status: 'unsigned-sister-txs-prepared',
    label: 'SIM',
    execution: 'none — unsigned transactions prepared for wallet review; no keys, no signing, no broadcast',
    signable: true,
    txs,
    sisterPoolId: poolId(a.sisterKey),
    mainPoolId: poolId(a.mainKey),
    seed: { status: 'seed-schema-only', signable: false, blockers: ['position-manager-unverified'], note: 'User seeds liquidity from their wallet after register + initialize; no seed calldata is invented.' },
    blockers: [],
    abi: VERIFIED_ABI,
  };
}

module.exports = {
  CHAIN_ID, ADDRESSES, SIGNATURES, VERIFIED_ABI,
  validatePoolKey, encodePoolKey, poolId, encodeLimits,
  buildCreateTx, buildSetAgentTx, buildSetLimitsTx, buildSetPoolTx, buildSwapTx, buildSisterTxs,
};
