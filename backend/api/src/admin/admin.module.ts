import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../authentication/authentication.module.js';
import { StudyImagesModule } from '../study-images/study-images.module.js';
import { SuggestionsModule } from '../suggestions/suggestions.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminContentController } from './admin-content.controller.js';
import { AdminReadService } from './admin-read.service.js';
import { AdminReviewController } from './admin-review.controller.js';
import { AdminStudioController } from './admin-studio.controller.js';
import { AdminStaffController } from './admin-staff.controller.js';
import { AdminSuggestionsController } from './admin-suggestions.controller.js';
import { AdminStructureController } from './admin-structure.controller.js';
import { RevisionsService } from './revisions.service.js';
import { RolesGuard } from './roles.guard.js';
import { ScopeService } from './scope.service.js';
import { StaffService } from './staff.service.js';
import { StructureService } from './structure.service.js';
import { StudioService } from './studio.service.js';

/** The academic CMS API for staff (editors and the Owner). Students never reach these routes. */
@Module({
  imports: [AuthenticationModule, UsersModule, SuggestionsModule, StudyImagesModule],
  controllers: [
    AdminContentController,
    AdminReviewController,
    AdminStaffController,
    AdminStructureController,
    AdminStudioController,
    AdminSuggestionsController,
  ],
  providers: [
    RolesGuard,
    ScopeService,
    RevisionsService,
    AdminReadService,
    StaffService,
    StructureService,
    StudioService,
  ],
})
export class AdminModule {}
