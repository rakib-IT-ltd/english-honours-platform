import { createParamDecorator, ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export type StaffRole = 'OWNER' | 'EDITOR';

/** The signed-in staff member of the current request, read from the database (never from the token). */
export interface AdminActor {
  id: string;
  email: string;
  displayName: string | null;
  role: StaffRole;
}

export type ActorRequest = Request & { actor?: AdminActor };

export const CurrentActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AdminActor => {
    const actor = context.switchToHttp().getRequest<ActorRequest>().actor;
    // RolesGuard always sets it; this only fires if a route was wired up without the guard.
    if (!actor) throw new Error('RolesGuard did not run for this route');
    return actor;
  },
);

/** The name written on a review: the person's display name, else their e-mail address. */
export function actorLabel(actor: AdminActor): string {
  return actor.displayName?.trim() || actor.email;
}

/** Defence in depth: the service layer checks the role again, whatever the route allowed. */
export function assertOwner(actor: AdminActor, what = 'This action'): void {
  if (actor.role !== 'OWNER') throw new ForbiddenException(`${what} is for the Owner only`);
}
