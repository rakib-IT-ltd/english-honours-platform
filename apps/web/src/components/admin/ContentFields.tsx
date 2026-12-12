'use client';

import { fieldLabels, fieldRule } from '../../lib/adminRules';
import type { Lang } from '../../types/admin';
import type { StudyKind } from '../../types/study';

export interface FieldValues {
  text: string;
  note: string;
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
  const longText = kind !== 'VOCABULARY' && !(kind === 'QUOTATION' && language === 'bn');
  const box = (field: 'text' | 'note', label: string, required: boolean) => (
    <div className="admin-field">
      <label htmlFor={`${idPrefix}-${field}`}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <textarea
        id={`${idPrefix}-${field}`}
        lang={language}
        rows={field === 'text' && longText ? 12 : 4}
        value={values[field]}
        disabled={disabled}
        required={required}
        onChange={(event) => onChange({ ...values, [field]: event.target.value })}
      />
    </div>
  );
  return (
    <>
      {rule.text !== 'forbidden' ? box('text', labels.text, rule.text === 'required') : null}
      {rule.note !== 'forbidden' ? box('note', labels.note, rule.note === 'required') : null}
    </>
  );
}
