import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../authentication/authentication.module.js';
import { RolesGuard } from '../admin/roles.guard.js';
import { UsersModule } from '../users/users.module.js';
import { AdminWriterSuggestionsController } from './admin-writer-suggestions.controller.js';
import { AdminWriterSuggestionsService } from './admin-writer-suggestions.service.js';
import { AdminWritersController } from './admin-writers.controller.js';
import { AdminWritersService } from './admin-writers.service.js';
import { WritersController } from './writers.controller.js';
import { WritersService } from './writers.service.js';

/** Writer Profiles: public reading, and Owner-only writing. */
@Module({
  imports: [AuthenticationModule, UsersModule],
  controllers: [WritersController, AdminWritersController, AdminWriterSuggestionsController],
  providers: [WritersService, AdminWritersService, AdminWriterSuggestionsService, RolesGuard],
})
export class WritersModule {}
