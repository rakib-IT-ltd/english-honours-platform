'use client';

import Link from 'next/link';
import { useState } from 'react';
import { getApiBaseUrl } from '../../lib/api';
import { getIdToken } from '../../lib/auth/authClient';
import { STRINGS } from '../../lib/i18n';
import { removePhoto, saveProfile, savePhoto, updateMe, type MeDetails } from '../../lib/meApi';
import { PHOTO_ACCEPT, preparePhoto } from '../../lib/photoUpload';
import { AcademicSelector, type Selection } from '../academic/AcademicSelector';
import { PageShell } from '../layout/PageShell';
import { ProfileAvatar } from './ProfileAvatar';
import { useAuth, useLanguage } from '../providers/AppProviders';

type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'phone';

type DetailKey =
  'displayName' | 'phone' | 'collegeName' | 'rollNumber' | 'registrationNumber' | 'sessionLabel';
const DETAIL_KEYS: DetailKey[] = [
  'displayName',
  'phone',
  'collegeName',
  'rollNumber',
  'registrationNumber',
  'sessionLabel',
];
type Details = Record<DetailKey, string>;

const detailsOf = (me: { [K in DetailKey]?: string | null } | null): Details =>
  Object.fromEntries(DETAIL_KEYS.map((key) => [key, me?.[key] ?? ''])) as Details;
const PHONE_OK = /^\+?\d{7,15}$/;

export function ProfileView() {
  const { language } = useLanguage();
  const { status, me, setMe } = useAuth();
  const t = STRINGS[language];
  const apiConnected = Boolean(getApiBaseUrl());

  const saved = me?.profile ?? null;
  const [selection, setSelection] = useState<Selection | null>(
    saved
      ? {
          universityId: saved.universityId,
          programId: saved.academicProgramId,
          levelId: saved.academicLevelId,
        }
      : null,
  );
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [details, setDetails] = useState<Details>(() => detailsOf(me));
  const [loadedFor, setLoadedFor] = useState<string | null>(me?.id ?? null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  // The account arrives after sign-in: fill the form once with what is saved.
  if (me && loadedFor !== me.id) {
    setLoadedFor(me.id);
    setDetails(detailsOf(me));
  }

  const saved_details = detailsOf(me);
  const detailsDirty = DETAIL_KEYS.some((key) => details[key].trim() !== saved_details[key]);
  const phoneClean = details.phone.replace(/[\s-]/g, '');
  const phoneBad = phoneClean !== '' && !PHONE_OK.test(phoneClean);
  const complete = Boolean(selection?.universityId && selection.programId && selection.levelId);

  const canSave = (detailsDirty || complete) && !phoneBad;

  async function save() {
    if (!canSave) return;
    setSaveState('saving');
    try {
      const token = await getIdToken();
      if (!token) throw new Error('not signed in');
      if (detailsDirty) {
        const body: MeDetails = {};
        for (const key of DETAIL_KEYS) {
          const value = key === 'phone' ? phoneClean : details[key].trim();
          if (value !== saved_details[key]) body[key] = value === '' ? null : value;
        }
        if (body.displayName === null) delete body.displayName; // the name cannot be emptied
        if (Object.keys(body).length > 0) setMe(await updateMe(token, body));
      }
      if (selection && complete) {
        setMe(
          await saveProfile(token, {
            universityId: selection.universityId,
            academicProgramId: selection.programId,
            academicLevelId: selection.levelId,
          }),
        );
      }
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  }

  async function changePhoto(file: File | undefined) {
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError(false);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('not signed in');
      const image = await preparePhoto(file);
      setPreview(URL.createObjectURL(image));
      setMe(await savePhoto(token, image));
    } catch {
      setPreview(null);
      setPhotoError(true);
    } finally {
      setPhotoBusy(false);
    }
  }

  async function deletePhoto() {
    setPhotoBusy(true);
    setPhotoError(false);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('not signed in');
      setMe(await removePhoto(token));
      setPreview(null);
    } catch {
      setPhotoError(true);
    } finally {
      setPhotoBusy(false);
    }
  }

  const field = (key: DetailKey, label: string, extra?: { hint?: string; type?: string }) => (
    <label className="profile-field">
      <span>{label}</span>
      <input
        type={extra?.type ?? 'text'}
        value={details[key]}
        maxLength={key === 'displayName' ? 100 : 100}
        onChange={(event) => {
          setDetails({ ...details, [key]: event.target.value });
          setSaveState('idle');
        }}
        {...(key === 'phone' ? { inputMode: 'tel' as const, autoComplete: 'tel' } : {})}
        {...(key === 'displayName' ? { autoComplete: 'name' } : {})}
        aria-invalid={key === 'phone' && phoneBad ? true : undefined}
      />
      {extra?.hint ? <small className="muted">{extra.hint}</small> : null}
    </label>
  );

  let body;
  if (status === 'loading') {
    body = <p>{t.working}</p>;
  } else if (status !== 'signedIn') {
    body = (
      <p role="status" className="notice">
        {t.profileNeedsSignIn} <Link href="/login">{t.signInTitle}</Link>
      </p>
    );
  } else if (!apiConnected) {
    body = (
      <p role="status" className="notice">
        {t.profileNeedsApi}
      </p>
    );
  } else {
    body = (
      <>
        {me ? (
          <section className="profile-card profile-head">
            <ProfileAvatar me={me} size={104} preview={preview} />
            <div className="profile-head-text">
              <h2>{me.displayName?.trim() || me.email}</h2>
              <p className="muted">{me.email}</p>
              <div className="profile-photo-actions">
                <label className={`secondary-button${photoBusy ? ' is-disabled' : ''}`}>
                  {photoBusy ? t.working : me.hasPhoto ? t.profilePhotoChange : t.profilePhotoAdd}
                  <input
                    type="file"
                    accept={PHOTO_ACCEPT}
                    hidden
                    disabled={photoBusy}
                    aria-label={me.hasPhoto ? t.profilePhotoChange : t.profilePhotoAdd}
                    onChange={(event) => {
                      void changePhoto(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                </label>
                {me.hasPhoto ? (
                  <button
                    type="button"
                    className="link-button"
                    disabled={photoBusy}
                    onClick={() => void deletePhoto()}
                  >
                    {t.profilePhotoRemove}
                  </button>
                ) : null}
              </div>
              <small className="muted">{t.profilePhotoHelp}</small>
              {photoError ? (
                <p role="alert" className="form-error">
                  {t.profilePhotoError}
                </p>
              ) : null}
            </div>
          </section>
        ) : null}

        <section className="profile-card">
          <h2>{t.profilePersonalTitle}</h2>
          <p className="muted">{t.profilePrivate}</p>
          <div className="profile-grid">
            {field('displayName', t.profileName)}
            {field('phone', t.profilePhone, { hint: t.profilePhoneHint, type: 'tel' })}
          </div>
          {phoneBad ? (
            <p role="alert" className="form-error">
              {t.profilePhoneInvalid}
            </p>
          ) : null}
        </section>

        <section className="profile-card">
          <h2>{t.profileStudyTitle}</h2>
          <h3 className="profile-sub">{t.profileAcademicTitle}</h3>
          {/* Remount when the saved identity first arrives so it is preselected. */}
          <AcademicSelector
            key={saved ? 'saved' : 'none'}
            language={language}
            showResult={false}
            {...(saved
              ? {
                  initial: {
                    universityId: saved.universityId,
                    programId: saved.academicProgramId,
                    levelId: saved.academicLevelId,
                  },
                }
              : {})}
            onSelectionChange={(next) => {
              setSelection(next);
              setSaveState('idle');
            }}
          />
          <div className="profile-grid">
            {field('collegeName', t.profileCollege)}
            {field('sessionLabel', t.profileSession)}
            {field('rollNumber', t.profileRoll)}
            {field('registrationNumber', t.profileRegistration)}
          </div>
        </section>

        <div className="profile-actions">
          <button
            type="button"
            className="primary-button"
            disabled={!canSave || saveState === 'saving'}
            onClick={() => void save()}
          >
            {saveState === 'saving' ? t.working : t.profileSave}
          </button>
          {saveState === 'saved' ? (
            <p role="status" className="form-ok">
              {t.profileSaved} <Link href="/">{t.backToHome}</Link>
            </p>
          ) : null}
          {saveState === 'error' ? (
            <p role="alert" className="form-error">
              {t.profileSaveError}
            </p>
          ) : null}
        </div>
      </>
    );
  }

  return (
    <PageShell back={{ href: '/', label: t.backToHome }}>
      <main className="form-page wide">
        <h1>{t.profileTitle}</h1>
        <p className="muted">{t.profileIntro}</p>
        {body}
      </main>
    </PageShell>
  );
}
