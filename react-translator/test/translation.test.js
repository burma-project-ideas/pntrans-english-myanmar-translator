import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkNumbers } from '../src/number-checks.js';
import { applySentenceAlternative, getSourceSentences, retryWithMyMemory, translateText } from '../src/translation.js';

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

test('joins Google response rows and reports progress without splitting a multibyte character', async (context) => {
  const firstChunk = '😀'.repeat(300);
  const source = `${firstChunk}Final sentence.`;
  const progress = [];
  const fetchMock = context.mock.method(globalThis, 'fetch', async (url) => {
    const text = url.searchParams.get('q');
    return Response.json(text === firstChunk
      ? [[['ပထမ။', text], ['ဒုတိယ။', '']]]
      : [[['နောက်ဆုံး။', text]]]);
  });

  const result = await translateText(source, {
    signal: new AbortController().signal,
    onProgress: (part, total) => progress.push([part, total]),
  });

  assert.deepEqual(result, { text: 'ပထမ။ဒုတိယ။နောက်ဆုံး။', usedFallback: false });
  assert.deepEqual(progress, [[1, 2], [2, 2]]);
  const requests = fetchMock.mock.calls.map(({ arguments: [url] }) => ({
    host: url.hostname, params: Object.fromEntries(url.searchParams),
  }));
  assert.deepEqual(requests, [firstChunk, 'Final sentence.'].map((q) => ({
    host: google, params: { client: 'gtx', sl: 'en', tl: 'my', dt: 't', q },
  })));
  assert.equal(Buffer.byteLength(requests[0].params.q, 'utf8'), 1200);
});

test('uses MyMemory when Google returns invalid, empty, or unreadable data', async (context) => {
  const cases = [
    ['invalid segment', () => Response.json([[[null, 'Test.']]])],
    ['missing segment list', () => Response.json([null])],
    ['empty segment list', () => Response.json([[]])],
    ['blank translation', () => Response.json([[['  ', 'Test.']]])],
    ['invalid JSON', () => new Response('Not JSON')],
  ];

  for (const [name, response] of cases) {
    await context.test(name, async (subtest) => {
      const fetchMock = subtest.mock.method(globalThis, 'fetch', async (url) => url.hostname === google
        ? response()
        : Response.json({ responseStatus: '200', responseData: { translatedText: 'မြန်မာစာ။' } }));

      assert.deepEqual(await translateText('Test.', { signal: new AbortController().signal }), {
        text: 'မြန်မာစာ။', usedFallback: true,
      });
      assert.deepEqual(fetchMock.mock.calls.map(({ arguments: [url] }) => url.hostname), [google, myMemory]);
    });
  }
});

test('gives each provider its own timeout and uses MyMemory after Google times out', async (context) => {
  const timeouts = [];
  context.mock.method(AbortSignal, 'timeout', (milliseconds) => {
    const controller = new AbortController();
    timeouts.push({ milliseconds, controller });
    return controller.signal;
  });
  const fetchMock = context.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    if (url.hostname === google) {
      timeouts[0].controller.abort(new DOMException('Timed out.', 'TimeoutError'));
      signal.throwIfAborted();
    }
    signal.throwIfAborted();
    return Response.json({ responseStatus: 200, responseData: { translatedText: 'မြန်မာစာ။' } });
  });
  const controller = new AbortController();

  assert.deepEqual(await translateText('Test.', { signal: controller.signal }), {
    text: 'မြန်မာစာ။', usedFallback: true,
  });
  assert.deepEqual(timeouts.map(({ milliseconds }) => milliseconds), [12_000, 12_000]);
  assert.equal(controller.signal.aborted, false);
  assert.deepEqual(fetchMock.mock.calls.map(({ arguments: [url] }) => url.hostname), [google, myMemory]);
});

test('keeps empty or whitespace-only input local', async (context) => {
  const fetchMock = context.mock.method(globalThis, 'fetch', () => assert.fail('Blank input must not reach a provider'));
  const signal = new AbortController().signal;

  assert.deepEqual(await translateText('', { signal }), { text: '', usedFallback: false });
  assert.deepEqual(await translateText('\n\t  ', { signal }), { text: '\n\t  ', usedFallback: false });
  assert.equal(await retryWithMyMemory('\n\t  ', signal), '\n\t  ');
  assert.deepEqual(getSourceSentences(' \n\t '), []);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('rejects unusable MyMemory responses on direct retry', async (context) => {
  const cases = [
    ['HTTP error', () => new Response(null, { status: 429 }), /HTTP 429/],
    ['provider status error', () => Response.json({ responseStatus: 403 }), /MyMemory could not translate/],
    ['quota error with success status', () => Response.json({ responseStatus: 200, quotaFinished: true }), /MyMemory could not translate/],
    ['missing text', () => Response.json({ responseStatus: 200 }), /returned no text/],
  ];

  for (const [name, response, error] of cases) {
    await context.test(name, async (subtest) => {
      const fetchMock = subtest.mock.method(globalThis, 'fetch', async () => response());

      await assert.rejects(retryWithMyMemory('Try again.', new AbortController().signal), error);
      assert.equal(fetchMock.mock.callCount(), 1);
      assert.equal(fetchMock.mock.calls[0].arguments[0].hostname, myMemory);
    });
  }
});

test('does not send requests after an abort between MyMemory chunks', async (context) => {
  const controller = new AbortController();
  const fetchMock = context.mock.method(globalThis, 'fetch', async () => {
    controller.abort();
    return Response.json({ responseStatus: 200, responseData: { translatedText: 'ပထမ အပိုင်း' } });
  });

  await assert.rejects(retryWithMyMemory('é'.repeat(260), controller.signal), { name: 'AbortError' });
  assert.equal(fetchMock.mock.callCount(), 1);
  await assert.rejects(translateText('Try again.', { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(fetchMock.mock.callCount(), 1);
});

test('checks the live grant scenario and retries only the affected sentence without keys', async (context) => {
  const affected = 'The grant lists USD 1.25 million for equipment and MMK 4,500,000 for training.';
  const source = `Reference 93104. ${affected} The reserve is 12.5 percent.`;
  const initial = 'အကိုးအကား ၉၃၁၀၄။ အရံငွေသည် ၁၂.၅ ရာခိုင်နှုန်း ဖြစ်သည်။';
  const alternative = 'စက်ပစ္စည်းများအတွက် USD 1,250,000 နှင့် လေ့ကျင့်ရေးအတွက် မြန်မာကျပ်ငွေ ၄,၅၀၀,၀၀၀။';
  const fetchMock = context.mock.method(globalThis, 'fetch', async (url) => url.hostname === google
    ? Response.json([[[initial, source]]])
    : Response.json({ responseStatus: 200, responseData: { translatedText: alternative } }));
  const signal = new AbortController().signal;
  const original = await translateText(source, { signal });
  assert.deepEqual(checkNumbers(source, original.text).missing.map(({ value }) => value), [
    'USD 1.25 million', 'MMK 4,500,000',
  ]);

  const selected = getSourceSentences(source)[1];
  assert.equal(selected, affected);
  const retry = await retryWithMyMemory(selected, signal);

  assert.deepEqual(checkNumbers(selected, retry), { count: 2, missing: [] });
  assert.equal(original.text, initial);
  assert.deepEqual(fetchMock.mock.calls.map(({ arguments: [url] }) => ({
    host: url.hostname, text: url.searchParams.get('q'), key: url.searchParams.get('key'),
  })), [
    { host: google, text: source, key: null },
    { host: myMemory, text: affected, key: null },
  ]);
});

test('inserts an omitted grant sentence and clears the amount warnings without changing other sentences', () => {
  const source = 'Reference 93104. The grant lists USD 1.25 million for equipment and MMK 4,500,000 for training. The reserve is 12.5 percent.';
  const reference = 'အကိုးအကား ၉၃၁၀၄။';
  const reserve = 'အရံငွေသည် ၁၂.၅ ရာခိုင်နှုန်း ဖြစ်သည်။';
  const initial = `${reference}\n${reserve}`;
  const alternative = 'စက်ပစ္စည်းများအတွက် USD 1,250,000 နှင့် လေ့ကျင့်ရေးအတွက် မြန်မာကျပ်ငွေ ၄,၅၀၀,၀၀၀။';
  const insertionPoint = initial.indexOf(reserve);

  assert.deepEqual(checkNumbers(source, initial).missing.map(({ value }) => value), [
    'USD 1.25 million', 'MMK 4,500,000',
  ]);
  const updated = applySentenceAlternative(initial, alternative, insertionPoint, insertionPoint);

  assert.equal(updated, `${reference}\n${alternative} ${reserve}`);
  assert.deepEqual(checkNumbers(source, updated), { count: 4, missing: [] });
});

test('replaces only the selected sentence and preserves selected boundary whitespace', () => {
  const initial = 'ရှေ့ဝါကျ။\n\nUSD 25။\n\nနောက်ဝါကျ။';
  const start = initial.indexOf('\n');
  const end = initial.indexOf('နောက်ဝါကျ။');
  const updated = applySentenceAlternative(initial, ' USD 1,250,000။ ', start, end);

  assert.equal(updated, 'ရှေ့ဝါကျ။\n\nUSD 1,250,000။\n\nနောက်ဝါကျ။');
  assert.deepEqual(checkNumbers('USD 1.25 million', updated), { count: 1, missing: [] });
});

test('inserts at text edges and leaves the main translation intact for an empty alternative', () => {
  assert.equal(applySentenceAlternative('Original.', 'First.', 0, 0), 'First. Original.');
  assert.equal(applySentenceAlternative('Original.', 'Last.', 9, 9), 'Original. Last.');
  assert.equal(applySentenceAlternative('First. Next.', 'Between.', 6, 7), 'First. Between. Next.');
  assert.equal(applySentenceAlternative('Original.', '\n ', 0, 9), 'Original.');
});
