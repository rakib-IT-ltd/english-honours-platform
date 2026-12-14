import { Body, Controller, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../authentication/auth.guard.js';
import { CurrentActor, type AdminActor } from './actor.js';
import { parseId, parseInviteBody, parseScopesBody } from './dto/parse.js';
import { Roles, RolesGuard } from './roles.guard.js';
import { StaffService } from './staff.service.js';

/** The editorial team. Owner only. */
@ApiTags('admin: staff')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiForbiddenResponse({ description: 'Owner only' })
@ApiConflictResponse({ description: 'Not allowed in the current state' })
@UseGuards(AuthGuard, RolesGuard)
@Roles('OWNER')
@Controller('admin/staff')
export class AdminStaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  @ApiOperation({ summary: 'Everyone invited or removed, with status and assigned places' })
  list(@CurrentActor() actor: AdminActor) {
    return this.staff.list(actor);
  }

  @Get('options')
  @ApiOperation({ summary: 'Courses and books an editor can be assigned to' })
  options(@CurrentActor() actor: AdminActor) {
    return this.staff.options(actor);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({
    summary: 'Invite an editor by e-mail and choose what they may edit',
    description:
      'The person becomes an editor when they sign in with this address and have verified it.',
  })
  invite(@CurrentActor() actor: AdminActor, @Body() body: unknown) {
    const input = parseInviteBody(body);
    return this.staff.invite(actor, input.email, input.scopes);
  }

  @Put(':grantId/scopes')
  @ApiOperation({ summary: 'Replace the courses and books an editor may edit' })
  setScopes(
    @CurrentActor() actor: AdminActor,
    @Param('grantId') grantId: string,
    @Body() body: unknown,
  ) {
    return this.staff.setScopes(actor, parseId(grantId, 'grantId'), parseScopesBody(body));
  }

  @Post(':grantId/revoke')
  @HttpCode(200)
  @ApiOperation({ summary: 'Remove an editor, or cancel an invitation (takes effect at once)' })
  revoke(@CurrentActor() actor: AdminActor, @Param('grantId') grantId: string) {
    return this.staff.revoke(actor, parseId(grantId, 'grantId'));
  }

  @Post(':grantId/disable')
  @HttpCode(200)
  @ApiOperation({ summary: "Switch the person's whole account off" })
  disable(@CurrentActor() actor: AdminActor, @Param('grantId') grantId: string) {
    return this.staff.setAccountDisabled(actor, parseId(grantId, 'grantId'), true);
  }

  @Post(':grantId/enable')
  @HttpCode(200)
  @ApiOperation({ summary: "Switch the person's account back on" })
  enable(@CurrentActor() actor: AdminActor, @Param('grantId') grantId: string) {
    return this.staff.setAccountDisabled(actor, parseId(grantId, 'grantId'), false);
  }
}
