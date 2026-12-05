import { useEffect, useRef, useState } from 'react';
import { checkNumbers } from './number-checks.js';
import { applySentenceAlternative, getSourceSentences, retryWithMyMemory } from './translation.js';

function NumberCheck({ source, translation }) {
  const { count, missing } = checkNumbers(source, translation);
  if (!count) return <p>No written numbers or amounts to check.</p>;
  if (!missing.length) {
    return <p>{count === 1 ? 'The written value matched.' : `All ${count} written values matched.`}</p>;
  }

  return (
    <>
      <p className="review-warning">Check these source values in the translation.</p>
      <ul className="review-values">
        {missing.map(({ value, count: occurrences }) => (
          <li key={value}>{value}{occurrences > 1 ? ` × ${occurrences}` : ''}</li>
        ))}
      </ul>
    </>
  );
}

function ApplyAlternative({ translation, alternative, onApply, onCancel }) {
  const placement = useRef(null);
  const [hasSelection, setHasSelection] = useState(false);

  useEffect(() => {
    const field = placement.current;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, []);

  function submit(event) {
    event.preventDefault();
    const { value, selectionStart, selectionEnd } = placement.current;
    onApply(applySentenceAlternative(value, alternative, selectionStart, selectionEnd));
  }

  return (
    <form className="review-placement" onSubmit={submit}>
      <label htmlFor="review-placement">Choose where to apply the MyMemory alternative</label>
      <p className="review-alternative-text" lang="my">{alternative}</p>
      <p id="review-placement-hint">Select the sentence to replace, or place the cursor where you want to insert the alternative.</p>
      <textarea
        id="review-placement"
        className="review-placement-text"
        ref={placement}
        aria-describedby="review-placement-hint"
        value={translation}
        onSelect={(event) => {
          const field = event.currentTarget;
          setHasSelection(field.selectionStart !== field.selectionEnd);
        }}
        lang="my"
        rows={5}
        readOnly
      />
      <div className="review-actions">
        <button type="submit" className="btn-primary">{hasSelection ? 'Replace selection' : 'Insert at cursor'}</button>
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export default function TranslationReview({ source, translation, onApply }) {
  const sentences = getSourceSentences(source);
  const [selected, setSelected] = useState(new Set());
  const [alternatives, setAlternatives] = useState({});
  const [applying, setApplying] = useState(null);
  const [retrying, setRetrying] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef(null);
  const applyTrigger = useRef(null);

  useEffect(() => () => {
    const active = request.current;
    request.current = null;
    active?.abort();
  }, []);

  function toggleSentence(index, checked) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(index);
      else next.delete(index);
      return next;
    });
  }

  function closeApplication() {
    setApplying(null);
    applyTrigger.current?.focus();
  }

  async function retrySelected() {
    if (!selected.size || request.current) return;

    const controller = new AbortController();
    const indexes = Array.from(selected).sort((left, right) => left - right);
    request.current = controller;
    setRetrying(true);
    let failures = 0;

    try {
      for (const [position, index] of indexes.entries()) {
        if (controller.signal.aborted) break;
        setNotice(`Retrying ${position + 1} of ${indexes.length}…`);
        try {
          const text = await retryWithMyMemory(sentences[index], controller.signal);
          if (controller.signal.aborted) break;
          setAlternatives((previous) => ({ ...previous, [index]: { text } }));
        } catch {
          if (controller.signal.aborted) break;
          failures += 1;
          setAlternatives((previous) => ({ ...previous, [index]: { ...previous[index], failed: true } }));
        }
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setRetrying(false);
        if (controller.signal.aborted) {
          setNotice('MyMemory retry stopped.');
        } else if (failures) {
          setNotice(`MyMemory could not retry ${failures} of ${indexes.length} selected sentences.`);
        } else {
          setNotice('MyMemory alternatives are ready.');
        }
      }
    }
  }

  return (
    <section className="translation-review" aria-labelledby="translation-review-title">
      <h2 id="translation-review-title">Number and amount checks</h2>
      <NumberCheck source={source} translation={translation} />
      <details className="review-retry">
        <summary>Retry sentences with MyMemory</summary>
        <p>Choose English sentences to compare. Alternatives appear below each sentence.</p>
        <ol className="review-sentences">
          {sentences.map((sentence, index) => {
            const alternative = alternatives[index];
            return (
              <li key={index}>
                <label className="review-sentence">
                  <input
                    type="checkbox"
                    checked={selected.has(index)}
                    disabled={retrying}
                    onChange={(event) => toggleSentence(index, event.target.checked)}
                  />
                  <span>{sentence}</span>
                </label>
                {alternative?.failed && <p className="review-warning">MyMemory could not retry this sentence.</p>}
                {alternative?.text && (
                  <div className="review-alternative">
                    <strong>MyMemory alternative</strong>
                    <p className="review-alternative-text" lang="my">{alternative.text}</p>
                    <NumberCheck source={sentence} translation={alternative.text} />
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={retrying}
                      onClick={(event) => {
                        applyTrigger.current = event.currentTarget;
                        setApplying(index);
                      }}
                    >
                      Apply to translation
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {applying !== null && (
          <ApplyAlternative
            key={applying}
            translation={translation}
            alternative={alternatives[applying].text}
            onApply={(updated) => {
              closeApplication();
              onApply(updated);
            }}
            onCancel={closeApplication}
          />
        )}
        <div className="review-actions">
          <button type="button" className="btn-primary" onClick={retrySelected} disabled={!selected.size || retrying || applying !== null}>
            Retry selected{selected.size ? ` (${selected.size})` : ''}
          </button>
          {retrying && <button type="button" className="btn-stop" onClick={() => request.current?.abort()}>Stop retry</button>}
          <span role="status">{notice}</span>
        </div>
      </details>
    </section>
  );
}
