/**
 * Currency Utility for High-Precision Financial Calculations
 * All amounts are stored internally as integer paise (1 Rupee = 100 paise)
 * to avoid floating-point representation bugs.
 */

export function paiseToRupees(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return paise / 100;
}

export function rupeesToPaise(rupees: number | string): number {
  if (typeof rupees === 'string') {
    // Remove currency symbols, commas, spaces
    const cleanStr = rupees.replace(/[^\d.-]/g, '');
    const num = parseFloat(cleanStr);
    if (!Number.isFinite(num)) return 0;
    return Math.round(num * 100);
  }
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

/**
 * Format paise into Indian Rupee format: e.g. ₹1,25,000.00
 * Handles lakhs and crores grouping: ##,##,###.##
 */
export function formatCurrency(
  paise: number,
  options: {
    showPaise?: boolean;
    symbol?: boolean;
    signed?: boolean;
  } = {}
): string {
  const { showPaise = true, symbol = true, signed = false } = options;
  if (!Number.isFinite(paise)) paise = 0;

  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const rupees = Math.floor(absPaise / 100);
  const remainderPaise = absPaise % 100;

  // Indian number grouping logic
  let rupeesStr = rupees.toString();
  let lastThree = rupeesStr.substring(rupeesStr.length - 3);
  const otherNumbers = rupeesStr.substring(0, rupeesStr.length - 3);
  if (otherNumbers !== '') {
    lastThree = ',' + lastThree;
  }
  const formattedRupees =
    otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + lastThree;

  const paiseStr = remainderPaise.toString().padStart(2, '0');
  const formattedAmount = showPaise
    ? `${formattedRupees}.${paiseStr}`
    : formattedRupees;

  const prefix = symbol ? '₹' : '';
  const sign = isNegative ? '-' : signed && paise > 0 ? '+' : '';

  return `${sign}${prefix}${formattedAmount}`;
}

export function formatCompactCurrency(paise: number): string {
  const rupees = Math.abs(paiseToRupees(paise));
  const sign = paise < 0 ? '-' : '';
  if (rupees >= 10000000) {
    return `${sign}₹${(rupees / 10000000).toFixed(2)} Cr`;
  }
  if (rupees >= 100000) {
    return `${sign}₹${(rupees / 100000).toFixed(2)} L`;
  }
  if (rupees >= 1000) {
    return `${sign}₹${(rupees / 1000).toFixed(1)} K`;
  }
  return formatCurrency(paise, { showPaise: false });
}
