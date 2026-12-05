const GOOGLE_LIMIT_BYTES = 1200;
const MYMEMORY_LIMIT_BYTES = 500;
const encoder = new TextEncoder();
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
const words = new Intl.Segmenter('en', { granularity: 'word' });

function* splitAtBoundaries(text, maxBytes) {
  for (const { segment: sentence } of sentences.segment(text)) {
    if (encoder.encode(sentence).length <= maxBytes) {
      yield sentence;
      continue;
    }

    for (const { segment: word } of words.segment(sentence)) {
      if (encoder.encode(word).length <= maxBytes) {
        yield word;
      } else {
        // String iteration keeps surrogate pairs together, even inside a long URL or word.
        yield* word;
      }
    }
  }
}

function splitText(text, maxBytes) {
  const chunks = [];
  let chunk = '';
  let bytes = 0;

  for (const segment of splitAtBoundaries(text, maxBytes)) {
    const segmentBytes = encoder.encode(segment).length;
    if (bytes + segmentBytes > maxBytes) {
      chunks.push(chunk);
      chunk = '';
      bytes = 0;
    }
    chunk += segment;
    bytes += segmentBytes;
  }

  if (chunk) chunks.push(chunk);
  return chunks;
}

export function getSourceSentences(text) {
  return Array.from(sentences.segment(text), ({ segment }) => segment.trim()).filter(Boolean);
}

export function applySentenceAlternative(translation, alternative, start, end) {
  const replacement = alternative.trim();
  if (!replacement) return translation;

  const selected = translation.slice(start, end);
  if (selected.trim()) {
    const textStart = start + selected.length - selected.trimStart().length;
    const textEnd = start + selected.trimEnd().length;
    return translation.slice(0, textStart) + replacement + translation.slice(textEnd);
  }

  const before = translation.slice(0, end);
  const after = translation.slice(end);
  const leadingSpace = before && !/\s$/u.test(before) ? ' ' : '';
  const trailingSpace = after && !/^\s/u.test(after) ? ' ' : '';
  return before + leadingSpace + replacement + trailingSpace + after;
}

async function requestJson(endpoint, params, signal) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function translateWithGoogle(text, signal) {
  const [segments] = await requestJson(
    'https://translate.googleapis.com/translate_a/single',
    { client: 'gtx', sl: 'en', tl: 'my', dt: 't', q: text },
    signal,
  );
  if (!Array.isArray(segments) || !segments.every((segment) => typeof segment?.[0] === 'string')) {
    throw new Error('Invalid Google response');
  }
  return segments.map(([translation]) => translation).join('');
}

async function translateWithMyMemory(text, signal) {
  const result = await requestJson(
    'https://api.mymemory.translated.net/get',
    { q: text, langpair: 'en|my' },
    signal,
  );
  // MyMemory can report quota and API errors inside a successful HTTP response.
  if (result.quotaFinished || Number(result.responseStatus) !== 200) {
    throw new Error('MyMemory could not translate this text');
  }
  return result.responseData?.translatedText;
}

async function translatePreservingWhitespace(text, provider, signal) {
  const content = text.trim();
  if (!content) return text;

  const translation = await provider(content, signal);
  if (typeof translation !== 'string' || !translation.trim()) {
    throw new Error('The translation service returned no text');
  }
  const leading = text.slice(0, text.length - text.trimStart().length);
  const trailing = text.slice(text.trimEnd().length);
  return leading + translation.trim() + trailing;
}

export async function retryWithMyMemory(text, signal) {
  const output = [];
  for (const part of splitText(text.toWellFormed(), MYMEMORY_LIMIT_BYTES)) {
    signal.throwIfAborted();
    output.push(await translatePreservingWhitespace(part, translateWithMyMemory, signal));
  }
  signal.throwIfAborted();
  return output.join('');
}

export async function translateText(text, { signal, onProgress }) {
  const chunks = splitText(text.toWellFormed(), GOOGLE_LIMIT_BYTES);
  const output = [];
  let usedFallback = false;

  for (const [index, chunk] of chunks.entries()) {
    signal.throwIfAborted();
    onProgress?.(index + 1, chunks.length);

    try {
      output.push(await translatePreservingWhitespace(chunk, translateWithGoogle, signal));
    } catch {
      signal.throwIfAborted();
      usedFallback = true;

      try {
        output.push(await retryWithMyMemory(chunk, signal));
      } catch {
        signal.throwIfAborted();
        throw new Error(`Part ${index + 1} of ${chunks.length} could not be translated. Try again or use a shorter passage.`);
      }
    }
  }

  signal.throwIfAborted();
  return { text: output.join(''), usedFallback };
}
