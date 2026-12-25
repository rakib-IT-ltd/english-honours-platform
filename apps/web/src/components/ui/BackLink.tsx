import Link from 'next/link';
import type { ReactNode } from 'react';

/** A clear "back" button: a rounded outline button with an arrow, used at the top of every inner page. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="back-button">
      <svg
        className="back-button-icon"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M15 5l-7 7 7 7" />
      </svg>
      <span>{children}</span>
    </Link>
  );
}
