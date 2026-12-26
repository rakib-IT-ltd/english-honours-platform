'use client';

import { useEffect, useState } from 'react';
import { getIdToken } from '../../lib/auth/authClient';
import { fetchPhoto, type Me } from '../../lib/meApi';

function initials(me: Pick<Me, 'displayName' | 'email'>): string {
  const source = (me.displayName ?? '').trim() || me.email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0]?.[0] + (parts[1]?.[0] ?? '') : (parts[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

/** The student's round profile picture (loaded with their token, never public), or their initials. */
export function ProfileAvatar({
  me,
  size = 96,
  preview,
}: {
  me: Pick<Me, 'displayName' | 'email' | 'hasPhoto' | 'photoUpdatedAt'>;
  size?: number;
  /** A just-chosen picture to show at once, before it is saved. */
  preview?: string | null;
}) {
  const version = me.photoUpdatedAt ?? '';
  const hasPhoto = Boolean(me.hasPhoto);
  const [loaded, setLoaded] = useState<{ version: string; url: string } | null>(null);
  const url = hasPhoto && loaded?.version === version ? loaded.url : null;

  useEffect(() => {
    if (!hasPhoto) return;
    let cancelled = false;
    let created: string | null = null;
    void (async () => {
      try {
        const token = await getIdToken();
        const blob = token ? await fetchPhoto(token) : null;
        if (blob && !cancelled) {
          created = URL.createObjectURL(blob);
          setLoaded({ version, url: created });
        }
      } catch {
        // keep the initials
      }
    })();
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [hasPhoto, version]);

  const shown = preview ?? url;
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size / 2.6 }}>
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shown} alt="" width={size} height={size} />
      ) : (
        <span aria-hidden="true">{initials(me)}</span>
      )}
    </span>
  );
}
