import { ApiProperty } from '@nestjs/swagger';
import { STUDY_KINDS } from '../study-kinds.js';

export class SectionSummaryDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) bookId!: string;
  @ApiProperty({ type: Number }) sequence!: number;
  @ApiProperty({ type: String }) titleEn!: string;
  @ApiProperty({ type: String, nullable: true }) titleBn!: string | null;
  @ApiProperty({ type: String, nullable: true }) subtitleEn!: string | null;
  @ApiProperty({ type: String, nullable: true }) subtitleBn!: string | null;
  @ApiProperty({ type: Boolean, description: 'Development sample content (labelled in the UI)' })
  isSample!: boolean;
  @ApiProperty({ type: Boolean, description: 'The book-wide Questions & Answers holder' })
  isQuestionBank!: boolean;
  @ApiProperty({ enum: STUDY_KINDS, isArray: true, description: 'Kinds of material available' })
  availableKinds!: string[];
}

/** One language's published text of a unit, with its version. */
export class LanguageVersionDto {
  @ApiProperty({ type: String, nullable: true }) text!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Formatted (cleaned HTML) form of text; null when written as plain text',
  })
  html!: string | null;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Example sentence (vocabulary)' })
  example!: string | null;
  @ApiProperty({ type: Number, description: 'Version number of the published revision' })
  version!: number;
  @ApiProperty({
    type: String,
    nullable: true,
    format: 'date-time',
    description: 'Not recorded for content published before the CMS existed',
  })
  publishedAt!: string | null;
}

export class StudyItemLanguagesDto {
  @ApiProperty({ type: LanguageVersionDto, nullable: true }) en!: LanguageVersionDto | null;
  @ApiProperty({ type: LanguageVersionDto, nullable: true }) bn!: LanguageVersionDto | null;
}

export class StudyItemDto {
  @ApiProperty({ type: String, description: 'Stable content id of the unit' }) id!: string;
  @ApiProperty({ enum: STUDY_KINDS }) kind!: string;
  @ApiProperty({ type: Number }) sequence!: number;
  @ApiProperty({
    type: String,
    nullable: true,
    enum: ['BRIEF', 'SHORT', 'BROAD'],
    description: 'For a question: brief, short or broad (null = not sorted yet)',
  })
  questionType!: string | null;
  @ApiProperty({ type: String, nullable: true }) textEn!: string | null;
  @ApiProperty({ type: String, nullable: true }) textBn!: string | null;
  @ApiProperty({ type: String, nullable: true }) noteEn!: string | null;
  @ApiProperty({ type: String, nullable: true }) exampleEn!: string | null;
  @ApiProperty({ type: String, nullable: true }) noteBn!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Formatted (cleaned HTML) form of textEn; textEn is always its plain-text form',
  })
  htmlEn!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Formatted form of textBn' })
  htmlBn!: string | null;
  @ApiProperty({
    type: StudyItemLanguagesDto,
    description: 'The same text per language: only PUBLISHED versions; null = not available yet',
  })
  languages!: StudyItemLanguagesDto;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'For a Bangla explanation: the original-text unit it explains (not set yet)',
  })
  supportsItemId!: string | null;
}

export class SectionDetailDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) bookId!: string;
  @ApiProperty({ type: Number }) sequence!: number;
  @ApiProperty({ type: String }) titleEn!: string;
  @ApiProperty({ type: String, nullable: true }) titleBn!: string | null;
  @ApiProperty({ type: String, nullable: true }) subtitleEn!: string | null;
  @ApiProperty({ type: String, nullable: true }) subtitleBn!: string | null;
  @ApiProperty({ type: Boolean }) isSample!: boolean;
  @ApiProperty({ type: Boolean }) isQuestionBank!: boolean;
  @ApiProperty({ type: StudyItemDto, isArray: true }) items!: StudyItemDto[];
  @ApiProperty({ type: String, nullable: true }) previousSectionId!: string | null;
  @ApiProperty({ type: String, nullable: true }) nextSectionId!: string | null;
}

export class ResourceSectionDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: Number }) sequence!: number;
  @ApiProperty({ type: String }) titleEn!: string;
  @ApiProperty({ type: String, nullable: true }) titleBn!: string | null;
  @ApiProperty({ type: Boolean }) isSample!: boolean;
  @ApiProperty({ type: Boolean }) isQuestionBank!: boolean;
  @ApiProperty({ type: StudyItemDto, isArray: true }) items!: StudyItemDto[];
}

export class NoteDto {
  @ApiProperty({ type: String }) sectionId!: string;
  @ApiProperty({ type: String }) body!: string;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: string;
}

export class MyStudyDto {
  @ApiProperty({ type: String, isArray: true }) completedSectionIds!: string[];
  @ApiProperty({ type: String, nullable: true, description: 'Most recently opened section' })
  lastSectionId!: string | null;
  @ApiProperty({ type: String, isArray: true }) bookmarkedSectionIds!: string[];
  @ApiProperty({ type: NoteDto, isArray: true }) notes!: NoteDto[];
}
