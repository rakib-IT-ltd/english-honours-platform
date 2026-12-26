import { buildApiUrl, getApiBaseUrl } from './api';

export interface MeProfile {
  universityId: string;
  academicProgramId: string;
  academicLevelId: string;
  academicSessionId: string | null;
}

export interface Me {
  id: string;
  email: string;
  displayName: string | null;
  role: 'STUDENT' | 'EDITOR' | 'OWNER';
  /** Interface language. */
  preferredLanguage: 'en' | 'bn';
  /** Academic content language: the language study material opens in. */
  contentLanguage: 'en' | 'bn';
  /** Whether the sign-in provider has confirmed this e-mail address. */
  emailVerified?: boolean;
  profile: MeProfile | null;
  /** Contact and study details the student gave (all optional). */
  phone?: string | null;
  rollNumber?: string | null;
  registrationNumber?: string | null;
  sessionLabel?: string | null;
  collegeName?: string | null;
  /** A profile photo is stored (read it with `fetchPhoto`). */
  hasPhoto?: boolean;
  photoUpdatedAt?: string | null;
}

export interface MeDetails {
  displayName?: string | null;
  phone?: string | null;
  rollNumber?: string | null;
  registrationNumber?: string | null;
  sessionLabel?: string | null;
  collegeName?: string | null;
}

async function call(token: string, method: string, path: string, body?: unknown): Promise<Me> {
  const base = getApiBaseUrl();
  if (!base) throw new Error('API is not configured');
  const response = await fetch(buildApiUrl(base, path), {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  return (await response.json()) as Me;
}

export const getMe = (token: string) => call(token, 'GET', 'me');

export const updateMe = (
  token: string,
  body: {
    preferredLanguage?: 'en' | 'bn';
    contentLanguage?: 'en' | 'bn';
  } & MeDetails,
) => call(token, 'PATCH', 'me', body);

export const saveProfile = (
  token: string,
  body: { universityId: string; academicProgramId: string; academicLevelId: string },
) => call(token, 'PUT', 'me/profile', body);

/** Saves the photo (the image bytes are the body). Returns the updated account. */
export async function savePhoto(token: string, image: Blob): Promise<Me> {
  const base = getApiBaseUrl();
  if (!base) throw new Error('API is not configured');
  const response = await fetch(buildApiUrl(base, 'me/photo'), {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': image.type },
    body: image,
  });
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  return (await response.json()) as Me;
}

export const removePhoto = (token: string) => call(token, 'DELETE', 'me/photo');

/** The signed-in student's own photo as an image blob, or null when there is none. */
export async function fetchPhoto(token: string): Promise<Blob | null> {
  const base = getApiBaseUrl();
  if (!base) return null;
  const response = await fetch(buildApiUrl(base, 'me/photo'), {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.ok ? await response.blob() : null;
}
