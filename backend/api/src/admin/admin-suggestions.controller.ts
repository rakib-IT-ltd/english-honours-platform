import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../authentication/auth.guard.js';
import { parseDecision, parseListFilter } from '../suggestions/suggestion-rules.js';
import { SuggestionsService } from '../suggestions/suggestions.service.js';
import { CurrentActor, type AdminActor } from './actor.js';
import { parseId } from './dto/parse.js';
import { Roles, RolesGuard } from './roles.guard.js';

/** The private suggestion inbox. Owner only. Deciding on a suggestion never edits study material. */
@ApiTags('admin: suggestions')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiForbiddenResponse({ description: 'Owner only' })
@ApiNotFoundResponse({ description: 'Not found' })
@UseGuards(AuthGuard, RolesGuard)
@Roles('OWNER')
@Controller('admin/suggestions')
export class AdminSuggestionsController {
  constructor(private readonly suggestions: SuggestionsService) {}

  @Get()
  @ApiOperation({ summary: 'Suggestions, newest first, with filters and status counts' })
  list(@CurrentActor() actor: AdminActor, @Query() query: Record<string, unknown>) {
    return this.suggestions.list(actor, parseListFilter(query));
  }

  @Get('filters')
  @ApiOperation({ summary: 'Year, subject, book and section choices for the filters' })
  filters(@CurrentActor() actor: AdminActor) {
    return this.suggestions.filterOptions(actor);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One suggestion' })
  one(@CurrentActor() actor: AdminActor, @Param('id') id: string) {
    return this.suggestions.get(actor, parseId(id));
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Set the status (pending, accepted, rejected, implemented) and an optional private note',
  })
  decide(@CurrentActor() actor: AdminActor, @Param('id') id: string, @Body() body: unknown) {
    return this.suggestions.decide(actor, parseId(id), parseDecision(body));
  }
}
