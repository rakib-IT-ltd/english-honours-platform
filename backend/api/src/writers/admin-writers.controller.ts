import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentActor, type AdminActor } from '../admin/actor.js';
import { parseId } from '../admin/dto/parse.js';
import { Roles, RolesGuard } from '../admin/roles.guard.js';
import { AuthGuard } from '../authentication/auth.guard.js';
import { AdminWritersService } from './admin-writers.service.js';
import {
  parseExamQuestion,
  parseImage,
  parseReference,
  parseSectionBody,
  parseTimelineEvent,
  parseWork,
  parseWriter,
  parseWriterSectionKey,
} from './writer-fields.js';
import { WORK_SECTION_KEYS, isWorkSectionKey } from './writer-rules.js';

/**
 * Writing Writer Profiles. OWNER ONLY: editors and students are refused by the guard, and the
 * service checks the role again. Pictures are uploaded with POST /admin/images first; their id is
 * then attached to a writer here, together with its source and licence record.
 */
@ApiTags('admin: writers')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiForbiddenResponse({ description: 'Owner only' })
@ApiNotFoundResponse({ description: 'Not found' })
@UseGuards(AuthGuard, RolesGuard)
@Roles('OWNER')
@Controller('admin/writers')
export class AdminWritersController {
  constructor(private readonly writers: AdminWritersService) {}

  @Get()
  @ApiOperation({ summary: 'All writers, drafts included' })
  list(@CurrentActor() actor: AdminActor) {
    return this.writers.list(actor);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({ summary: 'Create a writer (starts as a draft)' })
  create(@CurrentActor() actor: AdminActor, @Body() body: unknown) {
    return this.writers.create(actor, parseWriter(body, true));
  }

  @Get(':id')
  @ApiOperation({ summary: 'One writer with everything, and what is still missing' })
  get(@CurrentActor() actor: AdminActor, @Param('id') id: string) {
    return this.writers.get(actor, parseId(id));
  }

  @Patch(':id')
  @ApiOperation({ summary: "Change a writer's details" })
  update(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.writers.update(actor, parseId(id), parseWriter(body, false));
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a writer and everything attached to it' })
  async remove(@CurrentActor() actor: AdminActor, @Param('id') id: string) {
    await this.writers.remove(actor, parseId(id));
  }

  @Post(':id/publish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Publish a writer profile' })
  publish(@CurrentActor() actor: AdminActor, @Param('id') id: string) {
    return this.writers.publish(actor, parseId(id));
  }

  @Post(':id/unpublish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Take a writer profile off the public site' })
  unpublish(@CurrentActor() actor: AdminActor, @Param('id') id: string) {
    return this.writers.unpublish(actor, parseId(id));
  }

  @Put(':id/sections/:key')
  @ApiOperation({ summary: 'Save one of the 15 profile sections (cleaned HTML)' })
  saveSection(
    @CurrentActor() actor: AdminActor,
    @Param('id') id: string,
    @Param('key') key: string,
    @Body() body: unknown,
  ) {
    return this.writers.saveSection(
      actor,
      parseId(id),
      parseWriterSectionKey(key),
      parseSectionBody(body),
    );
  }

  // pictures ------------------------------------------------------------------------------------

  @Post(':id/images')
  @HttpCode(201)
  @ApiOperation({ summary: 'Attach an uploaded picture, with its source and licence record' })
  addImage(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.writers.addImage(actor, parseId(id), parseImage(body, true));
  }

  @Patch('images/:rowId')
  @ApiOperation({ summary: "Change a picture's record" })
  updateImage(
    @CurrentActor() actor: AdminActor,
    @Param('rowId') rowId: string,
    @Body() body: unknown,
  ) {
    return this.writers.updateImage(actor, parseId(rowId), parseImage(body, false));
  }

  @Delete('images/:rowId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a picture from a writer' })
  async removeImage(@CurrentActor() actor: AdminActor, @Param('rowId') rowId: string) {
    await this.writers.removeImage(actor, parseId(rowId));
  }

  // works ---------------------------------------------------------------------------------------

  @Post(':id/works')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add a work (starts as a draft)' })
  addWork(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.writers.addWork(actor, parseId(id), parseWork(body, true));
  }

  @Get('works/:workId')
  @ApiOperation({ summary: 'One work with its page sections, drafts included' })
  @ApiNotFoundResponse({ description: 'No such work' })
  getWork(@CurrentActor() actor: AdminActor, @Param('workId') workId: string) {
    return this.writers.getWork(actor, parseId(workId));
  }

  @Patch('works/:workId')
  @ApiOperation({ summary: 'Change a work' })
  updateWork(
    @CurrentActor() actor: AdminActor,
    @Param('workId') workId: string,
    @Body() body: unknown,
  ) {
    return this.writers.updateWork(actor, parseId(workId), parseWork(body, false));
  }

  @Delete('works/:workId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a work' })
  async removeWork(@CurrentActor() actor: AdminActor, @Param('workId') workId: string) {
    await this.writers.removeWork(actor, parseId(workId));
  }

  @Post('works/:workId/publish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Publish a work' })
  publishWork(@CurrentActor() actor: AdminActor, @Param('workId') workId: string) {
    return this.writers.setWorkStatus(actor, parseId(workId), true);
  }

  @Post('works/:workId/unpublish')
  @HttpCode(200)
  @ApiOperation({ summary: 'Unpublish a work' })
  unpublishWork(@CurrentActor() actor: AdminActor, @Param('workId') workId: string) {
    return this.writers.setWorkStatus(actor, parseId(workId), false);
  }

  @Put('works/:workId/sections/:key')
  @ApiOperation({ summary: 'Save one section of a work page (cleaned HTML)' })
  saveWorkSection(
    @CurrentActor() actor: AdminActor,
    @Param('workId') workId: string,
    @Param('key') key: string,
    @Body() body: unknown,
  ) {
    if (!isWorkSectionKey(key)) {
      throw new UnprocessableEntityException(
        `Unknown section. Sections: ${WORK_SECTION_KEYS.join(', ')}`,
      );
    }
    return this.writers.saveWorkSection(actor, parseId(workId), key, parseSectionBody(body));
  }

  // timeline, references, practice questions ------------------------------------------------------

  @Post(':id/timeline')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add a timeline event' })
  addEvent(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.writers.addTimelineEvent(actor, parseId(id), parseTimelineEvent(body, true));
  }

  @Patch('timeline/:eventId')
  @ApiOperation({ summary: 'Change a timeline event' })
  updateEvent(
    @CurrentActor() actor: AdminActor,
    @Param('eventId') eventId: string,
    @Body() body: unknown,
  ) {
    return this.writers.updateTimelineEvent(
      actor,
      parseId(eventId),
      parseTimelineEvent(body, false),
    );
  }

  @Delete('timeline/:eventId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a timeline event' })
  async removeEvent(@CurrentActor() actor: AdminActor, @Param('eventId') eventId: string) {
    await this.writers.removeTimelineEvent(actor, parseId(eventId));
  }

  @Post(':id/references')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add a reference' })
  addReference(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.writers.addReference(actor, parseId(id), parseReference(body, true));
  }

  @Patch('references/:referenceId')
  @ApiOperation({ summary: 'Change a reference' })
  updateReference(
    @CurrentActor() actor: AdminActor,
    @Param('referenceId') referenceId: string,
    @Body() body: unknown,
  ) {
    return this.writers.updateReference(actor, parseId(referenceId), parseReference(body, false));
  }

  @Delete('references/:referenceId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a reference' })
  async removeReference(
    @CurrentActor() actor: AdminActor,
    @Param('referenceId') referenceId: string,
  ) {
    await this.writers.removeReference(actor, parseId(referenceId));
  }

  @Post(':id/questions')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add a practice question' })
  addQuestion(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.writers.addExamQuestion(actor, parseId(id), parseExamQuestion(body, true));
  }

  @Patch('questions/:questionId')
  @ApiOperation({ summary: 'Change a practice question' })
  updateQuestion(
    @CurrentActor() actor: AdminActor,
    @Param('questionId') questionId: string,
    @Body() body: unknown,
  ) {
    return this.writers.updateExamQuestion(
      actor,
      parseId(questionId),
      parseExamQuestion(body, false),
    );
  }

  @Delete('questions/:questionId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a practice question' })
  async removeQuestion(@CurrentActor() actor: AdminActor, @Param('questionId') questionId: string) {
    await this.writers.removeExamQuestion(actor, parseId(questionId));
  }
}
