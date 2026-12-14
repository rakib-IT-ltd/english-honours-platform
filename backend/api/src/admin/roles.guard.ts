import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../authentication/auth.guard.js';
import { UsersService } from '../users/users.service.js';
import type { ActorRequest, StaffRole } from './actor.js';

const ROLES_KEY = 'ehp:allowed-roles';

/** Who may call a route. A route with no @Roles(...) is refused for everyone (deny by default). */
export const Roles = (...roles: StaffRole[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Authorisation for the admin API. Runs after AuthGuard (which proves who the caller is):
 *  - the role is read from the database on every request, so a change or a switched-off account
 *    takes effect at once (the token only says who the person is, never what they may do);
 *  - a route without @Roles(...) is refused, so a forgotten decorator can never open a route.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowed = this.reflector.getAllAndOverride<StaffRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!allowed || allowed.length === 0) {
      throw new ForbiddenException('This route has no access rule and is closed');
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest & ActorRequest>();
    if (!request.auth) throw new UnauthorizedException('Sign-in required');

    // Throws 403 for a disabled account.
    let user = await this.users.findOrCreate(request.auth);
    // Someone invited as an editor whose first request is an admin one is accepted here.
    if (user.role === 'STUDENT') user = await this.users.claimInvitation(user, request.auth);
    if (user.role !== 'OWNER' && user.role !== 'EDITOR') {
      throw new ForbiddenException('Staff access required');
    }
    if (!allowed.includes(user.role)) {
      throw new ForbiddenException('Your role may not do this');
    }
    request.actor = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
    };
    return true;
  }
}
