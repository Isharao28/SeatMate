const ROW_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const roundPrice = (value) => Math.round(value * 100) / 100;

const validateLayoutConfig = ({
  rows = 6,
  seatsPerRow = 10,
  vipRows = 1,
  premiumRows = 2,
} = {}) => {
  const parsedRows = Number(rows);
  const parsedCols = Number(seatsPerRow);
  const parsedVip = Number(vipRows);
  const parsedPremium = Number(premiumRows);

  if (!Number.isInteger(parsedRows) || parsedRows < 1 || parsedRows > 26) {
    return { valid: false, message: 'Rows must be an integer between 1 and 26' };
  }
  if (!Number.isInteger(parsedCols) || parsedCols < 1 || parsedCols > 30) {
    return { valid: false, message: 'Seats per row must be an integer between 1 and 30' };
  }
  if (!Number.isInteger(parsedVip) || parsedVip < 0) {
    return { valid: false, message: 'VIP rows must be a non-negative integer' };
  }
  if (!Number.isInteger(parsedPremium) || parsedPremium < 0) {
    return { valid: false, message: 'Premium rows must be a non-negative integer' };
  }
  if (parsedVip + parsedPremium > parsedRows) {
    return {
      valid: false,
      message: 'Combined VIP and Premium rows cannot exceed total rows',
    };
  }

  return {
    valid: true,
    rows: parsedRows,
    seatsPerRow: parsedCols,
    vipRows: parsedVip,
    premiumRows: parsedPremium,
    totalSeats: parsedRows * parsedCols,
  };
};

/**
 * Generates deterministic seat documents for an event layout.
 * Rows near the front/stage are priced as VIP, middle rows as Premium, rear rows as Standard.
 */
const generateSeatsForEvent = ({
  eventId,
  rows = 6,
  seatsPerRow = 10,
  basePrice = 25,
  vipRows = 1,
  premiumRows = 2,
  vipPrice,
  premiumPrice,
  standardPrice,
}) => {
  const safeRows = Math.min(Math.max(Number(rows) || 6, 1), 26);
  const safeCols = Math.min(Math.max(Number(seatsPerRow) || 10, 1), 30);
  const safeVipRows = Math.max(Number(vipRows) || 0, 0);
  const safePremiumRows = Math.max(Number(premiumRows) || 0, 0);
  const base = Number(basePrice);

  const resolvedVipPrice =
    vipPrice !== undefined && vipPrice !== null ? roundPrice(Number(vipPrice)) : roundPrice(base * 1.5);
  const resolvedPremiumPrice =
    premiumPrice !== undefined && premiumPrice !== null
      ? roundPrice(Number(premiumPrice))
      : roundPrice(base * 1.25);
  const resolvedStandardPrice =
    standardPrice !== undefined && standardPrice !== null
      ? roundPrice(Number(standardPrice))
      : roundPrice(base);

  const seats = [];

  for (let r = 0; r < safeRows; r += 1) {
    const rowLetter = ROW_LABELS[r];
    let category = 'standard';
    let seatPrice = resolvedStandardPrice;

    if (r < safeVipRows) {
      category = 'vip';
      seatPrice = resolvedVipPrice;
    } else if (r < safeVipRows + safePremiumRows) {
      category = 'premium';
      seatPrice = resolvedPremiumPrice;
    }

    for (let c = 1; c <= safeCols; c += 1) {
      seats.push({
        eventId,
        seatNumber: `${rowLetter}${c}`,
        row: rowLetter,
        category,
        price: seatPrice,
        status: 'available',
        heldBy: null,
        holdToken: null,
        holdExpiresAt: null,
      });
    }
  }

  return seats;
};

module.exports = { generateSeatsForEvent, validateLayoutConfig };

