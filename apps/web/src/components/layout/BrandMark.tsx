/** The platform logo, cropped to a circle (its own white background shows on the dark header). */
export function BrandMark({ size = 48 }: { size?: number }) {
  return (
    // A plain <img>: the file is small, static and already the right size.
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo.png" width={size} height={size} alt="" aria-hidden="true" />
  );
}
