/** All money in the app is integer paise. These helpers never use floating-point maths on money. */

export function formatINR(paise: number, opts: { showPaise?: boolean } = {}): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const p = abs % 100;
  const showPaise = opts.showPaise ?? p !== 0;
  const r = new Intl.NumberFormat('en-IN').format(rupees);
  const tail = showPaise ? `.${String(p).padStart(2, '0')}` : '';
  return `${neg ? '-' : ''}₹${r}${tail}`;
}

/** "250", "250.5", "250.50" -> paise (integer). Extra decimals are truncated. */
export function toPaise(input: string): number {
  const [w = '0', f = ''] = input.split('.');
  return parseInt(w || '0', 10) * 100 + parseInt((f + '00').slice(0, 2), 10);
}
