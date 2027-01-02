'use client';

import { useState } from 'react';
import { STATE_LABELS, sectionState, startingHtml } from '../../lib/studioRules';
import type { Lang } from '../../types/admin';
import type { StudioSection } from '../../types/studio';
import { type EditorHandle, type SaveState, StudioEditor } from './StudioEditor';

export interface CardProps {
  section: StudioSection;
  index: number;
  count: number;
  /** Open when first shown (a section just added). */
  startOpen?: boolean;
  /** What its editors are doing, so a closed section can still say "Saving…" or "Not saved". */
  activity: 'idle' | 'busy' | 'error';
  /** Renames; resolves with an error message, or null when it worked. */
  onRename: (fields: { titleEn: string; titleBn: string | null }) => Promise<string | null>;
  onMove: (from: number, to: number) => void;
  onDelete: () => Promise<string | null>;
  onDragStart: (index: number) => void;
  onDrop: (index: number) => void;
  register: (key: string, handle: EditorHandle | null) => void;
  onState: (key: string, state: SaveState, message: string | null) => void;
  onHtml: (key: string, html: string) => void;
  onSaved: (key: string, html: string, stamp: string | null) => void;
}

/** One section on the page: its name, its move/delete buttons and its English and Bangla editors. */
export function StudioSectionCard(props: CardProps) {
  const { section, index, count } = props;
  const [open, setOpen] = useState(Boolean(props.startOpen));
  // The editors are only built the first time the panel opens, then kept (hidden) while it is closed,
  // so closing and reopening a section never loses text, formatting or the cursor.
  const [built, setBuilt] = useState(Boolean(props.startOpen));
  const [language, setLanguage] = useState<Lang>('en');
  // An editor is only built when its tab is first opened, and then kept (hidden) so nothing is lost.
  const [opened, setOpened] = useState<Record<Lang, boolean>>({ en: true, bn: false });
  const [titleEn, setTitleEn] = useState(section.titleEn);
  const [titleBn, setTitleBn] = useState(section.titleBn ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const state = sectionState(section);

  function toggle() {
    setOpen((current) => !current);
    setBuilt(true);
  }

  function show(next: Lang) {
    setLanguage(next);
    setOpened((current) => ({ ...current, [next]: true }));
  }

  async function saveTitles() {
    const en = titleEn.trim();
    const bn = titleBn.trim();
    if (en === section.titleEn && bn === (section.titleBn ?? '')) return;
    if (!en) {
      setProblem('A section needs an English name.');
      setTitleEn(section.titleEn);
      return;
    }
    setProblem(await props.onRename({ titleEn: en, titleBn: bn || null }));
  }

  async function remove() {
    setDeleting(true);
    const message = await props.onDelete();
    if (message) {
      setProblem(message);
      setDeleting(false);
      setConfirming(false);
    }
  }

  return (
    <li
      className="studio-card"
      data-section-id={section.id}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        props.onDrop(index);
      }}
    >
      <div className="studio-card-head">
        <span
          className="studio-handle"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = 'move';
            props.onDragStart(index);
          }}
          title="Drag to change the order"
          aria-hidden="true"
        >
          ⋮⋮
        </span>
        <span className="studio-number">{index + 1}</span>
        <button
          type="button"
          className="studio-toggle"
          aria-expanded={open}
          aria-controls={`studio-body-${section.id}`}
          onClick={toggle}
        >
          <span className="studio-toggle-title">{section.titleEn}</span>
          <span className="studio-chevron" aria-hidden="true">
            {open ? '▲' : '▼'}
          </span>
        </button>
        <span className={`studio-state studio-state-${state}`}>{STATE_LABELS[state]}</span>
        {props.activity === 'busy' ? <span className="studio-activity">Saving…</span> : null}
        {props.activity === 'error' ? (
          <span className="studio-activity studio-activity-error">Not saved</span>
        ) : null}
        <span className="studio-move">
          <button
            type="button"
            className="admin-button"
            disabled={index === 0}
            onClick={() => props.onMove(index, index - 1)}
            aria-label={`Move “${section.titleEn}” up`}
          >
            ↑
          </button>
          <button
            type="button"
            className="admin-button"
            disabled={index === count - 1}
            onClick={() => props.onMove(index, index + 1)}
            aria-label={`Move “${section.titleEn}” down`}
          >
            ↓
          </button>
        </span>
      </div>

      <div id={`studio-body-${section.id}`} className="studio-card-body" hidden={!open}>
        <div className="studio-titles">
          <div className="admin-field">
            <label htmlFor={`title-en-${section.id}`}>Section name (English)</label>
            <input
              id={`title-en-${section.id}`}
              type="text"
              value={titleEn}
              onChange={(event) => setTitleEn(event.target.value)}
              onBlur={() => void saveTitles()}
            />
          </div>
          <div className="admin-field">
            <label htmlFor={`title-bn-${section.id}`}>Section name (Bangla, optional)</label>
            <input
              id={`title-bn-${section.id}`}
              type="text"
              lang="bn"
              value={titleBn}
              onChange={(event) => setTitleBn(event.target.value)}
              onBlur={() => void saveTitles()}
            />
          </div>
        </div>
        <div className="admin-actions studio-card-actions">
          <button type="button" className="admin-link-button" onClick={() => setConfirming(true)}>
            Delete section
          </button>
        </div>

        {confirming ? (
          <div className="studio-confirm" role="alertdialog" aria-label="Confirm delete">
            <p>
              Delete “{section.titleEn}” for good? Its English and Bangla text is removed, and so
              are the notes, bookmarks and reading progress students saved on it. This cannot be
              undone.
            </p>
            <div className="admin-actions">
              <button
                type="button"
                className="admin-danger"
                disabled={deleting}
                onClick={() => void remove()}
              >
                Yes, delete this section
              </button>
              <button
                type="button"
                className="admin-button"
                disabled={deleting}
                onClick={() => setConfirming(false)}
              >
                Keep it
              </button>
            </div>
          </div>
        ) : null}

        {problem ? (
          <p role="alert" className="admin-error">
            {problem}
          </p>
        ) : null}

        <div className="admin-tabs" role="tablist" aria-label={`Language of “${section.titleEn}”`}>
          {(['en', 'bn'] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={language === item}
              className={language === item ? 'is-active' : undefined}
              onClick={() => show(item)}
            >
              {item === 'en' ? 'English' : 'বাংলা (Bangla)'}
            </button>
          ))}
        </div>

        {built
          ? (['en', 'bn'] as const).map((item) =>
              opened[item] ? (
                <div key={item} hidden={language !== item}>
                  <StudioEditor
                    editorKey={`${section.id}:${item}`}
                    sectionId={section.id}
                    language={item}
                    initialHtml={startingHtml(section, item)}
                    initialStamp={section.languages[item].working?.updatedAt ?? null}
                    disabled={
                      section.languages[item].working !== null &&
                      section.languages[item].working?.status !== 'DRAFT'
                    }
                    label={`${item === 'en' ? 'English' : 'Bangla'} text for ${section.titleEn}`}
                    register={props.register}
                    onState={props.onState}
                    onHtml={props.onHtml}
                    onSaved={props.onSaved}
                  />
                  {section.languages[item].working !== null &&
                  section.languages[item].working?.status !== 'DRAFT' ? (
                    <p className="admin-note">
                      A previous publish was interrupted, so this text is locked. Press Publish
                      again to finish it.
                    </p>
                  ) : null}
                </div>
              ) : null,
            )
          : null}
      </div>
    </li>
  );
}
