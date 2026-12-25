import type { StudyKind } from '../types/study';
import type { Lang } from '../types/admin';
import { getApiBaseUrl } from './api';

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
      .replace(/<(?!\/?(?:table|hr|img)\b)[^>]*>/gi, '')
      .replace(/&nbsp;/g, ' ')
      .trim() === '' && !/<(table|hr|img)\b/i.test(html)
  );
}

const IMAGE_PATH = '/study-images/';

/** Stored text refers to pictures as `/study-images/<id>`; this adds the API address in front. */
export function withImageBase(html: string): string {
  const base = getApiBaseUrl();
  if (!base) return html;
  return html.replace(/(<img\b[^>]*?\ssrc=")(\/study-images\/)/gi, `$1${base}$2`);
}

/** The reverse, for HTML coming out of the editor (the server also canonicalises it). */
export function stripImageBase(html: string): string {
  const base = getApiBaseUrl();
  if (!base) return html;
  return html.split(`${base}${IMAGE_PATH}`).join(IMAGE_PATH);
}

/** The full address of a stored picture path such as `/study-images/<id>`. */
export function pictureUrl(path: string): string {
  const base = getApiBaseUrl();
  return base ? `${base}${path}` : path;
}
