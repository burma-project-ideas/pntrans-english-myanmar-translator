import { expect, test } from '@playwright/test';

const grantSentence = 'The grant application lists USD 1.25 million for equipment and MMK 4,500,000 for training.';
const source = `Reference 93104. ${grantSentence} The reserve is exactly 12.5 percent of the equipment budget.`;
const reference = 'ကိုးကား ၉၃၁၀၄။';
const reserve = 'အရံငွေသည် စက်ပစ္စည်းဘတ်ဂျက်၏ 12.5 ရာခိုင်နှုန်းတိတိဖြစ်သည်။';
const omitted = `${reference}\n${reserve}`;
const wrongAmount = 'စက်ပစ္စည်းများအတွက် USD 100 နှင့် လေ့ကျင့်ရေးအတွက် ကျပ် ၃၀၀ ဖြစ်သည်။';
const retryText = 'ထောက်ပံ့ငွေ လျှောက်လွှာတွင် ကိရိယာပစ္စည်းများအတွက် အမေရိကန်ဒေါ်လာ ၁.၂၅ သန်းနှင့် လေ့ကျင့်သင်တန်းအတွက် မြန်မာကျပ်ငွေ ၄,၅၀၀,၀၀၀ ကို ဖော်ပြထားပါသည်။';
const grantWarnings = ['USD 1.25 million', 'MMK 4,500,000'];

async function prepareRetry(page, translation) {
  const requests = [];
  await page.route('https://translate.googleapis.com/translate_a/single?**', async (route) => {
    const url = new URL(route.request().url());
    requests.push({ provider: 'Google', query: Object.fromEntries(url.searchParams) });
    await route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: [[[translation, url.searchParams.get('q')]]],
    });
  });
  await page.route('https://api.mymemory.translated.net/get?**', async (route) => {
    const url = new URL(route.request().url());
    requests.push({ provider: 'MyMemory', query: Object.fromEntries(url.searchParams) });
    await route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: { responseStatus: 200, responseData: { translatedText: retryText } },
    });
  });

  await page.goto('/');
  await page.getByRole('textbox', { name: 'English' }).fill(source);
  await page.getByRole('button', { name: 'Translate', exact: true }).click();
  await expect(page.locator('#translation')).toHaveJSProperty('textContent', translation);
  await page.getByText('Retry sentences with MyMemory', { exact: true }).click();
  await page.getByRole('checkbox', { name: grantSentence }).check();
  await page.getByRole('button', { name: 'Retry selected (1)', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Apply to translation' })).toBeVisible();
  return requests;
}

async function openPlacement(page) {
  await page.getByRole('button', { name: 'Apply to translation' }).click();
  const field = page.getByRole('textbox', { name: 'Choose where to apply the MyMemory alternative' });
  await expect(field).toBeFocused();
  return field;
}

test('inserts the alternative at the cursor and keeps the surrounding translation', async ({ page }) => {
  await prepareRetry(page, omitted);
  const field = await openPlacement(page);
  await field.press('Home');
  await page.getByRole('button', { name: 'Insert at cursor' }).click();

  await expect(page.locator('#translation')).toHaveJSProperty('textContent', `${reference}\n${retryText} ${reserve}`);
  await expect(field).toHaveCount(0);
});

test('replaces only the selected sentence', async ({ page }) => {
  const original = `${reference}\n\n${wrongAmount}\n\n${reserve}`;
  await prepareRetry(page, original);
  const field = await openPlacement(page);
  await field.evaluate((input, sentence) => {
    const start = input.value.indexOf(sentence);
    input.setSelectionRange(start, start);
  }, wrongAmount);
  await field.press('Shift+End');
  const replace = page.getByRole('button', { name: 'Replace selection' });
  await expect(replace).toBeVisible();
  await replace.click();

  await expect(page.locator('#translation')).toHaveJSProperty('textContent', `${reference}\n\n${retryText}\n\n${reserve}`);
  await expect(field).toHaveCount(0);
});

test('cancels the apply and keeps the original translation and warnings', async ({ page }) => {
  await prepareRetry(page, omitted);
  const field = await openPlacement(page);
  await field.press('Home');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();

  await expect(field).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Apply to translation' })).toBeFocused();
  await expect(page.locator('#translation')).toHaveJSProperty('textContent', omitted);
  await expect(page.locator('.translation-review > .review-values > li')).toHaveText(grantWarnings);
});

test('clears both grant amount warnings when the keyless MyMemory retry is applied', async ({ page }) => {
  const requests = await prepareRetry(page, omitted);
  const warnings = page.locator('.translation-review > .review-values > li');
  await expect(warnings).toHaveText(grantWarnings);

  const field = await openPlacement(page);
  await field.press('Home');
  await page.getByRole('button', { name: 'Insert at cursor' }).click();

  await expect(page.locator('.status-bar').getByRole('status')).toHaveText('MyMemory alternative applied. Values rechecked.');
  await expect(warnings).toHaveCount(0);
  await expect(page.getByText('All 4 written values matched.', { exact: true })).toBeVisible();
  expect(requests).toEqual([
    { provider: 'Google', query: { client: 'gtx', sl: 'en', tl: 'my', dt: 't', q: source } },
    { provider: 'MyMemory', query: { langpair: 'en|my', q: grantSentence } },
  ]);
});
