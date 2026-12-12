import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../authentication/authentication.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminContentController } from './admin-content.controller.js';
import { AdminReadService } from './admin-read.service.js';
import { AdminReviewController } from './admin-review.controller.js';
import { RevisionsService } from './revisions.service.js';
import { RolesGuard } from './roles.guard.js';
import { ScopeService } from './scope.service.js';

/** The academic CMS API for staff (editors and the Owner). Students never reach these routes. */
@Module({
  imports: [AuthenticationModule, UsersModule],
  controllers: [AdminContentController, AdminReviewController],
  providers: [RolesGuard, ScopeService, RevisionsService, AdminReadService],
})
export class AdminModule {}
