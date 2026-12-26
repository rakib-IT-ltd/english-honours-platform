import { BadRequestException } from '@nestjs/common';
import { isSupportedLanguage, type SupportedLanguage } from '@ehp/shared-types';

function asObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('Request body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

function requiredId(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || value.trim() === '' || value.length > 100) {
    throw new BadRequestException(`${field} is required`);
  }
  return value;
}

export interface UpdateMeInput {
  displayName?: string | null;
  preferredLanguage?: SupportedLanguage;
  /** Academic content language: which language study material opens in (separate from the interface). */
  contentLanguage?: SupportedLanguage;
  /** Contact and study details; null clears one. */
  phone?: string | null;
  rollNumber?: string | null;
  registrationNumber?: string | null;
  sessionLabel?: string | null;
  collegeName?: string | null;
}

const DETAIL_FIELDS = ['rollNumber', 'registrationNumber', 'sessionLabel', 'collegeName'] as const;

/** A phone number kept as the student typed it, minus spaces and dashes: 7-15 digits, maybe a leading +. */
export function parsePhone(value: string): string {
  const cleaned = value.replace(/[\s-]/g, '');
  if (!/^\+?\d{7,15}$/.test(cleaned)) {
    throw new BadRequestException('phone must be a phone number of 7 to 15 digits');
  }
  return cleaned;
}

export function parseUpdateMe(body: unknown): UpdateMeInput {
  const input = asObject(body);
  const result: UpdateMeInput = {};

  if ('displayName' in input) {
    const value = input['displayName'];
    if (value === null) {
      result.displayName = null;
    } else if (
      typeof value === 'string' &&
      value.trim().length >= 1 &&
      value.trim().length <= 100
    ) {
      result.displayName = value.trim();
    } else {
      throw new BadRequestException('displayName must be 1-100 characters or null');
    }
  }
  if ('preferredLanguage' in input) {
    const value = input['preferredLanguage'];
    if (!isSupportedLanguage(value)) {
      throw new BadRequestException("preferredLanguage must be 'en' or 'bn'");
    }
    result.preferredLanguage = value;
  }
  if ('contentLanguage' in input) {
    const value = input['contentLanguage'];
    if (!isSupportedLanguage(value)) {
      throw new BadRequestException("contentLanguage must be 'en' or 'bn'");
    }
    result.contentLanguage = value;
  }
  if ('phone' in input) {
    const value = input['phone'];
    if (value === null || (typeof value === 'string' && value.trim() === '')) {
      result.phone = null;
    } else if (typeof value === 'string') {
      result.phone = parsePhone(value.trim());
    } else {
      throw new BadRequestException('phone must be text or null');
    }
  }
  for (const field of DETAIL_FIELDS) {
    if (!(field in input)) continue;
    const value = input[field];
    if (value === null || (typeof value === 'string' && value.trim() === '')) {
      result[field] = null;
    } else if (typeof value === 'string' && value.trim().length <= 100) {
      result[field] = value.trim();
    } else {
      throw new BadRequestException(`${field} must be at most 100 characters or null`);
    }
  }
  if (Object.keys(result).length === 0) {
    throw new BadRequestException('Nothing to update');
  }
  return result;
}

export interface SaveProfileInput {
  universityId: string;
  academicProgramId: string;
  academicLevelId: string;
  academicSessionId: string | null;
}

export function parseSaveProfile(body: unknown): SaveProfileInput {
  const input = asObject(body);
  const session = input['academicSessionId'];
  if (
    session !== undefined &&
    session !== null &&
    (typeof session !== 'string' || session.trim() === '')
  ) {
    throw new BadRequestException('academicSessionId must be a non-empty string or null');
  }
  return {
    universityId: requiredId(input, 'universityId'),
    academicProgramId: requiredId(input, 'academicProgramId'),
    academicLevelId: requiredId(input, 'academicLevelId'),
    academicSessionId: typeof session === 'string' ? session : null,
  };
}
