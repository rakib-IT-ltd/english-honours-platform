import { Controller, Get, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { StudyImagesService } from './study-images.service.js';

/** Public: the pictures inside published study text. The address is a random id. */
@ApiTags('study images')
@Controller('study-images')
export class StudyImagesController {
  constructor(private readonly images: StudyImagesService) {}

  @Get(':id')
  @ApiOperation({ summary: 'A picture used in study text' })
  async get(@Param('id') id: string, @Res() response: Response): Promise<void> {
    const image = await this.images.read(id);
    response.setHeader('Content-Type', image.mimeType);
    // A picture never changes once stored (a new upload gets a new id).
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    response.send(image.data);
  }
}
