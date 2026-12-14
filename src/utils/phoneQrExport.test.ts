import { describe, it, expect } from 'vitest';
import { buildPhoneHtmlStatement, generatePhoneQrPayload, PhoneExportData } from './phoneQrExport';

describe('Phone QR Export Generator', () => {
  const sampleData: PhoneExportData = {
    userName: 'John Doe',
    generatedAt: '2026-11-28',
    currencySymbol: '₹',
    netWorth: '1,50,000.00',
    liquidCash: '75,000.00',
    investments: '75,000.00',
    monthlyIncome: '1,20,000.00',
    monthlyExpense: '45,000.00',
    wallets: [{ name: 'Salary Account', balance: '75,000.00', type: 'bank' }],
    recentTransactions: [
      {
        date: '2026-11-28',
        type: 'expense',
        amount: '1,200.00',
        category: 'Dining',
        desc: 'Family dinner',
      },
    ],
  };

  it('builds an offline standalone HTML statement with embedded Excel download script', () => {
    const html = buildPhoneHtmlStatement(sampleData);

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Personal Finance • Mobile Statement');
    expect(html).toContain('1,50,000.00');
    expect(html).toContain('downloadExcelOnPhone');
    expect(html).toContain('application/vnd.ms-excel');
    expect(html).toContain('Salary Account');
  });

  it('generates a valid QR payload and vector SVG in quicksheet mode', () => {
    const result = generatePhoneQrPayload(sampleData, 'quicksheet');

    expect(result.dataUrl).toContain('data:text/html;charset=utf-8;base64,');
    expect(result.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(result.svg).toContain('<path d=');
  });

  it('generates compact JSON in compact mode', () => {
    const result = generatePhoneQrPayload(sampleData, 'compact');

    expect(result.qrText).toContain('PersonalFinance');
    expect(result.qrText).toContain('John Doe');
    expect(result.svg).toBeDefined();
  });

  it('escapes HTML, script breakout tags, and formula triggers cleanly', () => {
    const hostileData: PhoneExportData = {
      ...sampleData,
      userName: '<img src=x onerror=alert(1)>',
      wallets: [{ name: '<script>evil()</script>', balance: '100', type: 'bank' }],
      recentTransactions: [
        {
          date: '2026-11-28',
          type: 'expense',
          amount: '50',
          category: 'Food',
          desc: '</script><script>alert(2)</script>=CMD|calc',
        },
      ],
    };

    const html = buildPhoneHtmlStatement(hostileData);
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<script>evil()');
    expect(html).not.toContain('</script><script>alert(2)');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('\\u003c/script\\u003e');
  });
});
