import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import creatorPortrait from './assets/po-naing-lin.png';
import { translateText } from './translation.js';
import './styles.css';

const MAX_INPUT_LENGTH = 15_000;

function Translator() {
  const [source, setSource] = useState('');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ text: '' });
  const inputRef = useRef(null);
  const request = useRef(null);

  async function submit(event) {
    event.preventDefault();
    if (!source.trim() || request.current) return;

    const controller = new AbortController();
    request.current = controller;
    setResult('');
    setBusy(true);
    try {
      const { text, usedFallback } = await translateText(source, {
        signal: controller.signal,
        onProgress: (part, total) => setStatus({ text: `Translating part ${part} of ${total}…` }),
      });
      setResult(text);
      setStatus({ text: usedFallback ? 'Translation complete. MyMemory fallback used.' : 'Translation complete.' });
    } catch (error) {
      setStatus(controller.signal.aborted
        ? { text: 'Translation stopped.' }
        : { text: error.message, error: true });
    } finally {
      request.current = null;
      setBusy(false);
    }
  }

  function clear() {
    setSource('');
    setResult('');
    setStatus({ text: '' });
    inputRef.current.focus();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(result);
      setStatus({ text: 'Translation copied.' });
    } catch {
      setStatus({ text: 'Copy failed. Select and copy the translation manually.', error: true });
    }
  }

  return (
    <main className="workspace">
      <header className="page-header">
        <h1>English <span aria-hidden="true">→</span><span className="sr-only"> to </span> Myanmar</h1>
      </header>

      <form className="translator" onSubmit={submit}>
        <section className="panel source">
          <label className="panel-title" htmlFor="source">English</label>
          <textarea
            id="source"
            name="source"
            ref={inputRef}
            value={source}
            maxLength={MAX_INPUT_LENGTH}
            readOnly={busy}
            placeholder="Enter or paste English text"
            aria-describedby="length-hint"
            onChange={(event) => {
              setSource(event.target.value);
              setResult('');
              setStatus({ text: '' });
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                event.currentTarget.form.requestSubmit();
              }
            }}
          />
          <div className="panel-footer">
            <span id="length-hint" className="counter">{source.length.toLocaleString('en')} / 15,000</span>
            <button type="button" className="secondary" onClick={clear} disabled={!source || busy}>Clear</button>
            {busy
              ? <button type="button" className="primary" onClick={() => request.current?.abort()}>Stop</button>
              : <button type="submit" className="primary" disabled={!source.trim()}>Translate</button>}
          </div>
        </section>

        <section className="panel destination">
          <label className="panel-title" htmlFor="translation">Myanmar <span lang="my">မြန်မာ</span></label>
          <textarea
            id="translation"
            lang="my"
            value={result}
            readOnly
            aria-busy={busy}
            placeholder="Translation appears here"
          />
          <div className="panel-footer">
            <button type="button" className="secondary" onClick={copy} disabled={!result || busy}>Copy translation</button>
          </div>
        </section>
      </form>

      <p className={status.error ? 'status error' : 'status'} role="status">{status.text}</p>
      <footer className="creator-credit">
        <img src={creatorPortrait} alt="" width="48" height="48" />
        <span><strong>Po Naing Lin</strong> (Creator)</span>
      </footer>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<Translator />);
