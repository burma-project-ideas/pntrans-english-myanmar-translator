import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getSourceSentences, retryWithMyMemory, translateText } from '../src/translation.js';

const google = 'translate.googleapis.com';
const myMemory = 'api.mymemory.translated.net';

test('uses Google first and preserves whitespace around the translation', async (context) => {
  const fetchMock = context.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url.hostname, google);
    assert.equal(url.searchParams.get('q'), 'Good morning.');
    assert.equal(url.searchParams.get('tl'), 'my');
    return Response.json([[['မင်္ဂလာနံနက်ခင်းပါ။', 'Good morning.']]]);
  });

  const result = await translateText('\nGood morning.  ', { signal: new AbortController().signal });
  assert.deepEqual(result, { text: '\nမင်္ဂလာနံနက်ခင်းပါ။  ', usedFallback: false });
  assert.equal(fetchMock.mock.callCount(), 1);
});

test('resplits only the failed part into ordered MyMemory requests with no text lost', async (context) => {
  const source = `Intro.\n\n${'😀é'.repeat(220)}${'a'.repeat(501)}\n\n${'Another sentence. '.repeat(60)}Done.`;
  const calls = [];

  context.mock.method(globalThis, 'fetch', async (url) => {
    const text = url.searchParams.get('q');
    calls.push({ host: url.hostname, text });
    if (url.hostname === google) {
      if (calls.length === 1) return new Response(null, { status: 503 });
      return Response.json([[[text, text]]]);
    }

    assert.equal(url.hostname, myMemory);
    assert.equal(url.searchParams.get('langpair'), 'en|my');
    assert.ok(Buffer.byteLength(text, 'utf8') <= 500);
    return Response.json({ responseStatus: 200, responseData: { translatedText: text } });
  });

  const result = await translateText(source, { signal: new AbortController().signal });
  const fallbackCalls = calls.filter(({ host }) => host === myMemory);
  const removeWhitespace = (text) => text.replace(/\s/gu, '');
  assert.equal(result.text, source);
  assert.equal(result.usedFallback, true);
  assert.equal(calls[0].host, google);
  assert.ok(calls.slice(calls.indexOf(fallbackCalls.at(-1)) + 1).some(({ host }) => host === google));
  assert.ok(fallbackCalls.length > 1);
  assert.equal(removeWhitespace(fallbackCalls.map(({ text }) => text).join('')), removeWhitespace(calls[0].text));
});

test('rejects a MyMemory quota failure instead of returning a partial translation', async (context) => {
  let fallbackCalls = 0;
  context.mock.method(globalThis, 'fetch', async (url) => {
    if (url.hostname === google) return new Response(null, { status: 429 });

    fallbackCalls += 1;
    return fallbackCalls === 1
      ? Response.json({ responseStatus: 200, responseData: { translatedText: 'First part' } })
      : Response.json({ responseStatus: 403, quotaFinished: true, responseData: { translatedText: 'Quota exceeded' } });
  });

  await assert.rejects(
    translateText('a'.repeat(501), { signal: new AbortController().signal }),
    /Part 1 of 1 could not be translated/,
  );
  assert.equal(fallbackCalls, 2);
});

test('stopping an in-flight Google request does not trigger MyMemory', async (context) => {
  const controller = new AbortController();
  const fetchMock = context.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    assert.equal(url.hostname, google);
    controller.abort();
    signal.throwIfAborted();
  });

  await assert.rejects(translateText('Stop here.', { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(fetchMock.mock.callCount(), 1);
});

test('retries only the selected source sentence with keyless MyMemory requests of at most 500 bytes', async (context) => {
  const selected = `Second sentence contains ${'é'.repeat(260)}.`;
  const sentences = getSourceSentences(`First sentence stays local. ${selected}\n\nThird sentence stays local.`);
  assert.deepEqual(sentences, ['First sentence stays local.', selected, 'Third sentence stays local.']);

  const fetchMock = context.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url.hostname, myMemory);
    assert.equal(url.searchParams.has('key'), false);
    const text = url.searchParams.get('q');
    assert.ok(Buffer.byteLength(text, 'utf8') <= 500);
    assert.doesNotMatch(text, /stays local/);
    return Response.json({ responseStatus: 200, responseData: { translatedText: text } });
  });

  assert.equal(await retryWithMyMemory(sentences[1], new AbortController().signal), selected);
  assert.equal(fetchMock.mock.callCount(), 2);
});
