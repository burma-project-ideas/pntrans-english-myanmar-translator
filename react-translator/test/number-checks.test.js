import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkNumbers } from '../src/number-checks.js';

test('matches Myanmar digits, reordered currencies, grouping, and percentages', () => {
  const source = 'Pay US$1,250.50 and MMK 25,000. The advance is 7.5%. There are 12 boxes.';
  const translation = 'သေတ္တာ ၁၂ ခု။ ၇.၅ ရာခိုင်နှုန်း။ ကျပ် ၂၅,၀၀၀ နှင့် ၁,၂၅၀.၅ ဒေါ်လာ ပေးပါ။';

  assert.deepEqual(checkNumbers(source, translation), { count: 4, missing: [] });
});

test('flags missing occurrences and a missing or changed unit', () => {
  const source = 'References 7 and 7. Charge $20, keep 15%, and collect 2,000 kyats.';
  const translation = 'ရည်ညွှန်းချက် ၇။ ယူရို ၂၀၊ ၁၅၊ ကျပ် ၂၀၀၁။';

  assert.deepEqual(checkNumbers(source, translation), {
    count: 5,
    missing: [{ value: '7', count: 1 }, { value: '$20', count: 1 }, { value: '15%', count: 1 }, { value: '2,000 kyats', count: 1 }],
  });
});

test('checks signs and exact digits without rounding long values', () => {
  const source = 'On 2026-12-01, the balance was -$25, the rebate was €.05, and the identifier was 9007199254740993.';
  const translation = '၂၀၂၆-၁၂-၀၁။ USD −၂၅၊ ၀.၀၅ EUR၊ အမှတ် ၉၀၀၇၁၉၉၂၅၄၇၄၀၉၉၂။';

  assert.deepEqual(checkNumbers(source, translation), {
    count: 6,
    missing: [{ value: '9007199254740993', count: 1 }],
  });
});
