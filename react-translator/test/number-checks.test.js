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

test('reports the full original amount when a scaled value is missing', () => {
  const source = 'The grant lists USD 1.25 million for equipment and MMK 4,500,000 for training.';

  assert.deepEqual(checkNumbers(source, 'လေ့ကျင့်ရေးအတွက် ကျပ် ၄,၅၀၀,၀၀၀။'), {
    count: 2,
    missing: [{ value: 'USD 1.25 million', count: 1 }],
  });
});

test('matches expanded values and equivalent Burmese scales with the same currency', () => {
  for (const translation of ['USD 1,250,000', 'ဒေါ်လာ ၁,၂၅၀,၀၀၀', 'အမေရိကန်ဒေါ်လာ ၁.၂၅ သန်း', '၁၂.၅ သိန်း ဒေါ်လာ']) {
    assert.deepEqual(checkNumbers('USD 1.25 million', translation), { count: 1, missing: [] });
  }
  assert.deepEqual(checkNumbers('1.25 million USD and 1.25 million people', '$1,250,000 and ၁,၂၅၀,၀၀၀ ဦး'), {
    count: 2,
    missing: [],
  });
});

test('matches the USD and MMK wording returned by MyMemory for the grant sentence', () => {
  const source = 'The grant application lists USD 1.25 million for equipment and MMK 4,500,000 for training.';
  const translation = 'ထောက်ပံ့ငွေ လျှောက်လွှာတွင် ကိရိယာပစ္စည်းများအတွက် အမေရိကန်ဒေါ်လာ ၁.၂၅ သန်းနှင့် လေ့ကျင့်သင်တန်းအတွက် မြန်မာကျပ်ငွေ ၄,၅၀၀,၀၀၀ ကို ဖော်ပြထားပါသည်။';

  assert.deepEqual(checkNumbers(source, translation), { count: 2, missing: [] });
});

test('keeps scale, currency, and precision in numeric comparisons', () => {
  const source = 'USD 1.25 million, 1.25 million MMK, and -£9007.199254740993 trillion.';
  const translation = 'USD 1.25 and 1,250,000. The last amount was GBP -9,007,199,254,740,993.';

  assert.deepEqual(checkNumbers(source, translation), {
    count: 3,
    missing: [{ value: 'USD 1.25 million', count: 1 }, { value: '1.25 million MMK', count: 1 }],
  });
  assert.deepEqual(checkNumbers('USD 1.25 million', 'EUR 1,250,000'), {
    count: 1,
    missing: [{ value: 'USD 1.25 million', count: 1 }],
  });
});
