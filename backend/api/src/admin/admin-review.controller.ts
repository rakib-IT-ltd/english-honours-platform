import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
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
  parseArchiveBody,
  parseComment,
  parseId,
  parseQuestionTypeBody,
  parseStatuses,
} from './dto/parse.js';
import { StudyImagesService } from '../study-images/study-images.service.js';
import { Roles, RolesGuard } from './roles.guard.js';
import { RevisionsService } from './revisions.service.js';

/**
 * Review and publication. Owner only: an editor calling any of these gets 403, and the service
 * checks the role again.
 */
@ApiTags('admin: review (Owner)')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiForbiddenResponse({ description: 'Owner only' })
@ApiNotFoundResponse({ description: 'Not found' })
@ApiConflictResponse({
  description: 'The version is in a status that does not allow this, or changed meanwhile',
})
@UseGuards(AuthGuard, RolesGuard)
@Roles('OWNER')
@Controller('admin')
export class AdminReviewController {
  constructor(
    private readonly revisions: RevisionsService,
    private readonly reads: AdminReadService,
    private readonly images: StudyImagesService,
  ) {}

  @Post('images')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Upload a picture for study text (the file itself is the body)',
    description: 'JPEG, PNG or WebP, up to 1.5 MB. Returns the picture path to put in the text.',
  })
  uploadImage(@CurrentActor() actor: AdminActor, @Body() body: unknown) {
    return this.images.upload(actor, body);
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Counts by status, staff count and the latest activity' })
  dashboard(@CurrentActor() actor: AdminActor) {
    return this.reads.dashboard(actor);
  }

  @Get('reviews')
  @ApiOperation({
    summary: 'Versions waiting for a decision (SUBMITTED and IN_REVIEW), oldest first',
    description: 'Optional status=A,B,C to list other statuses.',
  })
  queue(@CurrentActor() actor: AdminActor, @Query('status') status: string | undefined) {
    return this.reads.queue(actor, parseStatuses(status));
  }

  @Post('revisions/:id/open')
  @HttpCode(200)
  @ApiOperation({ summary: 'Start reviewing a submitted version' })
  open(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.revisions.transition(actor, parseId(id), 'open', parseComment(body));
  }

  @Post('revisions/:id/approve')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve without publishing yet' })
  approve(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.revisions.transition(actor, parseId(id), 'approve', parseComment(body));
  }

  @Post('revisions/:id/reject')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reject with feedback (a reason is required)' })
  reject(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.revisions.transition(actor, parseId(id), 'reject', parseComment(body));
  }

  @Post('revisions/:id/publish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Publish an approved version (the live one becomes superseded)' })
  publish(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.revisions.transition(actor, parseId(id), 'publish', parseComment(body));
  }

  @Post('revisions/:id/approve-and-publish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve and publish in one step (the default button)' })
  approveAndPublish(
    @CurrentActor() actor: AdminActor,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.revisions.approveAndPublish(actor, parseId(id), parseComment(body));
  }

  @Post('revisions/:id/withdraw')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take the live version offline' })
  withdraw(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.revisions.transition(actor, parseId(id), 'withdraw', parseComment(body));
  }

  @Post('revisions/:id/restore')
  @HttpCode(200)
  @ApiOperation({ summary: 'Bring an earlier live version back as a new, published version' })
  restore(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.revisions.restore(actor, parseId(id), parseComment(body));
  }

  @Post('units/:itemId/archive')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hide a unit from students (it is never hard-deleted)' })
  archive(
    @CurrentActor() actor: AdminActor,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    return this.revisions.setArchived(
      actor,
      parseId(itemId, 'itemId'),
      true,
      parseArchiveBody(body),
    );
  }

  @Post('units/:itemId/question-type')
  @HttpCode(200)
  @ApiOperation({ summary: 'Sort a question as brief, short or broad (Owner only)' })
  questionType(
    @CurrentActor() actor: AdminActor,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    return this.revisions.setQuestionType(
      actor,
      parseId(itemId, 'itemId'),
      parseQuestionTypeBody(body),
    );
  }

  @Post('units/:itemId/unarchive')
  @HttpCode(200)
  @ApiOperation({ summary: 'Bring an archived unit back' })
  unarchive(
    @CurrentActor() actor: AdminActor,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
  ) {
    return this.revisions.setArchived(
      actor,
      parseId(itemId, 'itemId'),
      false,
      parseArchiveBody(body),
    );
  }
}
