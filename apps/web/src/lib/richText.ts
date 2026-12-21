import type { StudyKind } from '../types/study';
import type { Lang } from '../types/admin';

/** Which boxes use the formatting editor: long writing, not vocabulary or short Bangla quotations. */
export const usesRichEditor = (kind: StudyKind, language: Lang): boolean =>
  kind !== 'VOCABULARY' && !(kind === 'QUOTATION' && language === 'bn');

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Plain text (blank lines between paragraphs, single line breaks inside) as editor HTML. */
export function plainToHtml(text: string | null | undefined): string {
  const trimmed = (text ?? '').replace(/\r\n?/g, '\n').trim();
  if (trimmed === '') return '';
  return trimmed
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** True when the HTML has no words, images-free: empty paragraphs and spaces only. */
export function htmlIsEmpty(html: string): boolean {
  return (
    html
      .replace(/<(?!\/?(?:table|hr)\b)[^>]*>/gi, '')
      .replace(/&nbsp;/g, ' ')
      .trim() === '' && !/<(table|hr)\b/i.test(html)
  );
}
