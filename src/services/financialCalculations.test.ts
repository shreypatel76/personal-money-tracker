import { describe, it, expect } from 'vitest';
import { paiseToRupees, rupeesToPaise, formatCurrency } from './currency';
import { calculateFinancialSummary, calculateInvestmentMetrics } from './financialCalculations';
import type { Wallet, Transaction, SavingsGoal, Investment } from '../types';

describe('Financial Precision & Currency Tests', () => {
  it('accurately converts between rupees and paise without floating point error', () => {
    expect(rupeesToPaise(125000)).toBe(12500000);
    expect(rupeesToPaise('1,25,000.50')).toBe(12500050);
    expect(rupeesToPaise('0.10')).toBe(10);
    expect(rupeesToPaise('0.20')).toBe(20);
    // 0.10 + 0.20 in integer paise
    expect(rupeesToPaise('0.10') + rupeesToPaise('0.20')).toBe(30);

    expect(paiseToRupees(12500050)).toBe(125000.5);
    expect(paiseToRupees(30)).toBe(0.3);
  });

  it('formats Indian rupee currency with correct lakhs and crores grouping', () => {
    // ₹1,25,000.00
    expect(formatCurrency(12500000)).toBe('₹1,25,000.00');
    // ₹45,000.00
    expect(formatCurrency(4500000)).toBe('₹45,000.00');
    // ₹80,000.00
    expect(formatCurrency(8000000)).toBe('₹80,000.00');
    // ₹8,500.00
    expect(formatCurrency(850000)).toBe('₹8,500.00');
    // ₹4,500.00
    expect(formatCurrency(450000)).toBe('₹4,500.00');
  });

  it('correctly calculates total savings, available, reserved, investments and expenses', () => {
    const wallets: Wallet[] = [
      {
        id: 'w1',
        userId: 'u1',
        name: 'SBI',
        type: 'sbiyono',
        openingBalancePaise: 2500000,
        currentBalancePaise: 2500000,
        isArchived: false,
        isDeleted: false,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'w2',
        userId: 'u1',
        name: 'PhonePe',
        type: 'phonepe',
        openingBalancePaise: 2000000,
        currentBalancePaise: 2000000,
        isArchived: false,
        isDeleted: false,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const savingsGoals: SavingsGoal[] = [];

    const investments: Investment[] = [
      {
        id: 'inv1',
        userId: 'u1',
        category: 'stock',
        name: 'NIFTY ETF',
        quantity: 200,
        averageBuyPricePaise: 25000, // ₹250
        totalInvestedPaise: 5000000, // ₹50,000
        currentPricePerUnitPaise: 28000, // ₹280 -> ₹56,000
        chargesPaise: 0,
        lastPriceUpdate: '',
        isDeleted: false,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'inv2',
        userId: 'u1',
        category: 'gold',
        name: 'Gold',
        quantity: 4,
        averageBuyPricePaise: 537500,
        totalInvestedPaise: 2150000, // ₹21,500
        currentPricePerUnitPaise: 600000, // ₹24,000
        chargesPaise: 0,
        lastPriceUpdate: '',
        isDeleted: false,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const todayStr = new Date().toISOString().split('T')[0];
    const transactions: Transaction[] = [
      {
        id: 't1',
        userId: 'u1',
        type: 'expense',
        amountPaise: 450000, // ₹4,500
        date: todayStr,
        walletId: 'w1',
        paymentMethod: 'UPI',
        description: 'Test expense',
        isDeleted: false,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const summary = calculateFinancialSummary({
      wallets,
      transactions,
      savingsGoals,
      investments,
    });

    expect(summary.availableSavingsPaise).toBe(4500000); // ₹45,000
    expect(summary.totalInvestmentsPaise).toBe(8000000); // ₹80,000
    expect(summary.totalCurrentSavingsPaise).toBe(12500000); // ₹1,25,000
    expect(summary.totalProfitPaise).toBe(850000); // ₹8,500 profit
    expect(summary.monthlyExpensesPaise).toBe(450000); // ₹4,500
  });

  it('calculates investment profit/loss and percentage correctly', () => {
    const inv: Investment = {
      id: 'inv1',
      userId: 'u1',
      category: 'stock',
      name: 'Reliance',
      quantity: 10,
      averageBuyPricePaise: 200000, // ₹2,000/share
      totalInvestedPaise: 2000000, // ₹20,000
      currentPricePerUnitPaise: 250000, // ₹2,500/share -> ₹25,000
      chargesPaise: 10000, // ₹100
      lastPriceUpdate: '',
      isDeleted: false,
      createdAt: '',
      updatedAt: '',
    };

    const metrics = calculateInvestmentMetrics(inv);
    expect(metrics.currentValuePaise).toBe(2500000); // ₹25,000
    expect(metrics.costBasisPaise).toBe(2010000); // ₹20,100
    expect(metrics.profitLossPaise).toBe(490000); // ₹4,900
    expect(metrics.isProfitable).toBe(true);
    expect(metrics.percentage).toBeCloseTo(24.38, 1);
  });
});
