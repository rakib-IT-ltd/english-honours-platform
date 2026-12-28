import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../authentication/authentication.module.js';
import { RolesGuard } from '../admin/roles.guard.js';
import { UsersModule } from '../users/users.module.js';
import { AdminWritersController } from './admin-writers.controller.js';
import { AdminWritersService } from './admin-writers.service.js';
import { WritersController } from './writers.controller.js';
import { WritersService } from './writers.service.js';

/** Writer Profiles: public reading, and Owner-only writing. */
@Module({
  imports: [AuthenticationModule, UsersModule],
  controllers: [WritersController, AdminWritersController],
  providers: [WritersService, AdminWritersService, RolesGuard],
})
export class WritersModule {}
