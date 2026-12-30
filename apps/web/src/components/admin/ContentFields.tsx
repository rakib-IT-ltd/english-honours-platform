'use client';

import { fieldLabels, fieldRule } from '../../lib/adminRules';
import { htmlIsEmpty, usesRichEditor } from '../../lib/richText';
import { RichTextEditor } from './RichTextEditor';
import type { Lang } from '../../types/admin';
import type { StudyKind } from '../../types/study';

export interface FieldValues {
  text: string;
  note: string;
  /** An example sentence (English vocabulary only). */
  example: string;
  /** Formatted text, for the kinds that use the formatting editor (then `text` is not used). */
  html: string;
}

/** What to send to the server for these boxes: formatted text as html, everything else as text. */
export function toBody(
  kind: StudyKind,
  language: Lang,
  values: FieldValues,
): { text?: string | null; html?: string | null; note: string | null; example: string | null } {
  const note = values.note.trim() || null;
  const example = values.example.trim() || null;
  if (usesRichEditor(kind, language)) {
    return { html: htmlIsEmpty(values.html) ? null : values.html, note, example };
  }
  return { text: values.text.trim() || null, note, example };
}

/** The boxes for one kind and language; a box the rules forbid is not shown at all. */
export function ContentFields({
  kind,
  language,
  values,
  onChange,
  disabled,
  idPrefix,
}: {
  kind: StudyKind;
  language: Lang;
  values: FieldValues;
  onChange: (next: FieldValues) => void;
  disabled?: boolean;
  idPrefix: string;
}) {
  const rule = fieldRule(kind, language);
  if (!rule)
    return <p>This kind of unit has no {language === 'en' ? 'English' : 'Bangla'} version.</p>;
  const labels = fieldLabels(kind, language);
  const longText = usesRichEditor(kind, language);
  const box = (field: 'text' | 'note' | 'example', label: string, required: boolean) => (
    <div className="admin-field">
      <label htmlFor={`${idPrefix}-${field}`}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {field === 'text' && longText ? (
        <RichTextEditor
          id={`${idPrefix}-${field}`}
          language={language}
          label={label}
          value={values.html}
          disabled={disabled}
          onChange={(html) => onChange({ ...values, html })}
        />
      ) : (
        <textarea
          id={`${idPrefix}-${field}`}
          lang={language}
          rows={field === 'text' && longText ? 12 : 4}
          value={values[field]}
          disabled={disabled}
          required={required}
          onChange={(event) => onChange({ ...values, [field]: event.target.value })}
        />
      )}
    </div>
  );
  return (
    <>
      {rule.text !== 'forbidden' ? box('text', labels.text, rule.text === 'required') : null}
      {rule.note !== 'forbidden' ? box('note', labels.note, rule.note === 'required') : null}
      {rule.example && rule.example !== 'forbidden'
        ? box('example', labels.example, rule.example === 'required')
        : null}
    </>
  );
}
