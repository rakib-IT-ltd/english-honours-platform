import { Module } from '@nestjs/common';
import { StudyImagesController } from './study-images.controller.js';
import { StudyImagesService } from './study-images.service.js';

@Module({
  controllers: [StudyImagesController],
  providers: [StudyImagesService],
  exports: [StudyImagesService],
})
export class StudyImagesModule {}
