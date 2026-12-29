'use client';

import { useState, type FormEvent } from 'react';
import { buildApiUrl, getApiBaseUrl } from '../../lib/api';
import { SECTION_LABELS, WORK_SECTION_LABELS } from '../../lib/writerRules';

/**
 * "Suggest a correction" at the foot of a writer or work page. It only sends a note to the Owner;
 * nothing a reader sees changes until the Owner edits and publishes it.
 */
export function WriterSuggest({ writerSlug, workSlug }: { writerSlug: string; workSlug?: string }) {
  const labels = workSlug ? WORK_SECTION_LABELS : SECTION_LABELS;
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [sectionKey, setSectionKey] = useState('');
  const [trap, setTrap] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const base = getApiBaseUrl();
    if (!base) return setError('The server is not connected.');
    if (message.trim().length < 5) return setError('Please write a little more.');
    setBusy(true);
    try {
      const response = await fetch(
        buildApiUrl(base, `writers/${encodeURIComponent(writerSlug)}/suggestions`),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: message.trim(),
            ...(contact.trim() ? { contact: contact.trim() } : {}),
            ...(sectionKey ? { sectionKey } : {}),
            ...(workSlug ? { workSlug } : {}),
            website: trap,
          }),
        },
      );
      if (response.status === 429)
        setError('You have sent several already. Please try again later.');
      else if (!response.ok) setError('Could not send. Please try again.');
      else {
        setSent(true);
        setMessage('');
        setContact('');
        setSectionKey('');
      }
    } catch {
      setError('Could not send. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="writer-suggest" aria-labelledby="writer-suggest-title">
      <h2 id="writer-suggest-title">Suggest a correction</h2>
      {sent ? (
        <p role="status">
          Thank you. Your note goes to the editor, who will check it before anything changes.{' '}
          <button type="button" className="admin-link-button" onClick={() => setSent(false)}>
            Send another
          </button>
        </p>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          <div className="field">
            <label htmlFor="ws-section">Which part? (optional)</label>
            <select
              id="ws-section"
              value={sectionKey}
              onChange={(event) => setSectionKey(event.target.value)}
            >
              <option value="">Not sure / the whole page</option>
              {Object.entries(labels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ws-message">What should be corrected or added?</label>
            <textarea
              id="ws-message"
              rows={4}
              maxLength={3000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="ws-contact">
              Your email or phone (optional, only if you want a reply)
            </label>
            <input
              id="ws-contact"
              type="text"
              maxLength={200}
              value={contact}
              onChange={(event) => setContact(event.target.value)}
            />
          </div>
          <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }}>
            <label htmlFor="ws-trap">Leave this empty</label>
            <input
              id="ws-trap"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={trap}
              onChange={(event) => setTrap(event.target.value)}
            />
          </div>
          {error ? (
            <p role="alert" className="form-error">
              {error}
            </p>
          ) : null}
          <button type="submit" className="button" disabled={busy}>
            {busy ? 'Sending…' : 'Send'}
          </button>
        </form>
      )}
    </section>
  );
}
