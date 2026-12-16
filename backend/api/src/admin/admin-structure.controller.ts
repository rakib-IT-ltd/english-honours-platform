import { Body, Controller, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../authentication/auth.guard.js';
import { CurrentActor, type AdminActor } from './actor.js';
import {
  parseBookFields,
  parseId,
  parseMoveBody,
  parseSectionFields,
  parseStatusBody,
} from './dto/parse.js';
import { Roles, RolesGuard } from './roles.guard.js';
import type { BookFields, SectionFields } from './structure.service.js';
import { StructureService } from './structure.service.js';

/**
 * Books ("Academic Texts") and their sections. Owner only. Courses and syllabuses are read-only here:
 * they come from verified official documents.
 */
@ApiTags('admin: structure')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiForbiddenResponse({ description: 'Owner only' })
@ApiNotFoundResponse({ description: 'Not found' })
@ApiConflictResponse({ description: 'Changed meanwhile, or not allowed in the current state' })
@UseGuards(AuthGuard, RolesGuard)
@Roles('OWNER')
@Controller('admin/structure')
export class AdminStructureController {
  constructor(private readonly structure: StructureService) {}

  @Get()
  @ApiOperation({ summary: 'Courses with their books (courses are read-only)' })
  tree(@CurrentActor() actor: AdminActor) {
    return this.structure.tree(actor);
  }

  @Get('books/:bookId')
  @ApiOperation({ summary: 'One book with its sections' })
  book(@CurrentActor() actor: AdminActor, @Param('bookId') bookId: string) {
    return this.structure.book(actor, parseId(bookId, 'bookId'));
  }

  @Post('courses/:courseId/books')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add a book to a course (starts as a draft)' })
  createBook(
    @CurrentActor() actor: AdminActor,
    @Param('courseId') courseId: string,
    @Body() body: unknown,
  ) {
    const { fields } = parseBookFields(body, true);
    return this.structure.createBook(
      actor,
      parseId(courseId, 'courseId'),
      fields as Partial<BookFields>,
    );
  }

  @Patch('books/:bookId')
  @ApiOperation({
    summary: 'Change book details',
    description: 'Send only the changed fields and the expectedUpdatedAt you loaded.',
  })
  updateBook(
    @CurrentActor() actor: AdminActor,
    @Param('bookId') bookId: string,
    @Body() body: unknown,
  ) {
    const { fields, expectedUpdatedAt } = parseBookFields(body, false);
    return this.structure.updateBook(
      actor,
      parseId(bookId, 'bookId'),
      fields as Partial<BookFields>,
      expectedUpdatedAt,
    );
  }

  @Post('books/:bookId/status')
  @HttpCode(200)
  @ApiOperation({ summary: 'Set the publication status of a book' })
  bookStatus(
    @CurrentActor() actor: AdminActor,
    @Param('bookId') bookId: string,
    @Body() body: unknown,
  ) {
    return this.structure.setBookStatus(actor, parseId(bookId, 'bookId'), parseStatusBody(body));
  }

  @Post('books/:bookId/sections')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add a section at the end of a book (starts as a draft)' })
  createSection(
    @CurrentActor() actor: AdminActor,
    @Param('bookId') bookId: string,
    @Body() body: unknown,
  ) {
    const { fields } = parseSectionFields(body, true);
    return this.structure.createSection(
      actor,
      parseId(bookId, 'bookId'),
      fields as Partial<SectionFields>,
    );
  }

  @Patch('sections/:sectionId')
  @ApiOperation({ summary: 'Change section titles' })
  updateSection(
    @CurrentActor() actor: AdminActor,
    @Param('sectionId') sectionId: string,
    @Body() body: unknown,
  ) {
    const { fields, expectedUpdatedAt } = parseSectionFields(body, false);
    return this.structure.updateSection(
      actor,
      parseId(sectionId, 'sectionId'),
      fields as Partial<SectionFields>,
      expectedUpdatedAt,
    );
  }

  @Post('sections/:sectionId/status')
  @HttpCode(200)
  @ApiOperation({ summary: 'Set the publication status of a section' })
  sectionStatus(
    @CurrentActor() actor: AdminActor,
    @Param('sectionId') sectionId: string,
    @Body() body: unknown,
  ) {
    return this.structure.setSectionStatus(
      actor,
      parseId(sectionId, 'sectionId'),
      parseStatusBody(body),
    );
  }

  @Post('sections/:sectionId/move')
  @HttpCode(200)
  @ApiOperation({ summary: 'Move a section one place up or down' })
  move(
    @CurrentActor() actor: AdminActor,
    @Param('sectionId') sectionId: string,
    @Body() body: unknown,
  ) {
    return this.structure.moveSection(actor, parseId(sectionId, 'sectionId'), parseMoveBody(body));
  }
}
