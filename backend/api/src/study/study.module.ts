import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../authentication/authentication.module.js';
import { UsersModule } from '../users/users.module.js';
import { SyncController } from '../sync/sync.controller.js';
import { SyncService } from '../sync/sync.service.js';
import { MyStudyController } from './my-study.controller.js';
import { StudyController } from './study.controller.js';
import { StudyService } from './study.service.js';

@Module({
  imports: [AuthenticationModule, UsersModule],
  controllers: [StudyController, MyStudyController, SyncController],
  providers: [StudyService, SyncService],
})
export class StudyModule {}
