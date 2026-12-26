import { Body, Controller, Delete, Get, Patch, Put, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../authentication/auth.guard.js';
import { CurrentAuth } from '../authentication/current-auth.decorator.js';
import type { VerifiedIdToken } from '../authentication/id-token-verifier.js';
import { MeDto, SaveProfileBody, UpdateMeBody } from './dto/me.dto.js';
import { parseSaveProfile, parseUpdateMe } from './dto/parse.js';
import { toMe, UsersService } from './users.service.js';

@ApiTags('me')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@ApiServiceUnavailableResponse({ description: 'Authentication is not configured on the server' })
@UseGuards(AuthGuard)
@Controller('me')
export class MeController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'The signed-in student (created on first sign-in)' })
  @ApiOkResponse({ type: MeDto })
  async getMe(@CurrentAuth() auth: VerifiedIdToken) {
    const user = await this.users.findOrCreate(auth);
    // A staff invitation waiting for this (verified) e-mail address is accepted here.
    return toMe(await this.users.claimInvitation(user, auth), auth.emailVerified);
  }

  @Patch()
  @ApiOperation({
    summary: 'Update display name, interface language and/or academic content language',
  })
  @ApiBody({ type: UpdateMeBody })
  @ApiOkResponse({ type: MeDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async updateMe(@CurrentAuth() auth: VerifiedIdToken, @Body() body: unknown) {
    const input = parseUpdateMe(body);
    const user = await this.users.findOrCreate(auth);
    return toMe(await this.users.updateAccount(user.id, input), auth.emailVerified);
  }

  @Get('photo')
  @ApiOperation({ summary: "The signed-in student's own profile photo (never public)" })
  async getPhoto(@CurrentAuth() auth: VerifiedIdToken, @Res() response: Response) {
    const user = await this.users.findOrCreate(auth);
    const photo = await this.users.readPhoto(user.id);
    response.setHeader('Content-Type', photo.mimeType);
    response.setHeader('Cache-Control', 'private, max-age=3600');
    response.send(photo.data);
  }

  @Put('photo')
  @ApiOperation({
    summary:
      'Save the profile photo (the image file itself is the body: JPEG, PNG or WebP, 400 KB)',
  })
  @ApiOkResponse({ type: MeDto })
  async savePhoto(@CurrentAuth() auth: VerifiedIdToken, @Body() body: unknown) {
    const user = await this.users.findOrCreate(auth);
    return toMe(await this.users.savePhoto(user.id, body), auth.emailVerified);
  }

  @Delete('photo')
  @ApiOperation({ summary: 'Remove the profile photo' })
  @ApiOkResponse({ type: MeDto })
  async removePhoto(@CurrentAuth() auth: VerifiedIdToken) {
    const user = await this.users.findOrCreate(auth);
    return toMe(await this.users.removePhoto(user.id), auth.emailVerified);
  }

  @Put('profile')
  @ApiOperation({
    summary: 'Save the academic identity: university, program, level and (optionally) session',
  })
  @ApiBody({ type: SaveProfileBody })
  @ApiOkResponse({ type: MeDto })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiUnprocessableEntityResponse({
    description: 'Program/level/session do not belong together at this university',
  })
  async saveProfile(@CurrentAuth() auth: VerifiedIdToken, @Body() body: unknown) {
    const input = parseSaveProfile(body);
    const user = await this.users.findOrCreate(auth);
    return toMe(await this.users.saveProfile(user.id, input), auth.emailVerified);
  }
}
