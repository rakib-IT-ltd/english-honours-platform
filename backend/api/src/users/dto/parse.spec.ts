import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { parseSaveProfile, parseUpdateMe } from './parse.js';

describe('parseUpdateMe', () => {
  it('accepts a trimmed name and a supported language', () => {
    expect(parseUpdateMe({ displayName: '  Rakib ', preferredLanguage: 'bn' })).toEqual({
      displayName: 'Rakib',
      preferredLanguage: 'bn',
    });
  });

  it('accepts the academic content language on its own, separate from the interface language', () => {
    expect(parseUpdateMe({ contentLanguage: 'bn' })).toEqual({ contentLanguage: 'bn' });
    expect(parseUpdateMe({ preferredLanguage: 'en', contentLanguage: 'bn' })).toEqual({
      preferredLanguage: 'en',
      contentLanguage: 'bn',
    });
  });

  it('allows clearing the name', () => {
    expect(parseUpdateMe({ displayName: null })).toEqual({ displayName: null });
  });

  it.each([
    null,
    [],
    'x',
    {},
    { preferredLanguage: 'fr' },
    { contentLanguage: 'fr' },
    { contentLanguage: null },
    { displayName: '' },
    { displayName: 5 },
  ])('rejects %j', (body) => {
    expect(() => parseUpdateMe(body)).toThrow(BadRequestException);
  });
});

describe('parseUpdateMe contact and study details', () => {
  it('cleans a phone number and trims the other details', () => {
    expect(
      parseUpdateMe({ phone: ' +880 1712-345 678 ', rollNumber: ' 12 ', collegeName: 'X College' }),
    ).toEqual({ phone: '+8801712345678', rollNumber: '12', collegeName: 'X College' });
  });

  it('clears a detail with null or an empty string', () => {
    expect(parseUpdateMe({ phone: null, sessionLabel: '  ' })).toEqual({
      phone: null,
      sessionLabel: null,
    });
  });

  it.each([
    { phone: '12345' },
    { phone: '1234567890123456' },
    { phone: '01712-ABC' },
    { phone: 5 },
    { rollNumber: 5 },
    { sessionLabel: 'x'.repeat(101) },
  ])('rejects %j', (body) => {
    expect(() => parseUpdateMe(body)).toThrow(BadRequestException);
  });
});

describe('parseSaveProfile', () => {
  const valid = { universityId: 'u', academicProgramId: 'p', academicLevelId: 'l' };

  it('defaults the session to null', () => {
    expect(parseSaveProfile(valid)).toEqual({ ...valid, academicSessionId: null });
  });

  it('keeps a given session', () => {
    expect(parseSaveProfile({ ...valid, academicSessionId: 's' }).academicSessionId).toBe('s');
  });

  it.each([
    {},
    { ...valid, universityId: '' },
    { ...valid, academicLevelId: 3 },
    { ...valid, academicSessionId: '' },
    { ...valid, academicSessionId: 7 },
    null,
  ])('rejects %j', (body) => {
    expect(() => parseSaveProfile(body)).toThrow(BadRequestException);
  });
});
