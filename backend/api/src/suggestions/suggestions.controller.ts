import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import type { Request } from 'express';
import { HttpException, HttpStatus } from '@nestjs/common';
import { clientAddress } from '../common/rate-limit.js';
import { SubmissionLimiter, parseSubmission } from './suggestion-rules.js';
import { SuggestionsService } from './suggestions.service.js';

/** The public "Suggest an improvement" route. No account needed; it never changes study content. */
@ApiTags('suggestions')
@Controller('suggestions')
export class SuggestionsController {
  private readonly limiter = new SubmissionLimiter();

  constructor(private readonly suggestions: SuggestionsService) {}

  @Post()
  @HttpCode(201)
  @ApiOperation({
    summary: 'Suggest an improvement to a book or one of its sections',
    description:
      'Open to everyone. The suggestion is stored as pending for the Owner and changes nothing that students read.',
  })
  @ApiTooManyRequestsResponse({ description: 'Too many suggestions from this address' })
  async submit(@Req() request: Request, @Body() body: unknown) {
    const input = parseSubmission(body);
    if (!this.limiter.allow(clientAddress(request, 1))) {
      throw new HttpException(
        'You have sent several suggestions already. Please try again in a few minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.suggestions.submit(input);
    return { received: true };
  }
}
