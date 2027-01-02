import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EditorResizeHandle } from '../src/components/admin/EditorResizeHandle';
import {
  EDITOR_DEFAULT_HEIGHT,
  EDITOR_KEY_STEP,
  EDITOR_MIN_HEIGHT,
  clampEditorHeight,
} from '../src/lib/editorSize';

afterEach(cleanup);

describe('editor height limits', () => {
  it('never goes below the minimum or above most of the screen', () => {
    expect(clampEditorHeight(10, 900)).toBe(EDITOR_MIN_HEIGHT);
    expect(clampEditorHeight(5000, 900)).toBe(765);
    expect(clampEditorHeight(5000, 3000)).toBe(1200);
    expect(clampEditorHeight(500, 900)).toBe(500);
  });
  it('stays usable on a very small screen and with a bad number', () => {
    expect(clampEditorHeight(300, 200)).toBe(EDITOR_MIN_HEIGHT);
    expect(clampEditorHeight(Number.NaN, 900)).toBe(EDITOR_DEFAULT_HEIGHT);
  });
});

describe('resize handle', () => {
  it('follows a drag down and up, within the limits', () => {
    vi.stubGlobal('innerHeight', 1000);
    const onResize = vi.fn();
    render(<EditorResizeHandle height={400} onResize={onResize} />);
    const handle = screen.getByRole('button', { name: /taller or shorter/ });
    handle.setPointerCapture = vi.fn();
    fireEvent.pointerDown(handle, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 180 });
    expect(onResize).toHaveBeenLastCalledWith(480);
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 0 });
    expect(onResize).toHaveBeenLastCalledWith(300);
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: -900 });
    expect(onResize).toHaveBeenLastCalledWith(EDITOR_MIN_HEIGHT);
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 9000 });
    expect(onResize).toHaveBeenLastCalledWith(850);
    // After letting go, moving does nothing.
    fireEvent.pointerUp(handle, { pointerId: 1 });
    onResize.mockClear();
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 300 });
    expect(onResize).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('works with the arrow keys', () => {
    vi.stubGlobal('innerHeight', 1000);
    const onResize = vi.fn();
    render(<EditorResizeHandle height={400} onResize={onResize} />);
    const handle = screen.getByRole('button', { name: /taller or shorter/ });
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(onResize).toHaveBeenLastCalledWith(400 + EDITOR_KEY_STEP);
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(onResize).toHaveBeenLastCalledWith(400 - EDITOR_KEY_STEP);
    vi.unstubAllGlobals();
  });
});
