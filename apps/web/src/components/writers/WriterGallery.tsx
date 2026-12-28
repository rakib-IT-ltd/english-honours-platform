'use client';

import { useEffect, useRef, useState } from 'react';
import { pictureUrl } from '../../lib/richText';
import type { PublicWriterImage } from '../../types/writersPublic';
import { ImageCredit } from './writerView';

/** A grid of the writer's pictures; each opens large with its explanation, connection and credit. */
export function WriterGallery({ images }: { images: PublicWriterImage[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const current = open === null ? null : images[open];

  useEffect(() => {
    if (open === null) return;
    dialog.current?.focus();
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(null);
      if (event.key === 'ArrowRight')
        setOpen((value) => (value === null ? null : (value + 1) % images.length));
      if (event.key === 'ArrowLeft')
        setOpen((value) => (value === null ? null : (value - 1 + images.length) % images.length));
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, images.length]);

  if (images.length === 0) return null;
  return (
    <>
      <ul className="writer-gallery">
        {images.map((image, index) => (
          <li key={image.id}>
            <button
              type="button"
              onClick={() => setOpen(index)}
              aria-label={`Open: ${image.caption}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pictureUrl(image.path)} alt={image.altText ?? ''} loading="lazy" />
              <span>{image.caption}</span>
            </button>
          </li>
        ))}
      </ul>
      {current ? (
        <div
          className="writer-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={current.caption}
          tabIndex={-1}
          ref={dialog}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pictureUrl(current.path)} alt={current.altText ?? ''} />
          <div className="writer-lightbox-text">
            <h3>{current.caption}</h3>
            {current.explanation ? <p>{current.explanation}</p> : null}
            {current.connection ? <p>{current.connection}</p> : null}
            <p className="muted">
              <ImageCredit image={current} />
            </p>
            <div className="writer-lightbox-actions">
              {images.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setOpen((open! - 1 + images.length) % images.length)}
                  >
                    Previous
                  </button>
                  <button type="button" onClick={() => setOpen((open! + 1) % images.length)}>
                    Next
                  </button>
                </>
              ) : null}
              <button type="button" onClick={() => setOpen(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
