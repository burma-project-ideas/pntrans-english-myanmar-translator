import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let vite;
let TranslationReview;

before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, watch: null, ws: false },
  });
  ({ default: TranslationReview } = await vite.ssrLoadModule('/src/TranslationReview.jsx'));
});

after(async () => {
  await vite?.close();
});

function renderReview(source, translation) {
  return renderToStaticMarkup(createElement(TranslationReview, { source, translation }));
}

test('renders a complete scaled amount warning and options for each source sentence', () => {
  const html = renderReview('The grant is USD 1.25 million. The second sentence has no numbers.', 'ဒုတိယ ဝါကျ။');

  assert.match(html, /<li>USD 1\.25 million<\/li>/u);
  assert.match(html, /<summary>Retry sentences with MyMemory<\/summary>/u);
  assert.equal((html.match(/type="checkbox"/gu) ?? []).length, 2);
  assert.match(html, /<button[^>]*\bdisabled=""[^>]*>Retry selected<\/button>/u);
});

test('renders a match for the expanded amount and a separate state for input without written values', () => {
  const matched = renderReview('The grant is USD 1.25 million.', 'ထောက်ပံ့ငွေ USD 1,250,000 ဖြစ်ပါသည်။');
  const noValues = renderReview('Good morning.', 'မင်္ဂလာနံနက်ခင်းပါ။');

  assert.match(matched, /The written value matched\./u);
  assert.doesNotMatch(matched, /Check these source values/u);
  assert.match(noValues, /No written numbers or amounts to check\./u);
});

test('renders repeated missing amounts as one warning with their occurrence count', () => {
  const html = renderReview('The fee was USD 1.25 million. The second fee was USD 1.25 million.', 'အခကြေးငွေကို ဖော်ပြထားသည်။');

  assert.match(html, /<li>USD 1\.25 million × 2<\/li>/u);
});
