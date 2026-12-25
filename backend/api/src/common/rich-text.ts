import sanitizeHtml from 'sanitize-html';

// Rich text for study material. The editor produces HTML; the server NEVER trusts it. Everything is
// cleaned here (only a short list of tags, attributes and style properties survives) before it is
// stored and again before it is served, and a plain-text form is derived for everything that reads
// only `text` (older apps, version comparison).

const COLOUR =
  /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/i;
const LENGTH = /^\d{1,3}(\.\d{1,2})?(px|pt|em|rem|%)$/;
const FONT_FAMILY = /^[\p{L}\p{N}\s,'"-]{1,200}$/u;

const STYLES = {
  'text-align': [/^(left|right|center|justify)$/],
  color: [COLOUR],
  'background-color': [COLOUR],
  'font-family': [FONT_FAMILY],
  'font-size': [LENGTH],
  'line-height': [/^\d{1,2}(\.\d{1,2})?$/, LENGTH],
  'margin-left': [LENGTH],
  'margin-top': [LENGTH],
  'margin-bottom': [LENGTH],
};

export const STUDY_IMAGE_PATH = '/study-images';
const STUDY_IMAGE_SRC =
  /(?:^|\/)study-images\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[?#].*)?$/i;

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'strike',
    'sub',
    'sup',
    'mark',
    'span',
    'h1',
    'h2',
    'h3',
    'ul',
    'ol',
    'li',
    'blockquote',
    'hr',
    'a',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'img',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel', 'title'],
    ol: ['start'],
    img: ['src', 'alt'],
    th: ['colspan', 'rowspan', 'style'],
    td: ['colspan', 'rowspan', 'style'],
    '*': ['style', 'lang'],
  },
  allowedStyles: { '*': STYLES },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  // An <img> survives only when it points at one of OUR stored pictures; its address is rewritten to
  // the canonical form `/study-images/<id>` (each client adds its own API address in front).
  exclusiveFilter: (frame) => frame.tag === 'img' && !frame.attribs['src'],
  transformTags: {
    img: (tagName, attribs) => {
      const id = STUDY_IMAGE_SRC.exec(attribs['src'] ?? '')?.[1];
      const clean: Record<string, string> = id
        ? {
            src: `${STUDY_IMAGE_PATH}/${id.toLowerCase()}`,
            alt: (attribs['alt'] ?? '').slice(0, 300),
          }
        : {};
      return { tagName, attribs: clean };
    },
    a: (tagName, attribs) => ({
      tagName,
      attribs: {
        ...attribs,
        target: '_blank',
        rel: 'noopener noreferrer nofollow',
      },
    }),
  },
};

/** Cleans editor HTML. Anything outside the allowed list is removed; text content is kept. */
export function sanitiseHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS).trim();
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

function decode(text: string): string {
  return text
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (match) => ENTITIES[match] ?? match)
    .replace(/&#(\d{1,6});/g, (_, code: string) => {
      const point = Number(code);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
    })
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, code: string) => {
      const point = parseInt(code, 16);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
    });
}

/**
 * The plain-text form of (cleaned) HTML: paragraphs, headings, quotes and list items on their own
 * lines, blank line between paragraphs, no markup. Bangla and English text pass through untouched.
 */
export function htmlToPlainText(html: string): string {
  const marked = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n\n')
    .replace(/<\/(p|h[1-3]|blockquote|ul|ol|table)>/gi, '\n\n')
    .replace(/<\/(li|tr)>/gi, '\n')
    .replace(/<\/(td|th)>/gi, '\t');
  const stripped = sanitizeHtml(marked, { allowedTags: [], allowedAttributes: {} });
  return decode(stripped)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\t+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface RichContent {
  /** Cleaned HTML, or null when there is no visible text. */
  html: string | null;
  /** Plain-text form of the same content, or null when empty. */
  text: string | null;
}

/** Cleans editor HTML and derives its plain text. Content with no visible text becomes null. */
export function richContent(input: string): RichContent {
  const html = sanitiseHtml(input);
  const text = htmlToPlainText(html);
  if (text === '' && !/<(hr|table|img)\b/i.test(html)) return { html: null, text: null };
  return { html, text: text === '' ? null : text };
}
