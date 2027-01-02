import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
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
  parseConfirmBody,
  parseId,
  parseLanguage,
  parseReorderBody,
  parseStudioContentBody,
  parseStudioRenameBody,
  parseStudioSectionBody,
} from './dto/parse.js';
import { Roles, RolesGuard } from './roles.guard.js';
import { StudioService } from './studio.service.js';
import type { SectionFields } from './structure.service.js';

/**
 * The Content Studio: a book's notes as sections the Owner names, orders, writes and publishes on
 * one page. Owner only, checked by the guard here and again inside the service.
 */
@ApiTags('admin: content studio')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiForbiddenResponse({ description: 'Owner only' })
@ApiNotFoundResponse({ description: 'Not found' })
@ApiConflictResponse({ description: 'Changed meanwhile, or not allowed in the current state' })
@UseGuards(AuthGuard, RolesGuard)
@Roles('OWNER')
@Controller('admin/studio')
export class AdminStudioController {
  constructor(private readonly studio: StudioService) {}

  @Get('catalog')
  @ApiOperation({ summary: 'Syllabuses with subjects and books, for the Studio selectors' })
  catalog(@CurrentActor() actor: AdminActor) {
    return this.studio.catalog(actor);
  }

  @Get('books/:bookId')
  @ApiOperation({ summary: "A book's Studio sections with both languages, drafts and published" })
  book(@CurrentActor() actor: AdminActor, @Param('bookId') bookId: string) {
    return this.studio.book(actor, parseId(bookId, 'bookId'));
  }

  @Post('books/:bookId/sections')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add a section (with its notes) at the end; it starts hidden' })
  createSection(
    @CurrentActor() actor: AdminActor,
    @Param('bookId') bookId: string,
    @Body() body: unknown,
  ) {
    const { fields } = parseStudioSectionBody(body);
    return this.studio.createSection(
      actor,
      parseId(bookId, 'bookId'),
      fields as Partial<SectionFields>,
    );
  }

  @Post('books/:bookId/order')
  @HttpCode(200)
  @ApiOperation({ summary: 'Put the Studio sections in a new order (all of them, each once)' })
  reorder(
    @CurrentActor() actor: AdminActor,
    @Param('bookId') bookId: string,
    @Body() body: unknown,
  ) {
    return this.studio.reorder(actor, parseId(bookId, 'bookId'), parseReorderBody(body));
  }

  @Post('books/:bookId/publish')
  @HttpCode(200)
  @ApiOperation({ summary: "Publish all saved changes of the book's Studio sections" })
  publish(@CurrentActor() actor: AdminActor, @Param('bookId') bookId: string) {
    return this.studio.publish(actor, parseId(bookId, 'bookId'));
  }

  @Post('books/:bookId/unpublish')
  @HttpCode(200)
  @ApiOperation({ summary: "Hide the book's Studio sections from students (nothing is erased)" })
  unpublish(@CurrentActor() actor: AdminActor, @Param('bookId') bookId: string) {
    return this.studio.unpublish(actor, parseId(bookId, 'bookId'));
  }

  @Patch('sections/:sectionId')
  @ApiOperation({ summary: 'Rename a section' })
  rename(
    @CurrentActor() actor: AdminActor,
    @Param('sectionId') sectionId: string,
    @Body() body: unknown,
  ) {
    const { fields, expectedUpdatedAt } = parseStudioRenameBody(body);
    return this.studio.renameSection(
      actor,
      parseId(sectionId, 'sectionId'),
      fields as Partial<SectionFields>,
      expectedUpdatedAt,
    );
  }

  @Post('sections/:sectionId/delete')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete a section for good (needs confirm: true)' })
  remove(
    @CurrentActor() actor: AdminActor,
    @Param('sectionId') sectionId: string,
    @Body() body: unknown,
  ) {
    return this.studio.deleteSection(
      actor,
      parseId(sectionId, 'sectionId'),
      parseConfirmBody(body),
    );
  }

  @Put('sections/:sectionId/content/:language')
  @ApiOperation({ summary: 'Save one language of a section as a draft (auto-save)' })
  save(
    @CurrentActor() actor: AdminActor,
    @Param('sectionId') sectionId: string,
    @Param('language') language: string,
    @Body() body: unknown,
  ) {
    return this.studio.saveContent(
      actor,
      parseId(sectionId, 'sectionId'),
      parseLanguage(language),
      parseStudioContentBody(body),
    );
  }
}
