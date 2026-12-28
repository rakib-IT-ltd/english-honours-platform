import { pictureUrl, withImageBase } from '../../lib/richText';
import type { PublicWriterImage, WriterCardData } from '../../types/writersPublic';

/** "1564 – 1616", or the Owner's own labels when a date is only approximate. */
export function lifeSpan(
  writer: Pick<WriterCardData, 'birthYear' | 'deathYear' | 'birthLabel' | 'deathLabel'>,
): string {
  const born = writer.birthLabel ?? (writer.birthYear === null ? '' : String(writer.birthYear));
  const died = writer.deathLabel ?? (writer.deathYear === null ? '' : String(writer.deathYear));
  if (born && died) return `${born} – ${died}`;
  if (born) return `Born ${born}`;
  return died ? `Died ${died}` : '';
}

/** Formatted text; the server cleaned it before sending (and the pictures keep their web address). */
export function RichBody({ html, text }: { html: string | null; text: string }) {
  if (html) {
    return (
      <div
        lang="en"
        className="rich-text"
        dangerouslySetInnerHTML={{ __html: withImageBase(html) }}
      />
    );
  }
  return (
    <>
      {text
        .split(/\n{2,}/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean)
        .map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
    </>
  );
}

/** The credit line every picture carries: creator, source and licence, linked where recorded. */
export function ImageCredit({ image }: { image: PublicWriterImage }) {
  const source = image.sourceName ?? '';
  return (
    <span className="writer-credit">
      {image.creator ? `${image.creator}. ` : ''}
      Source:{' '}
      {image.sourceUrl ? (
        <a href={image.sourceUrl} rel="noopener noreferrer" target="_blank">
          {source}
        </a>
      ) : (
        source
      )}
      {'. '}
      Licence:{' '}
      {image.licenceUrl ? (
        <a href={image.licenceUrl} rel="noopener noreferrer" target="_blank">
          {image.licence}
        </a>
      ) : (
        image.licence
      )}
      .
    </span>
  );
}

export function WriterFigure({ image }: { image: PublicWriterImage }) {
  return (
    <figure className="writer-figure">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pictureUrl(image.path)} alt={image.altText ?? ''} loading="lazy" />
      <figcaption>
        {image.caption} <ImageCredit image={image} />
      </figcaption>
    </figure>
  );
}
