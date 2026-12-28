// Words and small helpers for the Owner's writer screens. The vocabulary mirrors the server's
// (backend/api/src/writers/writer-rules.ts); the server is what actually enforces it.

export const PERIOD_LABELS: Record<string, string> = {
  OLD_ENGLISH: 'Old English',
  MIDDLE_ENGLISH: 'Middle English',
  RENAISSANCE: 'Renaissance',
  SEVENTEENTH_CENTURY: 'Seventeenth century',
  RESTORATION: 'Restoration',
  AUGUSTAN: 'Augustan',
  ROMANTIC: 'Romantic',
  VICTORIAN: 'Victorian',
  MODERN: 'Modern',
  CONTEMPORARY: 'Contemporary',
};

export const CATEGORY_LABELS: Record<string, string> = {
  POET: 'Poet',
  DRAMATIST: 'Dramatist',
  NOVELIST: 'Novelist',
  ESSAYIST: 'Essayist',
  SHORT_STORY_WRITER: 'Short story writer',
  LITERARY_CRITIC: 'Literary critic',
};

export const GENRE_LABELS: Record<string, string> = {
  TRAGEDY: 'Tragedy',
  COMEDY: 'Comedy',
  HISTORY: 'History play',
  ROMANCE: 'Romance',
  POETRY: 'Poetry',
  NOVEL: 'Novel',
  SHORT_STORY: 'Short story',
  ESSAY: 'Essay',
  PLAY: 'Play',
  CRITICISM: 'Criticism',
  OTHER: 'Other',
};

export const CERTAINTY_LABELS: Record<string, string> = {
  ESTABLISHED: 'Established',
  APPROXIMATE: 'Approximate',
  TRADITIONAL: 'Traditional',
  DISPUTED: 'Disputed',
};

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  SHORT: 'Short',
  DESCRIPTIVE: 'Descriptive',
  ANALYTICAL: 'Analytical',
};

export const IMAGE_ROLE_LABELS: Record<string, string> = {
  PORTRAIT: 'Portrait',
  PLACE: 'Place',
  MANUSCRIPT: 'Manuscript',
  EDITION: 'Edition or title page',
  OBJECT: 'Object',
  DOCUMENT: 'Document',
  MEMORIAL: 'Memorial',
  OTHER: 'Other',
};

export const SECTION_LABELS: Record<string, string> = {
  introduction: 'Introduction',
  'early-life': 'Early life',
  education: 'Education',
  'personal-life': 'Personal life',
  'historical-background': 'Historical and social background',
  'literary-career': 'Literary career',
  'major-works': 'Major works',
  'writing-style': 'Writing style',
  themes: 'Themes',
  philosophy: 'Literary philosophy',
  contributions: 'Contributions',
  influences: 'Influences',
  'critical-reception': 'Critical reception',
  legacy: 'Legacy',
  'exam-notes': 'Important facts and examination notes',
};

export const WORK_SECTION_LABELS: Record<string, string> = {
  introduction: 'Introduction',
  background: 'Background',
  summary: 'Summary',
  characters: 'Characters',
  themes: 'Themes',
  style: 'Style and language',
  analysis: 'Analysis',
  significance: 'Significance',
  'related-materials': 'Related materials',
};

/** Empty or blank text becomes null (the server stores "nothing" for an optional field). */
export const orEmpty = (value: string | null | undefined): string => value ?? '';

/** "1564" -> 1564, "" -> null, anything else -> undefined (not a whole number). */
export function yearOrNull(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  return /^-?\d{1,4}$/.test(trimmed) ? Number(trimmed) : undefined;
}

/** What still stops a draft writer from being published, in plain words. */
export function publishBlockers(writer: {
  periods: string[];
  categories: string[];
  missingSections: string[];
}): string[] {
  const blockers: string[] = [];
  if (writer.periods.length === 0) blockers.push('Choose at least one literary period.');
  if (writer.categories.length === 0) blockers.push('Choose at least one category.');
  if (writer.missingSections.includes('introduction')) blockers.push('Write the Introduction.');
  return blockers;
}

/** Fields of a picture that readers need before they may see it (matches the server's list). */
export const IMAGE_FIELD_LABELS: Record<string, string> = {
  caption: 'caption',
  altText: 'description for screen readers',
  sourceName: 'source',
  licence: 'licence',
};
