import { describe, it, expect } from 'vitest';
import {
  generateSpreadsheetML,
  ExcelSheetData,
  buildQuickSheetData,
  escapeCsvCell,
  sanitizeSpreadsheetFormulaCell,
} from './excelExport';

describe('SpreadsheetML Multi-Sheet Excel Generator', () => {
  it('generates a valid XML SpreadsheetML workbook with custom styles', () => {
    const sheets: ExcelSheetData[] = [
      {
        name: 'Dashboard Summary',
        columns: [
          { title: 'Metric', key: 'metric', type: 'String' },
          { title: 'Value', key: 'val', type: 'Number' },
        ],
        rows: [
          { metric: 'Active Wallets', val: 5 },
          { metric: 'Total Net Worth', val: 125000 },
        ],
      },
      {
        name: 'Income Ledger',
        columns: [
          { title: 'Date', key: 'date', type: 'String' },
          { title: 'Amount', key: 'amount', type: 'Number' },
        ],
        rows: [{ date: '2026-11-26', amount: 85000 }],
      },
    ];

    const xml = generateSpreadsheetML(sheets);

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('urn:schemas-microsoft-com:office:spreadsheet');
    expect(xml).toContain('<Worksheet ss:Name="Dashboard Summary">');
    expect(xml).toContain('<Worksheet ss:Name="Income Ledger">');
    expect(xml).toContain('<Data ss:Type="Number">125000</Data>');
    expect(xml).toContain('<Data ss:Type="String">Active Wallets</Data>');
    expect(xml).toContain('FreezePanes');
  });

  it('escapes XML special characters safely in rows and sheet names', () => {
    const sheets: ExcelSheetData[] = [
      {
        name: 'Food & Dining <Special>',
        columns: [{ title: 'Notes & Info', key: 'note', type: 'String' }],
        rows: [{ note: 'Dinner at McDonald\'s & Domino"s <Hot>' }],
      },
    ];

    const xml = generateSpreadsheetML(sheets);

    expect(xml).toContain('&amp;');
    expect(xml).toContain('&lt;');
    expect(xml).toContain('&gt;');
    expect(xml).not.toContain('<Hot>');
  });

  it('generates summary totals row and zebra striping when enabled', () => {
    const sheets: ExcelSheetData[] = [
      {
        name: 'Expenses',
        columns: [
          { title: 'Item', key: 'item', type: 'String' },
          { title: 'Amount', key: 'amt', type: 'Number' },
        ],
        rows: [
          { item: 'Groceries', amt: 2500 },
          { item: 'Fuel', amt: 1200 },
        ],
      },
    ];

    const xml = generateSpreadsheetML(sheets, {
      includeTotalsRow: true,
      zebraStriping: true,
    });

    expect(xml).toContain('TotalRow');
    expect(xml).toContain('TotalNumberCell');
    expect(xml).toContain('<Data ss:Type="Number">3700.00</Data>');
    expect(xml).toContain('ZebraRow');
  });

  it('builds QuickSheet data with executive summary and recent transactions', () => {
    const quickData = buildQuickSheetData({
      userName: 'Alex',
      wallets: [{ name: 'HDFC Bank', balancePaise: 4500000, type: 'bank' }],
      transactions: [
        {
          date: '2026-11-28',
          amountPaise: 125000,
          type: 'expense',
          categoryName: 'Food',
          description: 'Lunch',
        },
      ],
      categorySpendBreakdown: [{ name: 'Food', totalPaise: 125000, percentage: 100 }],
      summary: {
        totalNetWorthPaise: 5000000,
        availableCashPaise: 4500000,
        reservedSavingsPaise: 500000,
        investmentsPaise: 0,
        monthlyIncomePaise: 10000000,
        monthlyExpensePaise: 125000,
      },
    });

    expect(quickData).toHaveLength(2);
    expect(quickData[0].name).toBe('QuickSheet Summary');
    expect(quickData[1].name).toBe('Recent Transactions');

    const xml = generateSpreadsheetML(quickData);
    expect(xml).toContain('QuickSheet Summary');
    expect(xml).toContain('Recent Transactions');
    expect(xml).toContain('50000'); // 5,000,000 / 100
  });

  it('neutralizes CSV and XML formula injection triggers', () => {
    expect(sanitizeSpreadsheetFormulaCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeSpreadsheetFormulaCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeSpreadsheetFormulaCell('-100')).toBe("'-100");
    expect(sanitizeSpreadsheetFormulaCell('@IMPORTXML')).toBe("'@IMPORTXML");
    expect(sanitizeSpreadsheetFormulaCell('\t=1+1')).toBe("'\t=1+1");
    expect(sanitizeSpreadsheetFormulaCell('-')).toBe('-');
    expect(escapeCsvCell('=1+1,"quote"')).toBe('"\'=1+1,""quote"""');

    const sheets: ExcelSheetData[] = [
      {
        name: 'FormulaTest',
        columns: [{ title: 'Desc', key: 'desc', type: 'String' }],
        rows: [{ desc: '=HYPERLINK("http://evil.com")' }],
      },
    ];
    const xml = generateSpreadsheetML(sheets);
    expect(xml).toContain('&apos;=HYPERLINK');
  });
});
