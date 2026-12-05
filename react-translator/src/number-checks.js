const units = new Map([
  ['$', 'USD'], ['us$', 'USD'], ['usd', 'USD'], ['dollar', 'USD'], ['dollars', 'USD'],
  ['ဒေါ်လာ', 'USD'], ['အမေရိကန်ဒေါ်လာ', 'USD'],
  ['mmk', 'MMK'], ['ks', 'MMK'], ['kyat', 'MMK'], ['kyats', 'MMK'], ['ကျပ်', 'MMK'],
  ['€', 'EUR'], ['eur', 'EUR'], ['euro', 'EUR'], ['euros', 'EUR'], ['ယူရို', 'EUR'],
  ['£', 'GBP'], ['gbp', 'GBP'], ['ပေါင်စတာလင်', 'GBP'],
  ['฿', 'THB'], ['thb', 'THB'], ['ဘတ်', 'THB'],
  ['%', '%'], ['percent', '%'], ['per cent', '%'], ['ရာခိုင်နှုန်း', '%'],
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
const valuePattern = new RegExp(
  `(?<signBeforeUnit>(?<!${digit})${sign})?(?<prefix>${amountUnit})${space}*(?<amount>${sign}?(?:${decimal}))` +
  `|(?<number>(?:(?<!${digit})${sign})?(?:${decimal}))(?:${space}*(?<suffix>${amountUnit}))?`,
  'giu',
);

function normalizeNumber(value) {
  const ascii = value.replace(/[၀-၉]/gu, (digit) => String(digit.codePointAt(0) - 0x1040))
    .replace(/[\u00a0\u202f,]/gu, '')
    .replace('−', '-');
  const [whole, fraction = ''] = ascii.replace(/^[+-]/u, '').split('.');
  const integer = whole.replace(/^0+(?=\d)/u, '') || '0';
  const decimals = fraction.replace(/0+$/u, '');
  const negative = ascii.startsWith('-') && (integer !== '0' || decimals);
  return `${negative ? '-' : ''}${integer}${decimals ? `.${decimals}` : ''}`;
}

function readValues(text) {
  return Array.from(text.matchAll(valuePattern), (match) => {
    const { signBeforeUnit, prefix, amount, number, suffix } = match.groups;
    const value = number ?? (signBeforeUnit && !/^[+\-−]/u.test(amount) ? signBeforeUnit + amount : amount);
    const unit = units.get((prefix ?? suffix ?? '').toLowerCase()) ?? '';
    return { raw: match[0], key: `${unit}:${normalizeNumber(value)}` };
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
