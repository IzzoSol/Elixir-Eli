'use strict';
// Shaddai Elixir seat pricing — original, honest fee constant.
//
// Model: a free proof seat ($0 if the user never signs), pay only on
// action clicks, and an optional monthly seat only after a live
// mandate with volume exists. Fees are offchain USDC click fees.
// Elixir never skims Troy's protocol gap and never launches a pad
// coin; the fee constant below is the whole price, shown before any
// action is prepared.

const CLICK_FEES_USD = Object.freeze({
  create: 5,
  sister: 8,
  alert: 3,
  hoursPack: 15,
});
const OPTIONAL_SEAT_MONTHLY_USD = 40;
const FREE_PROOF_SEAT = Object.freeze([
  'tg-bot', 'dashboard', 'oracle-green-unknown', 'paper-sim', 'health-card',
]);

function quoteSeat(args) {
  const a = args || {};
  const action = typeof a.action === 'string' ? a.action : null;
  const hasLiveMandate = a.hasLiveMandate === true;
  const hasVolume = typeof a.volumeUsd === 'number' && Number.isFinite(a.volumeUsd) && a.volumeUsd > 0;

  let clickFeeUsd = 0;
  let actionKnown = true;
  if (action === null || action === 'proof') {
    clickFeeUsd = 0;
  } else if (Object.prototype.hasOwnProperty.call(CLICK_FEES_USD, action)) {
    clickFeeUsd = CLICK_FEES_USD[action];
  } else {
    actionKnown = false;
  }

  const seatEligible = hasLiveMandate && hasVolume;
  return {
    ok: actionKnown,
    status: actionKnown ? 'seat-quoted' : 'unknown',
    label: 'SIM',
    execution: 'none — pricing quote only; no charge, no signing, no broadcast',
    freeProofSeat: { priceUsd: 0, includes: [...FREE_PROOF_SEAT], note: '$0 if they never sign.' },
    clickFeeUsd: actionKnown ? clickFeeUsd : null,
    clickFeesUsd: { ...CLICK_FEES_USD },
    optionalSeat: {
      eligible: seatEligible,
      monthlyUsd: seatEligible ? OPTIONAL_SEAT_MONTHLY_USD : null,
      note: seatEligible
        ? 'Optional $40/mo seat after a live mandate with volume.'
        : 'Seat unlocks only after a live mandate with volume; proof seat stays free.',
    },
    feeSource: 'offchain-usdc',
    troyGapSkim: false,
    padCoin: false,
    walletConnect: 'dashboard-only',
    frontDoor: 'tg-bot',
    proofRoom: 'dashboard',
    blockers: actionKnown ? [] : ['action-known'],
  };
}

module.exports = { quoteSeat, CLICK_FEES_USD, OPTIONAL_SEAT_MONTHLY_USD, FREE_PROOF_SEAT };
