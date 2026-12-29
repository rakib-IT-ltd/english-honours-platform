import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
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
import { parseDecision } from '../suggestions/suggestion-rules.js';
import { AdminWriterSuggestionsService } from './admin-writer-suggestions.service.js';
import { parseWriterSuggestionFilter } from './writer-suggestions.js';

/** The private inbox for suggestions about writer profiles. Owner only. */
@ApiTags('admin: writer suggestions')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiForbiddenResponse({ description: 'Owner only' })
@ApiNotFoundResponse({ description: 'Not found' })
@UseGuards(AuthGuard, RolesGuard)
@Roles('OWNER')
@Controller('admin/writer-suggestions')
export class AdminWriterSuggestionsController {
  constructor(private readonly suggestions: AdminWriterSuggestionsService) {}

  @Get()
  @ApiOperation({ summary: 'Writer suggestions, newest first, with status counts' })
  list(@CurrentActor() actor: AdminActor, @Query() query: Record<string, unknown>) {
    return this.suggestions.list(actor, parseWriterSuggestionFilter(query));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Set the status and an optional private note' })
  decide(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.suggestions.decide(actor, parseId(id), parseDecision(body));
  }
}
