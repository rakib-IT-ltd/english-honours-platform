'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAction } from '../../hooks/useAction';
import {
  addWriterImage,
  addWriterItem,
  addWriterWork,
  changeWriterImage,
  changeWriterItem,
  deleteWriterImage,
  deleteWriterItem,
  saveWriterSection,
  uploadImage,
  type WriterListKind,
} from '../../lib/adminApi';
import { IMAGE_ACCEPT, preparePicture } from '../../lib/imageUpload';
import { pictureUrl } from '../../lib/richText';
import {
  CERTAINTY_LABELS,
  GENRE_LABELS,
  IMAGE_FIELD_LABELS,
  IMAGE_ROLE_LABELS,
  QUESTION_TYPE_LABELS,
  SECTION_LABELS,
  orEmpty,
  yearOrNull,
} from '../../lib/writerRules';
import type { WriterDetails, WriterImageRow } from '../../types/writers';
import { RichTextEditor } from './RichTextEditor';

type Props = { writer: WriterDetails; reload: () => void };

function Feedback({ error, done }: { error: string | null; done: string | null }) {
  return (
    <>
      {error ? (
        <p role="alert" className="admin-error">
          {error}
        </p>
      ) : null}
      {done ? <p role="status">{done}</p> : null}
    </>
  );
}

function options(labels: Record<string, string>) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}

// --- The 15 sections ------------------------------------------------------------------------------

export function SectionsTab({ writer, reload }: Props) {
  const [key, setKey] = useState('introduction');
  const saved = writer.sections.find((row) => row.key === key);
  const [html, setHtml] = useState(saved?.html ?? '');
  const { busy, error, done, run } = useAction();
  function choose(next: string) {
    setKey(next);
    setHtml(writer.sections.find((row) => row.key === next)?.html ?? '');
  }
  return (
    <div>
      <p className="admin-note">
        Write in your own words. Sections left empty are not shown to readers.
      </p>
      <div className="admin-tabs" role="group" aria-label="Profile sections">
        {Object.entries(SECTION_LABELS).map(([sectionKey, label]) => (
          <button
            key={sectionKey}
            type="button"
            className={sectionKey === key ? 'is-active' : ''}
            aria-pressed={sectionKey === key}
            onClick={() => choose(sectionKey)}
          >
            {label}
            {writer.missingSections.includes(sectionKey) ? '' : ' ✓'}
          </button>
        ))}
      </div>
      <RichTextEditor
        key={key}
        id={`writer-section-${key}`}
        language="en"
        label={SECTION_LABELS[key] ?? key}
        value={html}
        disabled={busy}
        onChange={setHtml}
      />
      <Feedback error={error} done={done} />
      <button
        type="button"
        className="admin-button"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            await saveWriterSection(writer.id, key, html);
            reload();
          }, 'Saved.')
        }
      >
        Save this section
      </button>
    </div>
  );
}

// --- Pictures -------------------------------------------------------------------------------------

interface ImageForm {
  role: string;
  caption: string;
  explanation: string;
  connection: string;
  altText: string;
  sourceName: string;
  sourceUrl: string;
  creator: string;
  licence: string;
  licenceUrl: string;
  sectionKey: string;
  inGallery: boolean;
  isPrimary: boolean;
  licenceVerified: boolean;
}

const emptyImage: ImageForm = {
  role: 'PORTRAIT',
  caption: '',
  explanation: '',
  connection: '',
  altText: '',
  sourceName: '',
  sourceUrl: '',
  creator: '',
  licence: '',
  licenceUrl: '',
  sectionKey: '',
  inGallery: true,
  isPrimary: false,
  licenceVerified: false,
};

const fromRow = (row: WriterImageRow): ImageForm => ({
  role: row.role,
  caption: row.caption,
  explanation: orEmpty(row.explanation),
  connection: orEmpty(row.connection),
  altText: orEmpty(row.altText),
  sourceName: orEmpty(row.sourceName),
  sourceUrl: orEmpty(row.sourceUrl),
  creator: orEmpty(row.creator),
  licence: orEmpty(row.licence),
  licenceUrl: orEmpty(row.licenceUrl),
  sectionKey: orEmpty(row.sectionKey),
  inGallery: row.inGallery,
  isPrimary: row.isPrimary,
  licenceVerified: row.licenceVerified,
});

function ImageFields({
  form,
  setForm,
  disabled,
  prefix,
}: {
  form: ImageForm;
  setForm: (next: ImageForm) => void;
  disabled: boolean;
  prefix: string;
}) {
  const text = (key: keyof ImageForm, label: string, area = false) => (
    <div className="admin-field">
      <label htmlFor={`${prefix}-${key}`}>{label}</label>
      {area ? (
        <textarea
          id={`${prefix}-${key}`}
          rows={2}
          disabled={disabled}
          value={form[key] as string}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      ) : (
        <input
          id={`${prefix}-${key}`}
          disabled={disabled}
          value={form[key] as string}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      )}
    </div>
  );
  return (
    <>
      <div className="admin-field">
        <label htmlFor={`${prefix}-role`}>Kind of picture</label>
        <select
          id={`${prefix}-role`}
          disabled={disabled}
          value={form.role}
          onChange={(event) => setForm({ ...form, role: event.target.value })}
        >
          {options(IMAGE_ROLE_LABELS)}
        </select>
      </div>
      {text('caption', 'Caption')}
      {text('altText', 'Description for screen readers')}
      {text('explanation', 'Explanation (what the picture shows)', true)}
      {text('connection', 'Connection to the writer', true)}
      {text('sourceName', 'Source (for example, the museum or the Wikimedia Commons page)')}
      {text('sourceUrl', 'Source web address')}
      {text('creator', 'Creator')}
      {text('licence', 'Licence (for example, Public domain, CC BY-SA 4.0)')}
      {text('licenceUrl', 'Licence web address')}
      <div className="admin-field">
        <label htmlFor={`${prefix}-sectionKey`}>Show inside this section (optional)</label>
        <select
          id={`${prefix}-sectionKey`}
          disabled={disabled}
          value={form.sectionKey}
          onChange={(event) => setForm({ ...form, sectionKey: event.target.value })}
        >
          <option value="">No particular section</option>
          {options(SECTION_LABELS)}
        </select>
      </div>
      <label>
        <input
          type="checkbox"
          disabled={disabled}
          checked={form.inGallery}
          onChange={(event) => setForm({ ...form, inGallery: event.target.checked })}
        />{' '}
        Show in the gallery
      </label>{' '}
      <label>
        <input
          type="checkbox"
          disabled={disabled || form.role !== 'PORTRAIT'}
          checked={form.isPrimary}
          onChange={(event) => setForm({ ...form, isPrimary: event.target.checked })}
        />{' '}
        Main portrait
      </label>
      <p>
        <label>
          <input
            type="checkbox"
            disabled={disabled}
            checked={form.licenceVerified}
            onChange={(event) => setForm({ ...form, licenceVerified: event.target.checked })}
          />{' '}
          I checked this licence at the source
        </label>
      </p>
      <p className="admin-note">
        Readers see a picture only when the caption, description, source and licence are filled in
        and the licence is ticked as checked. Never tick it from memory.
      </p>
    </>
  );
}

const imageBody = (form: ImageForm) => ({ ...form, sectionKey: form.sectionKey || null });

function PictureRow({ row, reload }: { row: WriterImageRow; reload: () => void }) {
  const [form, setForm] = useState(fromRow(row));
  const { busy, error, done, run } = useAction();
  return (
    <li>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pictureUrl(row.path)} alt={row.altText ?? ''} width={120} />
      <strong> {row.caption}</strong>{' '}
      {row.missing.length > 0 ? (
        <span className="admin-note">
          Hidden from readers. Still needed:{' '}
          {row.missing.map((field) => IMAGE_FIELD_LABELS[field] ?? field).join(', ')}
          {!row.licenceVerified ? '; licence not ticked as checked' : ''}
        </span>
      ) : row.licenceVerified ? (
        <span className="admin-note">Visible to readers</span>
      ) : (
        <span className="admin-note">Hidden from readers: licence not ticked as checked</span>
      )}
      <details>
        <summary>Edit</summary>
        <ImageFields form={form} setForm={setForm} disabled={busy} prefix={`img-${row.id}`} />
        <Feedback error={error} done={done} />
        <div className="admin-actions">
          <button
            type="button"
            className="admin-button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await changeWriterImage(row.id, imageBody(form));
                reload();
              }, 'Saved.')
            }
          >
            Save picture details
          </button>
          <button
            type="button"
            className="admin-button admin-danger"
            disabled={busy}
            onClick={() => {
              if (!window.confirm('Remove this picture from the profile?')) return;
              void run(async () => {
                await deleteWriterImage(row.id);
                reload();
              });
            }}
          >
            Remove
          </button>
        </div>
      </details>
    </li>
  );
}

export function PicturesTab({ writer, reload }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState(emptyImage);
  const { busy, error, done, run } = useAction();
  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (!file) return;
    const ok = await run(async () => {
      const uploaded = await uploadImage(await preparePicture(file));
      await addWriterImage(writer.id, { imageId: uploaded.id, ...imageBody(form) });
      reload();
    }, 'Picture added.');
    if (ok) {
      setFile(null);
      setForm(emptyImage);
    }
  }
  return (
    <div>
      <p className="admin-note">
        Only add pictures whose source and licence you have checked. Pictures are never guessed or
        invented; with none, the profile simply shows no picture.
      </p>
      <ul className="admin-units">
        {writer.images.map((row) => (
          <PictureRow
            key={`${row.id}-${row.licenceVerified}-${row.caption}`}
            row={row}
            reload={reload}
          />
        ))}
      </ul>
      <details className="admin-add">
        <summary>Add a picture</summary>
        <form onSubmit={(event) => void add(event)}>
          <div className="admin-field">
            <label htmlFor="writer-new-picture">Picture file (JPEG, PNG or WebP)</label>
            <input
              id="writer-new-picture"
              type="file"
              accept={IMAGE_ACCEPT}
              disabled={busy}
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </div>
          <ImageFields form={form} setForm={setForm} disabled={busy} prefix="new-img" />
          <Feedback error={error} done={done} />
          <button type="submit" className="admin-button" disabled={busy || !file}>
            Upload and add
          </button>
        </form>
      </details>
    </div>
  );
}

// --- Works ----------------------------------------------------------------------------------------

export function WorksTab({ writer, reload }: Props) {
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('TRAGEDY');
  const { busy, error, run } = useAction();
  return (
    <div>
      <ul className="admin-units">
        {writer.works.map((work) => (
          <li key={work.id}>
            <Link href={`/admin/writers/work?id=${encodeURIComponent(work.id)}`}>{work.title}</Link>{' '}
            <span className="admin-note">
              {GENRE_LABELS[work.genre] ?? work.genre} ·{' '}
              {work.status === 'PUBLISHED' ? 'Published' : 'Draft'}
            </span>
          </li>
        ))}
      </ul>
      {writer.works.length === 0 ? <p>No works yet.</p> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await addWriterWork(writer.id, { title, genre });
            setTitle('');
            reload();
          });
        }}
      >
        <div className="admin-row">
          <div className="admin-field">
            <label htmlFor="new-work-title">Title of a work</label>
            <input
              id="new-work-title"
              required
              value={title}
              disabled={busy}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="admin-field">
            <label htmlFor="new-work-genre">Kind</label>
            <select
              id="new-work-genre"
              value={genre}
              disabled={busy}
              onChange={(event) => setGenre(event.target.value)}
            >
              {options(GENRE_LABELS)}
            </select>
          </div>
        </div>
        <Feedback error={error} done={null} />
        <button type="submit" className="admin-button" disabled={busy}>
          Add work as a draft
        </button>
      </form>
    </div>
  );
}

// --- Timeline, references, questions --------------------------------------------------------------

type Item = { id: string } & Record<string, unknown>;

/** One editable row of a small list: shows its fields, saves changes, deletes. */
function ItemRow({
  kind,
  item,
  fields,
  reload,
}: {
  kind: WriterListKind;
  item: Item;
  fields: FieldSpec[];
  reload: () => void;
}) {
  const [values, setValues] = useState(startValues(fields, item));
  const { busy, error, run } = useAction();
  return (
    <li>
      <Fields
        fields={fields}
        values={values}
        setValues={setValues}
        disabled={busy}
        prefix={item.id}
      />
      <Feedback error={error} done={null} />
      <div className="admin-actions">
        <button
          type="button"
          className="admin-button"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await changeWriterItem(kind, item.id, toBody(fields, values));
              reload();
            })
          }
        >
          Save
        </button>
        <button
          type="button"
          className="admin-button admin-danger"
          disabled={busy}
          onClick={() => {
            if (!window.confirm('Delete this entry?')) return;
            void run(async () => {
              await deleteWriterItem(kind, item.id);
              reload();
            });
          }}
        >
          Delete
        </button>
      </div>
    </li>
  );
}

interface FieldSpec {
  key: string;
  label: string;
  type: 'text' | 'area' | 'year' | 'select' | 'check';
  choices?: Record<string, string>;
  required?: boolean;
}
type Values = Record<string, string | boolean>;

const startValues = (fields: FieldSpec[], item: Record<string, unknown>): Values =>
  Object.fromEntries(
    fields.map((field) => {
      const raw = item[field.key];
      if (field.type === 'check') return [field.key, raw === true];
      return [field.key, raw === null || raw === undefined ? '' : String(raw)];
    }),
  );

function toBody(fields: FieldSpec[], values: Values) {
  const body: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.key];
    if (field.type === 'year') body[field.key] = yearOrNull(String(value));
    else body[field.key] = value;
  }
  return body;
}

function Fields({
  fields,
  values,
  setValues,
  disabled,
  prefix,
}: {
  fields: FieldSpec[];
  values: Values;
  setValues: (next: Values) => void;
  disabled: boolean;
  prefix: string;
}) {
  return (
    <>
      {fields.map((field) => {
        const id = `${prefix}-${field.key}`;
        const set = (value: string | boolean) => setValues({ ...values, [field.key]: value });
        if (field.type === 'check') {
          return (
            <p key={field.key}>
              <label>
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={values[field.key] === true}
                  onChange={(event) => set(event.target.checked)}
                />{' '}
                {field.label}
              </label>
            </p>
          );
        }
        return (
          <div className="admin-field" key={field.key}>
            <label htmlFor={id}>{field.label}</label>
            {field.type === 'area' ? (
              <textarea
                id={id}
                rows={3}
                disabled={disabled}
                value={String(values[field.key])}
                onChange={(event) => set(event.target.value)}
              />
            ) : field.type === 'select' ? (
              <select
                id={id}
                disabled={disabled}
                value={String(values[field.key])}
                onChange={(event) => set(event.target.value)}
              >
                {options(field.choices ?? {})}
              </select>
            ) : (
              <input
                id={id}
                disabled={disabled}
                required={field.required}
                value={String(values[field.key])}
                onChange={(event) => set(event.target.value)}
              />
            )}
          </div>
        );
      })}
    </>
  );
}

function ItemList({
  writer,
  reload,
  kind,
  items,
  fields,
  empty,
  addLabel,
  note,
}: Props & {
  kind: WriterListKind;
  items: Item[];
  fields: FieldSpec[];
  empty: Values;
  addLabel: string;
  note: string;
}) {
  const [values, setValues] = useState<Values>(empty);
  const { busy, error, run } = useAction();
  return (
    <div>
      <p className="admin-note">{note}</p>
      <ul className="admin-units">
        {items.map((item) => (
          <ItemRow key={item.id} kind={kind} item={item} fields={fields} reload={reload} />
        ))}
      </ul>
      {items.length === 0 ? <p>Nothing here yet.</p> : null}
      <details className="admin-add">
        <summary>{addLabel}</summary>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await addWriterItem(writer.id, kind, toBody(fields, values));
              setValues(empty);
              reload();
            });
          }}
        >
          <Fields
            fields={fields}
            values={values}
            setValues={setValues}
            disabled={busy}
            prefix={`new-${kind}`}
          />
          <Feedback error={error} done={null} />
          <button type="submit" className="admin-button" disabled={busy}>
            Add
          </button>
        </form>
      </details>
    </div>
  );
}

const timelineFields: FieldSpec[] = [
  {
    key: 'yearLabel',
    label: 'Date as written (for example, 1564 or c. 1590)',
    type: 'text',
    required: true,
  },
  { key: 'sortYear', label: 'Year for ordering (a number)', type: 'year', required: true },
  { key: 'text', label: 'What happened', type: 'area' },
  { key: 'certainty', label: 'How sure is the date?', type: 'select', choices: CERTAINTY_LABELS },
];
const referenceFields: FieldSpec[] = [
  { key: 'citation', label: 'Reference (author, title, publisher, year)', type: 'area' },
  { key: 'url', label: 'Web address (optional)', type: 'text' },
];
const questionFields: FieldSpec[] = [
  { key: 'type', label: 'Kind of question', type: 'select', choices: QUESTION_TYPE_LABELS },
  { key: 'question', label: 'Question', type: 'area' },
  { key: 'answerNotes', label: 'Notes for an answer', type: 'area' },
  { key: 'sourceVerified', label: 'This is a verified past examination question', type: 'check' },
  { key: 'sourceNote', label: 'Where it was verified (required if ticked)', type: 'text' },
];

export function TimelineTab(props: Props) {
  return (
    <ItemList
      {...props}
      kind="timeline"
      items={props.writer.timeline as unknown as Item[]}
      fields={timelineFields}
      empty={{ yearLabel: '', sortYear: '', text: '', certainty: 'ESTABLISHED' }}
      addLabel="Add a date"
      note="Mark a date Approximate, Traditional or Disputed when it is not firmly documented."
    />
  );
}

export function ReferencesTab(props: Props) {
  return (
    <ItemList
      {...props}
      kind="references"
      items={props.writer.references as unknown as Item[]}
      fields={referenceFields}
      empty={{ citation: '', url: '' }}
      addLabel="Add a reference"
      note="Record the sources the profile was written from."
    />
  );
}

export function QuestionsTab(props: Props) {
  return (
    <ItemList
      {...props}
      kind="questions"
      items={props.writer.examQuestions as unknown as Item[]}
      fields={questionFields}
      empty={{
        type: 'SHORT',
        question: '',
        answerNotes: '',
        sourceVerified: false,
        sourceNote: '',
      }}
      addLabel="Add a practice question"
      note="These are practice questions. Tick “verified past examination question” only with a recorded source."
    />
  );
}
