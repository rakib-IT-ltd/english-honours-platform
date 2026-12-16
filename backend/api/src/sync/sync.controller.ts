import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { SyncService, parseKnownIds } from './sync.service.js';

/** Public: lets the website and the app refresh a stored book cheaply. */
@ApiTags('sync')
@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Get('books/:bookId/manifest')
  @ApiOperation({
    summary:
      'Published sections of a book with their last-changed time, and which known ones were removed',
  })
  @ApiQuery({
    name: 'known',
    required: false,
    description:
      'Comma-separated section ids the device holds; those no longer public come back in `removed`.',
  })
  @ApiOkResponse({ description: 'The manifest' })
  @ApiNotFoundResponse({ description: 'Book not found or not published' })
  manifest(@Param('bookId') bookId: string, @Query('known') known?: string) {
    return this.sync.manifest(bookId, parseKnownIds(known));
  }
}
