import Link from 'next/link';
import { pictureUrl } from '../../lib/richText';
import { writerHref } from '../../lib/routes';
import { CATEGORY_LABELS, PERIOD_LABELS } from '../../lib/writerRules';
import type { WriterCardData } from '../../types/writersPublic';
import { lifeSpan } from './writerView';

/** One writer in a list: portrait when a verified one exists, else initials; never an invented picture. */
export function WriterCard({ writer }: { writer: WriterCardData }) {
  const life = lifeSpan(writer);
  return (
    <li className="writer-card">
      <Link href={writerHref(writer.slug)} className="writer-card-link">
        {writer.portrait ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={pictureUrl(writer.portrait.path)}
            alt={writer.portrait.altText ?? ''}
            loading="lazy"
          />
        ) : (
          <span className="writer-initials" aria-hidden="true">
            {writer.name.charAt(0)}
          </span>
        )}
        <span className="writer-card-body">
          <strong>{writer.name}</strong>
          {life ? <span className="muted">{life}</span> : null}
          <span className="muted">
            {writer.nationality} · {writer.occupation}
          </span>
          <span className="writer-tags">
            {[
              ...writer.periods.map((value) => PERIOD_LABELS[value] ?? value),
              ...writer.categories.map((value) => CATEGORY_LABELS[value] ?? value),
            ].join(' · ')}
          </span>
        </span>
      </Link>
    </li>
  );
}
