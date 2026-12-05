import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import creatorPortrait from './assets/po-naing-lin.png';
import TranslationReview from './TranslationReview.jsx';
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
    setStatus({ text: 'Cleared.' });
    inputRef.current.focus();
  }

  function clearOutput() {
    setResult('');
    setStatus({ text: 'Output cleared.' });
  }

  function applyAlternative(text) {
    setResult(text);
    setStatus({ text: 'MyMemory alternative applied. Values rechecked.' });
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
    <>
      <header className="topbar">
        <h1 className="brand">English - Myanmar Translator 1.5</h1>
      </header>

      <main className="container">
        <div className="mode-bar" role="group" aria-label="Translation style" aria-describedby="style-hint" title="Style selection is unavailable with the current translation providers">
          <span className="mode-label" aria-hidden="true">Style:</span>
          <button type="button" className="mode-btn" lang="my" disabled>စကားပြော</button>
          <button type="button" className="mode-btn active" lang="my" disabled>စကားပြေ</button>
        </div>

        <form className="workspace" onSubmit={submit}>
          <section className="box-card">
            <label className="box-header" htmlFor="source">English</label>
            <div className="box-body">
              <textarea
                id="source"
                name="source"
                ref={inputRef}
                value={source}
                maxLength={MAX_INPUT_LENGTH}
                readOnly={busy}
                placeholder="Enter English text (up to 15,000 characters)..."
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
              {source && (
                <button type="button" className="quick-clear-x" onClick={clear} aria-label="Clear all" title="Clear all" disabled={busy}>✕</button>
              )}
            </div>
            <div className="box-footer">
              <span id="length-hint" className="char-info">{source.length.toLocaleString('en')} / 15,000</span>
              <div className="action-row">
                <button type="button" className="btn-secondary btn-clear" onClick={clear} disabled={busy}>Clear</button>
                {busy && (
                  <button type="button" className="btn-stop" onClick={() => request.current?.abort()}>Stop</button>
                )}
                <button type="submit" className="btn-primary" disabled={busy}>Translate</button>
              </div>
            </div>
          </section>

          <section className="box-card output-card" aria-labelledby="translation-label">
            <div className="box-header" id="translation-label">Myanmar</div>
            <div className="box-body">
              <div id="translation" className={result ? 'output-text active-text' : 'output-text'} lang={result ? 'my' : 'en'} aria-busy={busy}>
                {result || (busy ? 'Translating...' : 'Myanmar translation will appear here...')}
              </div>
            </div>
            <div className="box-footer">
              <button type="button" className="btn-secondary" onClick={copy} disabled={!result || busy}>Copy</button>
              <button type="button" className="btn-secondary btn-clear" onClick={clearOutput} disabled={!result || busy}>Clear Output</button>
            </div>
          </section>
        </form>

        <div className="status-bar">
          <span className={status.error ? 'status-error' : undefined} role="status">{status.text || 'Ready'}</span>
          <span id="style-hint">Press Translate to use the standard translation style</span>
        </div>
        {result && <TranslationReview source={source} translation={result} onApply={applyAlternative} />}
      </main>

      <footer className="fixed-footer">
        <img className="creator-portrait" src={creatorPortrait} alt="" width="42" height="42" />
        <div className="footer-copy">
          <span className="footer-credit">Po Naing Lin (Creator)</span>
          <span className="footer-disclaimer">This is an experimental version.</span>
          <span className="footer-disclaimer">Translation uses Google Translate and MyMemory.</span>
          <span className="footer-disclaimer">Please carefully double-check important details.</span>
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')).render(<Translator />);
