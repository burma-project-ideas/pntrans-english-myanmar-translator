const units = new Map([
  ['$', 'USD'], ['us$', 'USD'], ['usd', 'USD'], ['dollar', 'USD'], ['dollars', 'USD'],
  ['ဒေါ်လာ', 'USD'], ['အမေရိကန်ဒေါ်လာ', 'USD'],
  ['mmk', 'MMK'], ['ks', 'MMK'], ['kyat', 'MMK'], ['kyats', 'MMK'], ['ကျပ်', 'MMK'],
  ['ကျပ်ငွေ', 'MMK'], ['မြန်မာကျပ်', 'MMK'], ['မြန်မာကျပ်ငွေ', 'MMK'],
  ['€', 'EUR'], ['eur', 'EUR'], ['euro', 'EUR'], ['euros', 'EUR'], ['ယူရို', 'EUR'],
  ['£', 'GBP'], ['gbp', 'GBP'], ['ပေါင်စတာလင်', 'GBP'],
  ['฿', 'THB'], ['thb', 'THB'], ['ဘတ်', 'THB'],
  ['%', '%'], ['percent', '%'], ['per cent', '%'], ['ရာခိုင်နှုန်း', '%'],
]);

const scales = new Map([
  ['thousand', 3], ['ထောင်', 3], ['သောင်း', 4], ['သိန်း', 5],
  ['million', 6], ['သန်း', 6], ['billion', 9], ['ဘီလီယံ', 9],
  ['trillion', 12], ['ထရီလီယံ', 12],
]);

const digit = '[0-9၀-၉]';
const sign = '[+\\-−]';
const space = '[\\t\\p{Zs}]';
const groupedDigits = `${digit}{1,3}(?:[,\\u00a0\\u202f]${digit}{3})+`;
const decimal = `(?:${groupedDigits}|${digit}+)(?:\\.${digit}+)?|\\.${digit}+`;
const amountUnit = Array.from(units.keys())
  .sort((left, right) => right.length - left.length)
  .map((unit) => /^[a-z ]+$/u.test(unit)
    ? `(?<![A-Za-z])${unit}(?![A-Za-z])`
    : unit.replaceAll('$', '\\$'))
  .join('|');
const amountScale = Array.from(scales.keys(), (scale) => /^[a-z]+$/u.test(scale)
  ? `${scale}(?![A-Za-z])`
  : scale).join('|');
const valuePattern = new RegExp(
  `(?<signBeforeUnit>(?<!${digit})${sign})?(?<prefix>${amountUnit})${space}*(?<amount>${sign}?(?:${decimal}))` +
  `(?:${space}*(?<prefixScale>${amountScale}))?` +
  `|(?<number>(?:(?<!${digit})${sign})?(?:${decimal}))(?:${space}*(?<suffixScale>${amountScale}))?` +
  `(?:${space}*(?<suffix>${amountUnit}))?`,
  'giu',
);

function normalizeNumber(value, scale) {
  const ascii = value.replace(/[၀-၉]/gu, (digit) => String(digit.codePointAt(0) - 0x1040))
    .replace(/[\u00a0\u202f,]/gu, '')
    .replace('−', '-');
  const [whole, fraction = ''] = ascii.replace(/^[+-]/u, '').split('.');
  // Shift the decimal point as text to preserve exact amounts above Number.MAX_SAFE_INTEGER.
  const digits = whole + fraction;
  const decimalPoint = whole.length + scale;
  const integer = digits.slice(0, decimalPoint).padEnd(decimalPoint, '0').replace(/^0+(?=\d)/u, '') || '0';
  const decimals = digits.slice(decimalPoint).replace(/0+$/u, '');
  const negative = ascii.startsWith('-') && (integer !== '0' || decimals);
  return `${negative ? '-' : ''}${integer}${decimals ? `.${decimals}` : ''}`;
}

function readValues(text) {
  return Array.from(text.matchAll(valuePattern), (match) => {
    const { signBeforeUnit, prefix, amount, number, suffix, prefixScale, suffixScale } = match.groups;
    const value = number ?? (signBeforeUnit && !/^[+\-−]/u.test(amount) ? signBeforeUnit + amount : amount);
    const unit = units.get((prefix ?? suffix ?? '').toLowerCase()) ?? '';
    const scale = scales.get((prefixScale ?? suffixScale)?.toLowerCase()) ?? 0;
    return { raw: match[0], key: `${unit}:${normalizeNumber(value, scale)}` };
  });
}

export function checkNumbers(source, translation) {
  const expected = readValues(source);
  const remaining = new Map();
  for (const { key } of readValues(translation)) {
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }

  const missing = new Map();
  for (const { key, raw } of expected) {
    const available = remaining.get(key) ?? 0;
    if (available) {
      remaining.set(key, available - 1);
    } else {
      missing.set(raw, (missing.get(raw) ?? 0) + 1);
    }
  }

  return { count: expected.length, missing: Array.from(missing, ([value, count]) => ({ value, count })) };
}
