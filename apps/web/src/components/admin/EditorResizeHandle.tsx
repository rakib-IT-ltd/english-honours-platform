'use client';

import { useRef } from 'react';
import { EDITOR_KEY_STEP, clampEditorHeight } from '../../lib/editorSize';

/**
 * The grip at the bottom-right corner of a writing box. Drag it (mouse or finger) to make the box
 * taller or shorter; the arrow keys do the same for people using a keyboard.
 */
export function EditorResizeHandle({
  height,
  onResize,
}: {
  height: number;
  onResize: (height: number) => void;
}) {
  const start = useRef<{ y: number; height: number } | null>(null);
  const limit = (value: number) => clampEditorHeight(value, window.innerHeight);
  return (
    <button
      type="button"
      className="rte-resize"
      aria-label="Drag to make this writing box taller or shorter"
      title="Drag to resize"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = { y: event.clientY, height };
      }}
      onPointerMove={(event) => {
        if (start.current) onResize(limit(start.current.height + event.clientY - start.current.y));
      }}
      onPointerUp={() => {
        start.current = null;
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          onResize(limit(height + EDITOR_KEY_STEP));
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          onResize(limit(height - EDITOR_KEY_STEP));
        }
      }}
    />
  );
}
