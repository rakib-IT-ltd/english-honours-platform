// What the public writer endpoints return (no sign-in needed; published material only).

export interface PublicWriterImage {
  id: string;
  path: string;
  role: string;
  sectionKey: string | null;
  inGallery: boolean;
  isPrimary: boolean;
  caption: string;
  explanation: string | null;
  connection: string | null;
  altText: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  creator: string | null;
  licence: string | null;
  licenceUrl: string | null;
}

export interface WriterCardData {
  id: string;
  slug: string;
  name: string;
  birthYear: number | null;
  deathYear: number | null;
  birthLabel: string | null;
  deathLabel: string | null;
  nationality: string;
  occupation: string;
  intro: string;
  periods: string[];
  categories: string[];
  featured: boolean;
  portrait: PublicWriterImage | null;
}

export interface WriterFacets {
  periods: { value: string; count: number }[];
  categories: { value: string; count: number }[];
  nationalities: { value: string; count: number }[];
  letters: { value: string; count: number }[];
}

export interface WriterLibrary {
  total: number;
  writers: WriterCardData[];
  facets: WriterFacets;
}

export interface PublicSection {
  key: string;
  html: string | null;
  text: string;
}

export interface PublicWriterWork {
  id: string;
  slug: string;
  title: string;
  genre: string;
  publicationInfo: string | null;
  certainty: string;
  summary: string | null;
  bookId: string | null;
}

export interface WriterProfileData extends Omit<WriterCardData, 'portrait' | 'featured'> {
  fullName: string;
  sections: PublicSection[];
  images: PublicWriterImage[];
  works: PublicWriterWork[];
  timeline: { id: string; yearLabel: string; text: string; certainty: string }[];
  references: { id: string; citation: string; url: string | null }[];
  examQuestions: {
    id: string;
    type: string;
    question: string;
    answerNotes: string | null;
    sourceVerified: boolean;
    sourceNote: string | null;
  }[];
}

export interface WriterWorkData extends Omit<PublicWriterWork, 'id'> {
  id: string;
  writer: { slug: string; name: string };
  sections: PublicSection[];
}
