/** What `GET /search` returns (published material only). */
export interface SearchBook {
  id: string;
  titleEn: string;
  titleBn: string | null;
  author: string | null;
}

export interface SearchSection {
  id: string;
  bookId: string;
  titleEn: string;
  titleBn: string | null;
  bookTitleEn: string;
  bookTitleBn: string | null;
}

export interface SearchItem {
  itemId: string;
  kind: string;
  language: string;
  /** Where the words were found: the unit's text (the question) or its note (the answer). */
  field: 'text' | 'note';
  snippet: string;
  sectionId: string;
  sectionTitleEn: string;
  sectionTitleBn: string | null;
  isQuestionBank: boolean;
  bookId: string;
  bookTitleEn: string;
  bookTitleBn: string | null;
}

export interface SearchWriter {
  slug: string;
  name: string;
  nationality: string;
  occupation: string;
}

export interface SearchWork {
  slug: string;
  title: string;
  genre: string;
  writerSlug: string;
  writerName: string;
}

export interface SearchResults {
  query: string;
  books: SearchBook[];
  sections: SearchSection[];
  items: SearchItem[];
  /** Writer profiles; absent from older servers. */
  writers?: SearchWriter[];
  works?: SearchWork[];
}
