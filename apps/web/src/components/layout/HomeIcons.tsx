/** Small decorative icons for the home page (all hidden from screen readers). */
const common = { 'aria-hidden': true, focusable: false, viewBox: '0 0 48 48' } as const;

export function CapIcon() {
  return (
    <svg {...common} className="home-icon">
      <path d="M24 9 3 19l21 10 17-8v12h3V19Z" fill="currentColor" />
      <path d="M11 26v8c0 3 6 6 13 6s13-3 13-6v-8l-13 6Z" fill="currentColor" opacity="0.8" />
    </svg>
  );
}

export function BookIcon() {
  return (
    <svg {...common} className="home-icon">
      <path d="M4 9c7-2 13-1 18 3v27c-5-4-11-5-18-3Z" fill="currentColor" />
      <path d="M44 9c-7-2-13-1-18 3v27c5-4 11-5 18-3Z" fill="currentColor" opacity="0.75" />
    </svg>
  );
}

export function PencilIcon() {
  return (
    <svg {...common} className="home-icon">
      <path d="m8 40 2-9L33 8l7 7-23 23Z" fill="currentColor" />
      <path d="m35 6 3-3 7 7-3 3Z" fill="currentColor" opacity="0.7" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg {...common} className="home-icon">
      <path d="M12 6v36l30-18Z" fill="currentColor" />
    </svg>
  );
}

export function StarIcon() {
  return (
    <svg {...common} className="home-icon">
      <path d="m24 4 6 13 14 2-10 10 3 14-13-7-13 7 3-14L4 19l14-2Z" fill="currentColor" />
    </svg>
  );
}

export function LinkIcon() {
  return (
    <svg {...common} className="home-icon">
      <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
        <path d="M21 27a8 8 0 0 0 11 0l8-8a8 8 0 0 0-11-11l-3 3" />
        <path d="M27 21a8 8 0 0 0-11 0l-8 8a8 8 0 0 0 11 11l3-3" />
      </g>
    </svg>
  );
}

export function BulbIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="nav-icon">
      <path
        d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="nav-icon">
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 5 5" />
      </g>
    </svg>
  );
}

export function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="nav-icon">
      <circle cx="12" cy="8" r="4.2" fill="currentColor" />
      <path d="M3.5 21c0-4.6 3.8-7.5 8.5-7.5s8.5 2.9 8.5 7.5Z" fill="currentColor" />
    </svg>
  );
}
