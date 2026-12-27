import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ShareButton } from '../src/components/study/ShareButton';
import { MAX_SHARED_ANSWER, questionShareText } from '../src/lib/shareText';

// Clearly labelled TEST data only.
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.assign(navigator, { share: undefined, clipboard: undefined });
});

describe('the message of a shared question', () => {
  it('has the question, the answer and the app name', () => {
    expect(questionShareText(' Test question? ', ' Test answer. ', 'Master English')).toBe(
      'Test question?\n\nTest answer.\n\n— Master English',
    );
  });

  it('cuts a very long answer and has no empty answer part', () => {
    const long = questionShareText('Q?', 'x'.repeat(MAX_SHARED_ANSWER + 50), 'Master English');
    expect(long).toContain('…');
    expect(long.length).toBeLessThan(MAX_SHARED_ANSWER + 60);
    expect(questionShareText('Q?', null, 'Master English')).toBe('Q?\n\n— Master English');
  });
});

describe('the Share button', () => {
  it("uses the phone's share sheet with the message and this page's link", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share });
    render(<ShareButton title="Test question?" text="Test message" language="en" />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share).toHaveBeenCalledWith({
      title: 'Test question?',
      text: 'Test message',
      url: window.location.href.split('#')[0],
    });
  });

  it('copies the message and the link where there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share: undefined, clipboard: { writeText } });
    render(<ShareButton title="T" text="Test message" language="en" />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    expect(await screen.findByText('Copied. You can paste it in a message.')).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(`Test message\n${window.location.href.split('#')[0]}`);
  });

  it('says nothing when the student just closes the share sheet', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError'));
    Object.assign(navigator, { share });
    render(<ShareButton title="T" text="x" language="en" />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows a plain message when sharing fails', async () => {
    Object.assign(navigator, { share: vi.fn().mockRejectedValue(new Error('no')) });
    render(<ShareButton title="T" text="x" language="en" />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    expect(await screen.findByText('Could not share. Please try again.')).toBeTruthy();
  });
});
