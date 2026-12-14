/**
 * Native XML SpreadsheetML Multi-Sheet Excel Generator
 * Compatible with Microsoft Excel, Apple Numbers, Google Sheets, LibreOffice.
 * Generates 13 dedicated worksheets with styled headers, zebra striping,
 * summary total rows, and decimal-safe formatting.
 */

const FORMULA_TRIGGER_RE = /^[\u0000-\u0020]*[=+\-@\t\r]/;

export function sanitizeSpreadsheetFormulaCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str === '-') return str;
  if (FORMULA_TRIGGER_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '0';
  }
  const safe = sanitizeSpreadsheetFormulaCell(value).replace(/"/g, '""');
  return `"${safe}"`;
}

export function escapeXml(unsafe: unknown): string {
  if (unsafe === null || unsafe === undefined) return '';
  const str = String(unsafe);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface ExcelSheetColumn {
  title: string;
  key: string;
  type: 'String' | 'Number' | 'DateTime';
  width?: number;
}

export interface ExcelSheetData {
  id?: string;
  name: string;
  columns: ExcelSheetColumn[];
  rows: Record<string, any>[];
  includeTotals?: boolean;
}

export interface SpreadsheetMLOptions {
  zebraStriping?: boolean;
  includeTotalsRow?: boolean;
  currencySymbol?: string;
  dateFormat?: string;
  omitEmptySheets?: boolean;
  sheetFilter?: string[]; // IDs or names of allowed sheets
}

export function generateSpreadsheetML(
  sheets: ExcelSheetData[],
  options: SpreadsheetMLOptions = {}
): string {
  const {
    zebraStriping = true,
    includeTotalsRow = true,
    currencySymbol = '₹',
    omitEmptySheets = false,
    sheetFilter,
  } = options;

  // Filter sheets by sheetFilter and omitEmptySheets
  let filteredSheets = sheets;
  if (sheetFilter && sheetFilter.length > 0) {
    const filterSet = new Set(sheetFilter.map((s) => s.toLowerCase()));
    filteredSheets = filteredSheets.filter(
      (s) =>
        (s.id && filterSet.has(s.id.toLowerCase())) ||
        filterSet.has(s.name.toLowerCase())
    );
  }

  if (omitEmptySheets) {
    filteredSheets = filteredSheets.filter((s) => s.rows && s.rows.length > 0);
  }

  // Ensure at least one sheet exists
  if (filteredSheets.length === 0 && sheets.length > 0) {
    filteredSheets = [sheets[0]];
  }

  const styles = `
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Center" />
      <Borders />
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Color="#000000" />
      <Interior />
      <NumberFormat />
      <Protection />
    </Style>
    <Style ss:ID="HeaderStyle">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" />
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#0071E3" />
      </Borders>
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF" />
      <Interior ss:Color="#0071E3" ss:Pattern="Solid" />
    </Style>
    <Style ss:ID="CurrencyStyle">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center" />
      <NumberFormat ss:Format="${escapeXml(currencySymbol)}#,##0.00" />
    </Style>
    <Style ss:ID="DateStyle">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" />
      <NumberFormat ss:Format="yyyy-mm-dd hh:mm" />
    </Style>
    <Style ss:ID="BoldRow">
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" />
    </Style>
    <Style ss:ID="ZebraRow">
      <Alignment ss:Vertical="Center" />
      <Interior ss:Color="#F7F9FC" ss:Pattern="Solid" />
    </Style>
    <Style ss:ID="TotalRow">
      <Alignment ss:Vertical="Center" />
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0071E3" />
        <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#0071E3" />
      </Borders>
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#0051D5" />
      <Interior ss:Color="#EBF3FC" ss:Pattern="Solid" />
    </Style>
    <Style ss:ID="TotalNumberCell">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center" />
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0071E3" />
        <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#0071E3" />
      </Borders>
      <Font ss:FontName="Segoe UI" ss:Size="10" ss:Bold="1" ss:Color="#0051D5" />
      <Interior ss:Color="#EBF3FC" ss:Pattern="Solid" />
      <NumberFormat ss:Format="${escapeXml(currencySymbol)}#,##0.00" />
    </Style>
  </Styles>
  `;

  let worksheetsXml = '';

  for (const sheet of filteredSheets) {
    // Sanitize sheet name: max 31 chars, no invalid chars
    const safeName = sheet.name.replace(/[:\\/?*\[\]]/g, '').slice(0, 31) || 'Sheet';

    let colsXml = '';
    for (const col of sheet.columns) {
      const width = col.width || 120;
      colsXml += `<Column ss:Width="${width}" />\n`;
    }

    let headerRow = '<Row ss:Height="24" ss:StyleID="HeaderStyle">\n';
    for (const col of sheet.columns) {
      headerRow += `  <Cell><Data ss:Type="String">${escapeXml(col.title)}</Data></Cell>\n`;
    }
    headerRow += '</Row>\n';

    // Track column totals for numeric columns
    const colTotals: Record<string, number> = {};
    const hasNumericCols = sheet.columns.some((c) => c.type === 'Number');
    if (hasNumericCols) {
      for (const col of sheet.columns) {
        if (col.type === 'Number') {
          colTotals[col.key] = 0;
        }
      }
    }

    let dataRows = '';
    sheet.rows.forEach((row, rowIdx) => {
      const isZebra = zebraStriping && rowIdx % 2 === 1;
      const rowStyle = isZebra ? ' ss:StyleID="ZebraRow"' : '';

      dataRows += `<Row ss:Height="19"${rowStyle}>\n`;
      for (const col of sheet.columns) {
        const val = row[col.key];
        if (val === null || val === undefined || val === '') {
          dataRows += '  <Cell><Data ss:Type="String">-</Data></Cell>\n';
        } else if (col.type === 'Number') {
          const parsed = typeof val === 'number' ? val : parseFloat(val);
          const num = Number.isFinite(parsed) ? parsed : 0;
          if (colTotals[col.key] !== undefined) {
            colTotals[col.key] += num;
          }
          dataRows += `  <Cell><Data ss:Type="Number">${num}</Data></Cell>\n`;
        } else {
          dataRows += `  <Cell><Data ss:Type="String">${escapeXml(sanitizeSpreadsheetFormulaCell(val))}</Data></Cell>\n`;
        }
      }
      dataRows += '</Row>\n';
    });

    // Add Summary Totals Row if requested and sheet has rows & numeric columns
    let totalRowXml = '';
    if (
      includeTotalsRow &&
      sheet.includeTotals !== false &&
      sheet.rows.length > 0 &&
      hasNumericCols
    ) {
      totalRowXml = '<Row ss:Height="22" ss:StyleID="TotalRow">\n';
      let labeledFirst = false;
      for (const col of sheet.columns) {
        if (col.type === 'Number') {
          const total = colTotals[col.key] || 0;
          totalRowXml += `  <Cell ss:StyleID="TotalNumberCell"><Data ss:Type="Number">${total.toFixed(2)}</Data></Cell>\n`;
        } else if (!labeledFirst) {
          totalRowXml += `  <Cell><Data ss:Type="String">Total (${sheet.rows.length} records)</Data></Cell>\n`;
          labeledFirst = true;
        } else {
          totalRowXml += '  <Cell><Data ss:Type="String">-</Data></Cell>\n';
        }
      }
      totalRowXml += '</Row>\n';
    }

    worksheetsXml += `
    <Worksheet ss:Name="${escapeXml(safeName)}">
      <Table>
        ${colsXml}
        ${headerRow}
        ${dataRows}
        ${totalRowXml}
      </Table>
      <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
        <Selected />
        <FreezePanes />
        <FrozenNoSplit />
        <SplitHorizontal>1</SplitHorizontal>
        <TopRowBottomPane>1</TopRowBottomPane>
        <ActivePane>2</ActivePane>
        <Panes>
          <Pane>
            <Number>3</Number>
          </Pane>
          <Pane>
            <Number>2</Number>
          </Pane>
        </Panes>
        <ProtectObjects>False</ProtectObjects>
        <ProtectScenarios>False</ProtectScenarios>
      </WorksheetOptions>
    </Worksheet>
    `;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Author>Personal Finance</Author>
  <Created>${new Date().toISOString()}</Created>
  <Company>Personal Finance App</Company>
 </DocumentProperties>
 ${styles}
 ${worksheetsXml}
</Workbook>`;
}

export function downloadSpreadsheetFile(content: string, filename: string) {
  const blob = new Blob([content], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Builds the streamlined QuickSheet data representation
 * (Executive Summary + Account Balances + Top Categories + Recent Activity)
 */
export function buildQuickSheetData(params: {
  userName: string;
  wallets: { name: string; balancePaise: number; type: string }[];
  transactions: {
    date: string;
    amountPaise: number;
    type: string;
    categoryName?: string;
    walletName?: string;
    description?: string;
  }[];
  categorySpendBreakdown: { name: string; totalPaise: number; percentage: number }[];
  summary: {
    totalNetWorthPaise: number;
    availableCashPaise: number;
    reservedSavingsPaise: number;
    investmentsPaise: number;
    monthlyIncomePaise: number;
    monthlyExpensePaise: number;
  };
}): ExcelSheetData[] {
  const { userName, wallets, transactions, categorySpendBreakdown, summary } = params;

  // Sheet 1: Executive Financial Summary & Balances
  const summarySheet: ExcelSheetData = {
    id: 'quicksheet-summary',
    name: 'QuickSheet Summary',
    includeTotals: false,
    columns: [
      { title: 'Metric / Account', key: 'label', type: 'String', width: 220 },
      { title: 'Value / Balance (₹)', key: 'amount', type: 'Number', width: 160 },
      { title: 'Classification', key: 'type', type: 'String', width: 140 },
      { title: 'Notes', key: 'notes', type: 'String', width: 240 },
    ],
    rows: [
      {
        label: '=== WEALTH OVERVIEW ===',
        amount: (summary.totalNetWorthPaise / 100).toFixed(2),
        type: 'Total Net Worth',
        notes: `Report generated for ${userName} on ${new Date().toLocaleDateString()}`,
      },
      {
        label: 'Liquid Cash in Wallets',
        amount: (summary.availableCashPaise / 100).toFixed(2),
        type: 'Liquid Asset',
        notes: 'Readily spendable in bank/wallets',
      },
      {
        label: 'Reserved in Savings Goals',
        amount: (summary.reservedSavingsPaise / 100).toFixed(2),
        type: 'Protected Savings',
        notes: 'Target funds committed to goals',
      },
      {
        label: 'Investments & Portfolios',
        amount: (summary.investmentsPaise / 100).toFixed(2),
        type: 'Market Asset',
        notes: 'Stocks, mutual funds, gold/silver',
      },
      {
        label: 'Month Income to Date',
        amount: (summary.monthlyIncomePaise / 100).toFixed(2),
        type: 'Cash Flow In',
        notes: 'Current billing cycle',
      },
      {
        label: 'Month Expenses to Date',
        amount: (summary.monthlyExpensePaise / 100).toFixed(2),
        type: 'Cash Flow Out',
        notes: 'Current billing cycle',
      },
      {
        label: 'Net Monthly Savings',
        amount: ((summary.monthlyIncomePaise - summary.monthlyExpensePaise) / 100).toFixed(2),
        type: 'Net Surplus',
        notes: summary.monthlyIncomePaise >= summary.monthlyExpensePaise ? 'Surplus (+)' : 'Deficit (-)',
      },
      // Space and Wallets
      ...wallets.map((w) => ({
        label: `Wallet: ${w.name}`,
        amount: (w.balancePaise / 100).toFixed(2),
        type: `Account (${w.type})`,
        notes: 'Active balance',
      })),
      // Top Spending Categories
      ...categorySpendBreakdown.map((c) => ({
        label: `Expense Category: ${c.name}`,
        amount: (c.totalPaise / 100).toFixed(2),
        type: `${c.percentage.toFixed(1)}% of Expenses`,
        notes: 'Current monthly spend',
      })),
    ],
  };

  // Sheet 2: Recent Activity
  const recentSheet: ExcelSheetData = {
    id: 'quicksheet-activity',
    name: 'Recent Transactions',
    includeTotals: true,
    columns: [
      { title: 'Date', key: 'date', type: 'String', width: 120 },
      { title: 'Type', key: 'type', type: 'String', width: 100 },
      { title: 'Amount (₹)', key: 'amount', type: 'Number', width: 130 },
      { title: 'Category', key: 'category', type: 'String', width: 160 },
      { title: 'Wallet', key: 'wallet', type: 'String', width: 140 },
      { title: 'Description / Payee', key: 'desc', type: 'String', width: 240 },
    ],
    rows: transactions.slice(0, 50).map((t) => ({
      date: new Date(t.date).toLocaleDateString(),
      type: t.type.toUpperCase(),
      amount: (t.amountPaise / 100).toFixed(2),
      category: t.categoryName || 'General',
      wallet: t.walletName || 'Wallet',
      desc: t.description || '-',
    })),
  };

  return [summarySheet, recentSheet];
}
