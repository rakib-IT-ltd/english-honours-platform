import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SearchService } from './search.service.js';

/** Public search over published material. Nothing unpublished is ever returned. */
@ApiTags('search')
@Controller()
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get('search')
  @ApiOperation({ summary: 'Search published books, sections and study material' })
  @ApiQuery({ name: 'q', required: true, description: '2 to 80 characters' })
  @ApiOkResponse({ description: 'Matching books, sections and units (at most 5, 10 and 30)' })
  find(@Query('q') q?: string) {
    return this.search.search(typeof q === 'string' ? q : undefined);
  }
}
