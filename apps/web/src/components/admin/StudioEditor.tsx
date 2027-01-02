'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminApiError, saveStudioContent } from '../../lib/adminApi';
import { AUTOSAVE_DELAY_MS, RETRY_DELAY_MS } from '../../lib/studioRules';
import type { Lang } from '../../types/admin';
import { RichTextEditor } from './RichTextEditor';

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

export interface EditorHandle {
  /** Saves now if anything is unsaved; resolves true when nothing is left unsaved. */
  flush: () => Promise<boolean>;
}

/**
 * One language of one section: the formatting editor plus its own auto-save. Saves one at a time
 * (each save starts from the time of the previous one, so two saves can never overwrite each other),
 * keeps unsaved text in the box when the network fails and tries again, and reports what it is doing.
 */
export function StudioEditor({
  editorKey,
  sectionId,
  language,
  initialHtml,
  initialStamp,
  disabled,
  label,
  register,
  onState,
  onHtml,
  onSaved,
}: {
  editorKey: string;
  sectionId: string;
  language: Lang;
  initialHtml: string;
  /** The `updatedAt` of the saved draft this editor started from (null when there is none). */
  initialStamp: string | null;
  disabled: boolean;
  label: string;
  register: (key: string, handle: EditorHandle | null) => void;
  onState: (key: string, state: SaveState, message: string | null) => void;
  onHtml: (key: string, html: string) => void;
  onSaved: (key: string, html: string, stamp: string | null) => void;
}) {
  const latest = useRef(initialHtml);
  const stamp = useRef(initialStamp);
  const dirty = useRef(false);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [state, setState] = useState<SaveState>('saved');
  const [message, setMessage] = useState<string | null>(null);

  const report = useCallback(
    (next: SaveState, text: string | null = null) => {
      setState(next);
      setMessage(text);
      onState(editorKey, next, text);
    },
    [editorKey, onState],
  );

  const flushRef = useRef<() => Promise<boolean>>(async () => true);

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    // Saves go one at a time; more typing while one is away is picked up by the next round.
    for (let round = 0; round < 20; round += 1) {
      if (inFlight.current) await inFlight.current;
      if (!dirty.current) return true;
      const html = latest.current;
      report('saving');
      const job = (async () => {
        try {
          const result = await saveStudioContent(sectionId, language, html, stamp.current);
          stamp.current = result.revision?.updatedAt ?? null;
          onSaved(editorKey, html, stamp.current);
          if (latest.current === html) {
            dirty.current = false;
            report('saved');
          }
          return true;
        } catch (problem) {
          const text =
            problem instanceof AdminApiError
              ? problem.message
              : 'Something went wrong while saving';
          report('error', text);
          // No connection (status 0): keep the text and try again on its own. Anything else needs a person.
          if (problem instanceof AdminApiError && problem.status === 0) {
            timer.current = setTimeout(() => void flushRef.current(), RETRY_DELAY_MS);
          }
          return false;
        }
      })();
      inFlight.current = job;
      const ok = await job;
      inFlight.current = null;
      if (!ok) return false;
    }
    return !dirty.current;
  }, [editorKey, language, onSaved, report, sectionId]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  useEffect(() => {
    register(editorKey, { flush });
    return () => {
      register(editorKey, null);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [editorKey, flush, register]);

  function changed(html: string) {
    latest.current = html;
    dirty.current = true;
    onHtml(editorKey, html);
    report('dirty');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flushRef.current(), AUTOSAVE_DELAY_MS);
  }

  return (
    <div className="studio-editor" lang={language === 'bn' ? 'bn' : 'en'}>
      <RichTextEditor
        id={`studio-${editorKey}`}
        language={language}
        value={initialHtml}
        disabled={disabled}
        label={label}
        onChange={changed}
      />
      <p className={`studio-save studio-save-${state}`} role="status">
        {state === 'saved' ? 'All changes saved' : null}
        {state === 'dirty' ? 'Unsaved changes…' : null}
        {state === 'saving' ? 'Saving…' : null}
        {state === 'error' ? (
          <>
            <span role="alert" className="admin-error">
              Not saved: {message}. Your text is still here.
            </span>{' '}
            <button type="button" className="admin-link-button" onClick={() => void flush()}>
              Try again
            </button>
          </>
        ) : null}
      </p>
    </div>
  );
}
