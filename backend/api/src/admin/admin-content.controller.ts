import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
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
import { AdminReadService } from './admin-read.service.js';
import {
  parseComment,
  parseDraftBody,
  parseId,
  parseLanguage,
  parseNewUnitBody,
} from './dto/parse.js';
import { Roles, RolesGuard } from './roles.guard.js';
import { RevisionsService } from './revisions.service.js';

/**
 * Editing and submitting. Open to editors (inside their assigned courses and books) and the Owner.
 * Nothing here can publish: that is on the Owner-only review routes.
 */
@ApiTags('admin: content')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiForbiddenResponse({ description: 'Staff access required, or not allowed for this role' })
@ApiNotFoundResponse({ description: 'Not found, or outside the courses assigned to this editor' })
@ApiConflictResponse({
  description: 'The version is in a status that does not allow this, or changed meanwhile',
})
@UseGuards(AuthGuard, RolesGuard)
@Roles('OWNER', 'EDITOR')
@Controller('admin')
export class AdminContentController {
  constructor(
    private readonly revisions: RevisionsService,
    private readonly reads: AdminReadService,
  ) {}

  @Get('workspace')
  @ApiOperation({
    summary: 'The courses, books and sections this person may work on (the admin start screen)',
  })
  workspace(@CurrentActor() actor: AdminActor) {
    return this.reads.workspace(actor);
  }

  @Get('sections/:sectionId')
  @ApiOperation({
    summary: 'A section with its units and, per language, the live and working versions',
  })
  section(@CurrentActor() actor: AdminActor, @Param('sectionId') sectionId: string) {
    return this.reads.section(actor, parseId(sectionId, 'sectionId'));
  }

  @Post('sections/:sectionId/units')
  @ApiOperation({
    summary: 'Add a unit to a section, with its first draft (hidden until published)',
  })
  createUnit(
    @CurrentActor() actor: AdminActor,
    @Param('sectionId') sectionId: string,
    @Body() body: unknown,
  ) {
    return this.revisions.createUnit(
      actor,
      parseId(sectionId, 'sectionId'),
      parseNewUnitBody(body),
    );
  }

  @Put('units/:itemId/revisions/:language')
  @ApiOperation({
    summary: 'Save the working draft of one language of a unit',
    description:
      'Creates the draft if there is none. When one exists, send its updatedAt as expectedUpdatedAt; a stale value answers 409.',
  })
  saveDraft(
    @CurrentActor() actor: AdminActor,
    @Param('itemId') itemId: string,
    @Param('language') language: string,
    @Body() body: unknown,
  ) {
    return this.revisions.saveDraft(
      actor,
      parseId(itemId, 'itemId'),
      parseLanguage(language),
      parseDraftBody(body),
    );
  }

  @Get('units/:itemId/revisions/:language/history')
  @ApiOperation({
    summary: 'Every version of one language of a unit, newest first, with its audit trail',
  })
  history(
    @CurrentActor() actor: AdminActor,
    @Param('itemId') itemId: string,
    @Param('language') language: string,
  ) {
    return this.reads.history(actor, parseId(itemId, 'itemId'), parseLanguage(language));
  }

  @Get('revisions/:id')
  @ApiOperation({ summary: 'One version with its audit trail' })
  revision(@CurrentActor() actor: AdminActor, @Param('id') id: string) {
    return this.reads.revision(actor, parseId(id));
  }

  @Get('revisions/:id/compare')
  @ApiOperation({
    summary:
      'This version next to the live one (to=published), the previous one, or another version',
  })
  compare(
    @CurrentActor() actor: AdminActor,
    @Param('id') id: string,
    @Query('to') to: string | undefined,
  ) {
    return this.reads.compare(actor, parseId(id), parseId(to ?? 'published', 'to'));
  }

  @Post('revisions/:id/submit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Submit a draft for the Owner to review' })
  submit(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.revisions.transition(actor, parseId(id), 'submit', parseComment(body));
  }

  @Post('revisions/:id/reopen')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take a rejected (or just submitted) version back to a draft' })
  reopen(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.revisions.transition(actor, parseId(id), 'reopen', parseComment(body));
  }

  @Post('revisions/:id/discard')
  @HttpCode(200)
  @ApiOperation({ summary: 'Abandon a draft or rejected version that was never published' })
  discard(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.revisions.transition(actor, parseId(id), 'discard', parseComment(body));
  }
}
