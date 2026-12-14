/**
 * Phone QR Code Export Generator
 * Produces an offline standalone HTML statement formatted for smartphones.
 * When scanned by iPhone or Android camera, it opens an interactive mobile
 * dashboard with a 1-tap "Save as Excel (.xls)" button right on the phone.
 */

import { escapeXml, ExcelSheetData, sanitizeSpreadsheetFormulaCell } from './excelExport';
import { generateQRCodeSVG } from './qrCode';

function escapeHtml(unsafe: unknown): string {
  if (unsafe === null || unsafe === undefined) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScriptTag(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export interface PhoneExportData {
  userName: string;
  generatedAt: string;
  currencySymbol: string;
  netWorth: string;
  liquidCash: string;
  investments: string;
  monthlyIncome: string;
  monthlyExpense: string;
  wallets: { name: string; balance: string; type: string }[];
  recentTransactions: {
    date: string;
    type: string;
    amount: string;
    category: string;
    desc: string;
  }[];
}

export function buildPhoneHtmlStatement(data: PhoneExportData): string {
  const {
    userName,
    generatedAt,
    currencySymbol,
    netWorth,
    liquidCash,
    investments,
    monthlyIncome,
    monthlyExpense,
    wallets,
    recentTransactions,
  } = data;

  const safeCurrencySymbol = escapeXml(currencySymbol);
  const sanitizedRows = recentTransactions.map((r) => ({
    date: sanitizeSpreadsheetFormulaCell(r.date),
    type: sanitizeSpreadsheetFormulaCell(r.type),
    amount: String(r.amount ?? '0'),
    category: sanitizeSpreadsheetFormulaCell(r.category),
    desc: sanitizeSpreadsheetFormulaCell(r.desc),
  }));

  // Embedded client-side script in the mobile page to generate and download Excel directly on phone
  const scriptContent = `
    function escXml(v) {
      return String(v == null ? '' : v)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
    }

    function escCsv(v) {
      var s = String(v == null ? '' : v);
      if (s !== '-' && /^[\\u0000-\\u0020]*[=+\\-@\\t\\r]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    }

    function downloadExcelOnPhone() {
      var xml = '<?xml version="1.0" encoding="UTF-8"?>' +
        '<?mso-application progid="Excel.Sheet"?>' +
        '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" ' +
        'xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
        '<Styles>' +
        '<Style ss:ID="H"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0071E3" ss:Pattern="Solid"/></Style>' +
        '<Style ss:ID="C"><Alignment ss:Horizontal="Right"/><NumberFormat ss:Format="${safeCurrencySymbol}#,##0.00"/></Style>' +
        '</Styles>' +
        '<Worksheet ss:Name="Mobile Statement">' +
        '<Table>' +
        '<Row ss:StyleID="H"><Cell><Data ss:Type="String">Date</Data></Cell><Cell><Data ss:Type="String">Type</Data></Cell><Cell><Data ss:Type="String">Amount (${safeCurrencySymbol})</Data></Cell><Cell><Data ss:Type="String">Category</Data></Cell><Cell><Data ss:Type="String">Description</Data></Cell></Row>';

      var rows = ${safeJsonForScriptTag(sanitizedRows)};
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var numVal = parseFloat(String(r.amount || '0').replace(/,/g, ''));
        if (!isFinite(numVal)) numVal = 0;
        xml += '<Row><Cell><Data ss:Type="String">' + escXml(r.date) + '</Data></Cell><Cell><Data ss:Type="String">' + escXml(r.type) + '</Data></Cell><Cell ss:StyleID="C"><Data ss:Type="Number">' + numVal + '</Data></Cell><Cell><Data ss:Type="String">' + escXml(r.category) + '</Data></Cell><Cell><Data ss:Type="String">' + escXml(r.desc) + '</Data></Cell></Row>';
      }
      xml += '</Table></Worksheet></Workbook>';

      var blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'PersonalFinance_Statement_' + new Date().toISOString().split('T')[0] + '.xls';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    function copyCsvOnPhone() {
      var csv = "Date,Type,Amount,Category,Description\\n";
      var rows = ${safeJsonForScriptTag(sanitizedRows)};
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        csv += escCsv(r.date) + ',' + escCsv(r.type) + ',' + escCsv(r.amount) + ',' + escCsv(r.category) + ',' + escCsv(r.desc) + '\\n';
      }
      navigator.clipboard.writeText(csv).then(function() {
        alert("Statement CSV copied to clipboard!");
      });
    }
  `;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Personal Finance • Mobile Statement</title>
  <style>
    :root {
      --bg: #000000;
      --card: #07080D;
      --card-border: rgba(255, 255, 255, 0.11);
      --text: #FFFFFF;
      --text-sec: #98989D;
      --accent: #0071E3;
      --green: #30D158;
      --red: #FF453A;
    }
    @media (prefers-color-scheme: light) {
      :root {
        --bg: #F5F6F8;
        --card: #FFFFFF;
        --card-border: rgba(0, 0, 0, 0.06);
        --text: #000000;
        --text-sec: #8E8E93;
        --accent: #0071E3;
        --green: #34C759;
        --red: #FF3B30;
      }
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", Roboto, sans-serif;
      padding: 16px;
      -webkit-font-smoothing: antialiased;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--card-border);
    }
    .brand { font-size: 16px; font-weight: 800; letter-spacing: -0.5px; }
    .badge {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      background: rgba(0, 113, 227, 0.15);
      color: var(--accent);
      padding: 3px 8px;
      border-radius: 12px;
    }
    .hero-card {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 20px;
      padding: 18px;
      margin-bottom: 14px;
      box-shadow: 0 4px 16px rgba(0,0,0,0.04);
    }
    .hero-title { font-size: 12px; color: var(--text-sec); font-weight: 600; text-transform: uppercase; }
    .hero-amount { font-size: 32px; font-weight: 800; margin: 4px 0 12px; letter-spacing: -1px; }
    .grid-2 { display: grid; grid-cols: 2; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
    .stat-pill {
      background: rgba(0,0,0,0.03);
      border: 1px solid var(--card-border);
      padding: 10px;
      border-radius: 14px;
    }
    .stat-label { font-size: 10px; color: var(--text-sec); font-weight: 600; }
    .stat-val { font-size: 15px; font-weight: 700; margin-top: 2px; }
    .btn-row { display: flex; gap: 10px; margin-bottom: 16px; }
    .btn {
      flex: 1;
      background: var(--accent);
      color: #fff;
      border: none;
      padding: 12px 14px;
      border-radius: 14px;
      font-size: 13px;
      font-weight: 700;
      text-align: center;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0, 113, 227, 0.3);
    }
    .btn-sec {
      background: var(--card);
      color: var(--text);
      border: 1px solid var(--card-border);
      box-shadow: none;
    }
    .section-title { font-size: 13px; font-weight: 700; margin: 16px 0 8px; color: var(--text-sec); text-transform: uppercase; }
    .wallet-list, .tx-list {
      background: var(--card);
      border: 1px solid var(--card-border);
      border-radius: 18px;
      overflow: hidden;
      margin-bottom: 16px;
    }
    .item-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 14px;
      border-bottom: 1px solid var(--card-border);
      font-size: 13px;
    }
    .item-row:last-child { border-bottom: none; }
    .item-name { font-weight: 600; }
    .item-sub { font-size: 11px; color: var(--text-sec); margin-top: 2px; }
    .item-amt { font-weight: 700; text-align: right; }
    .tx-inc { color: var(--green); }
    .tx-exp { color: var(--text); }
    .footer { text-align: center; font-size: 11px; color: var(--text-sec); margin: 24px 0 12px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">Personal Finance</div>
    <div class="badge">Mobile Statement</div>
  </div>

  <div class="hero-card">
    <div class="hero-title">Total Net Worth</div>
    <div class="hero-amount">${escapeHtml(currencySymbol)}${escapeHtml(netWorth)}</div>
    <div class="grid-2">
      <div class="stat-pill">
        <div class="stat-label">Liquid Cash</div>
        <div class="stat-val">${escapeHtml(currencySymbol)}${escapeHtml(liquidCash)}</div>
      </div>
      <div class="stat-pill">
        <div class="stat-label">Investments</div>
        <div class="stat-val">${escapeHtml(currencySymbol)}${escapeHtml(investments)}</div>
      </div>
      <div class="stat-pill">
        <div class="stat-label">Month Income</div>
        <div class="stat-val tx-inc">+${escapeHtml(currencySymbol)}${escapeHtml(monthlyIncome)}</div>
      </div>
      <div class="stat-pill">
        <div class="stat-label">Month Expenses</div>
        <div class="stat-val tx-exp">-${escapeHtml(currencySymbol)}${escapeHtml(monthlyExpense)}</div>
      </div>
    </div>
  </div>

  <div class="btn-row">
    <button class="btn" onclick="downloadExcelOnPhone()">📥 Save Excel (.xls)</button>
    <button class="btn btn-sec" onclick="copyCsvOnPhone()">📋 Copy CSV</button>
  </div>

  <div class="section-title">Accounts & Wallets</div>
  <div class="wallet-list">
    ${wallets
      .map(
        (w) => `
      <div class="item-row">
        <div>
          <div class="item-name">${escapeHtml(w.name)}</div>
          <div class="item-sub">${escapeHtml(w.type.toUpperCase())}</div>
        </div>
        <div class="item-amt">${escapeHtml(currencySymbol)}${escapeHtml(w.balance)}</div>
      </div>
    `
      )
      .join('')}
  </div>

  <div class="section-title">Recent Transactions</div>
  <div class="tx-list">
    ${recentTransactions
      .slice(0, 20)
      .map(
        (t) => `
      <div class="item-row">
        <div>
          <div class="item-name">${escapeHtml(t.category)}</div>
          <div class="item-sub">${escapeHtml(t.date)} • ${escapeHtml(t.desc)}</div>
        </div>
        <div class="item-amt ${t.type.toLowerCase() === 'income' ? 'tx-inc' : 'tx-exp'}">
          ${t.type.toLowerCase() === 'income' ? '+' : '-'}${escapeHtml(currencySymbol)}${escapeHtml(t.amount)}
        </div>
      </div>
    `
      )
      .join('')}
  </div>

  <div class="footer">
    Private & 100% Offline • Exported for ${escapeHtml(userName)} on ${escapeHtml(generatedAt)}
  </div>

  <script>${scriptContent}</script>
</body>
</html>`;
}

export function generatePhoneQrPayload(
  data: PhoneExportData,
  mode: 'quicksheet' | 'compact' | 'csv' = 'quicksheet'
): { qrText: string; dataUrl: string; svg: string; qrPayload: string } {
  const html = buildPhoneHtmlStatement(data);

  // Encode as self-contained HTML Data URL
  // Base64 encoding unicode safely:
  const encodedHtml = btoa(unescape(encodeURIComponent(html)));
  const dataUrl = `data:text/html;charset=utf-8;base64,${encodedHtml}`;

  let qrText = dataUrl;

  if (mode === 'compact') {
    // Compact JSON for low-density QR scanning
    qrText = JSON.stringify({
      app: 'PersonalFinance',
      v: '27.2',
      u: data.userName,
      nw: data.netWorth,
      c: data.liquidCash,
      i: data.investments,
      in: data.monthlyIncome,
      ex: data.monthlyExpense,
      w: data.wallets.map((w) => ({ n: w.name, b: w.balance })),
      tx: data.recentTransactions.slice(0, 10).map((t) => ({
        d: t.date,
        t: t.type,
        a: t.amount,
        c: t.category,
      })),
    });
  } else if (mode === 'csv') {
    // CSV format
    qrText = `Net Worth: ${data.currencySymbol}${data.netWorth}\nLiquid: ${data.currencySymbol}${data.liquidCash}\nIncome: ${data.currencySymbol}${data.monthlyIncome}\nExpense: ${data.currencySymbol}${data.monthlyExpense}`;
  }

  const qrPayloadForSvg =
    new TextEncoder().encode(qrText).length <= 550
      ? qrText
      : JSON.stringify({
          app: 'PersonalFinance',
          u: data.userName,
          nw: data.netWorth,
          c: data.liquidCash,
          i: data.investments,
          in: data.monthlyIncome,
          ex: data.monthlyExpense,
          w: data.wallets.slice(0, 5).map((w) => [w.name, w.balance]),
        });

  const svg = generateQRCodeSVG(qrPayloadForSvg, 240, '#000000', '#FFFFFF');

  return { qrText, dataUrl, svg, qrPayload: qrPayloadForSvg };
}
