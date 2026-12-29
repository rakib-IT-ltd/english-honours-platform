import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { clientAddress } from '../common/rate-limit.js';
import { SubmissionLimiter } from '../suggestions/suggestion-rules.js';
import { parseWriterSuggestion } from './writer-suggestions.js';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { WritersService, type WriterListQuery } from './writers.service.js';

/** Public (no sign-in): published writer profiles only. */
@ApiTags('writers')
@Controller('writers')
export class WritersController {
  private readonly limiter = new SubmissionLimiter();

  constructor(private readonly writers: WritersService) {}

  @Get()
  @ApiOperation({ summary: 'Published writers, with filters and what the filters can offer' })
  @ApiQuery({ name: 'q', required: false, description: 'Name (2 to 80 characters)' })
  @ApiQuery({ name: 'period', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'nationality', required: false })
  @ApiQuery({ name: 'letter', required: false, description: 'A to Z, or # for other' })
  @ApiQuery({ name: 'featured', required: false, description: "'true' for featured writers only" })
  @ApiQuery({ name: 'recent', required: false, description: "'true' for newest first" })
  @ApiOkResponse({ description: '{ total, writers, facets }' })
  list(@Query() query: WriterListQuery) {
    return this.writers.list({
      q: asText(query.q),
      period: asText(query.period),
      category: asText(query.category),
      nationality: asText(query.nationality),
      letter: asText(query.letter),
      featured: asText(query.featured),
      recent: asText(query.recent),
    });
  }

  @Get(':slug')
  @ApiOperation({ summary: 'One complete writer profile' })
  @ApiNotFoundResponse({ description: 'No such published writer' })
  detail(@Param('slug') slug: string) {
    return this.writers.detail(slug);
  }

  @Post(':slug/suggestions')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Suggest a correction or improvement to a writer profile (or one of its works)',
    description:
      'Open to everyone. Stored as pending for the Owner; it changes nothing that readers see.',
  })
  @ApiNotFoundResponse({ description: 'No such published writer' })
  @ApiTooManyRequestsResponse({ description: 'Too many suggestions from this address' })
  async suggest(@Req() request: Request, @Param('slug') slug: string, @Body() body: unknown) {
    const input = parseWriterSuggestion(body);
    if (!this.limiter.allow(clientAddress(request, 1))) {
      throw new HttpException(
        'You have sent several suggestions already. Please try again in a few minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.writers.suggest(slug, input);
    return { received: true };
  }

  @Get(':slug/works/:workSlug')
  @ApiOperation({ summary: 'One work of a writer' })
  @ApiNotFoundResponse({ description: 'No such published work' })
  work(@Param('slug') slug: string, @Param('workSlug') workSlug: string) {
    return this.writers.work(slug, workSlug);
  }
}

function asText(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}
