import type {
  Wallet,
  Transaction,
  SavingsGoal,
  Investment,
  FinancialSummary,
} from '../types';

export function calculateFinancialSummary(params: {
  wallets: Wallet[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  investments: Investment[];
  currentDate?: Date;
}): FinancialSummary {
  const {
    wallets,
    transactions,
    savingsGoals,
    investments,
    currentDate = new Date(),
  } = params;

  // 1. Available Savings in active wallets
  const availableSavingsPaise = wallets
    .filter((w) => !w.isArchived && !w.isDeleted)
    .reduce((acc, w) => acc + (w.currentBalancePaise || 0), 0);

  // 2. Reserved Savings allocated to active savings goals
  const reservedSavingsPaise = savingsGoals
    .filter((g) => !g.isDeleted && g.status !== 'archived')
    .reduce((acc, g) => acc + (g.currentSavedPaise || 0), 0);

  // 3. Investment Market Value and Unrealized Profit
  let totalInvestmentsPaise = 0;
  let unrealizedProfitPaise = 0;

  for (const inv of investments) {
    if (inv.isDeleted) continue;
    const currentMarketVal = Math.round(inv.quantity * (inv.currentPricePerUnitPaise || 0));
    totalInvestmentsPaise += currentMarketVal;
    const profit = currentMarketVal - (inv.totalInvestedPaise || 0) - (inv.chargesPaise || 0);
    unrealizedProfitPaise += profit;
  }

  // 4. Monthly Expenses and Income (Current Month)
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth(); // 0-indexed

  let monthlyExpensesPaise = 0;
  let monthlyIncomePaise = 0;

  for (const tx of transactions) {
    if (tx.isDeleted) continue;
    if (!tx.date) continue;

    const txDate = new Date(tx.date);
    if (
      txDate.getFullYear() === currentYear &&
      txDate.getMonth() === currentMonth
    ) {
      if (tx.type === 'expense' || tx.type === 'fuel' || tx.type === 'recharge') {
        monthlyExpensesPaise += tx.amountPaise;
      } else if (tx.type === 'income') {
        monthlyIncomePaise += tx.amountPaise;
      }
    }
  }

  // Total current savings = Available wallet balance + Reserved Goal savings + Total Investment holdings
  const totalCurrentSavingsPaise =
    availableSavingsPaise + reservedSavingsPaise + totalInvestmentsPaise;

  const netWorthPaise = totalCurrentSavingsPaise;

  return {
    totalCurrentSavingsPaise,
    availableSavingsPaise,
    reservedSavingsPaise,
    totalInvestmentsPaise,
    totalProfitPaise: unrealizedProfitPaise,
    monthlyExpensesPaise,
    monthlyIncomePaise,
    netWorthPaise,
  };
}

/**
 * Calculates stock / asset profit loss metrics
 */
export function calculateInvestmentMetrics(investment: Investment) {
  const currentValPaise = Math.round(
    investment.quantity * (investment.currentPricePerUnitPaise || 0)
  );
  const costBasisPaise =
    (investment.totalInvestedPaise || 0) + (investment.chargesPaise || 0);
  const profitLossPaise = currentValPaise - costBasisPaise;
  const percentage =
    costBasisPaise > 0 ? (profitLossPaise / costBasisPaise) * 100 : 0;

  return {
    currentValuePaise: currentValPaise,
    costBasisPaise,
    profitLossPaise,
    percentage: Number(percentage.toFixed(2)),
    isProfitable: profitLossPaise >= 0,
  };
}

/**
 * Calculates fuel cost and efficiency
 */
export function calculateFuelMetrics(params: {
  litres: number;
  totalCostPaise: number;
  distanceKm?: number;
}) {
  const { litres, totalCostPaise, distanceKm } = params;
  const pricePerLitrePaise =
    litres > 0 ? Math.round(totalCostPaise / litres) : 0;
  const mileageKmPerLitre =
    distanceKm && litres > 0 ? Number((distanceKm / litres).toFixed(2)) : undefined;
  const costPerKmPaise =
    distanceKm && distanceKm > 0
      ? Math.round(totalCostPaise / distanceKm)
      : undefined;

  return {
    pricePerLitrePaise,
    mileageKmPerLitre,
    costPerKmPaise,
  };
}
