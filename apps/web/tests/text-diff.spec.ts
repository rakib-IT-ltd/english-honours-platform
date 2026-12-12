import { describe, expect, it } from 'vitest';
import { diffText } from '../src/lib/textDiff';

const joined = (parts: ReturnType<typeof diffText>, kinds: string[]) =>
  parts
    .filter((part) => kinds.includes(part.kind))
    .map((part) => part.text)
    .join('');

describe('comparing two versions word by word', () => {
  it('marks nothing as changed for identical text', () => {
    expect(diffText('same text', 'same text')).toEqual([{ kind: 'same', text: 'same text' }]);
    expect(diffText('', '')).toEqual([]);
  });

  it('finds an added and a removed word and keeps the rest', () => {
    const parts = diffText('the quick brown fox', 'the slow brown fox jumps');
    expect(parts.filter((p) => p.kind === 'removed').map((p) => p.text.trim())).toEqual(['quick']);
    expect(parts.filter((p) => p.kind === 'added').map((p) => p.text.trim())).toContain('slow');
    expect(parts.filter((p) => p.kind === 'added').map((p) => p.text.trim())).toContain('jumps');
  });

  it('can rebuild both texts exactly from the parts (nothing lost or invented)', () => {
    const before = 'Line one.\nLine  two with   spaces.';
    const after = 'Line one changed.\nLine two with spaces and more.';
    const parts = diffText(before, after);
    expect(joined(parts, ['same', 'removed'])).toBe(before);
    expect(joined(parts, ['same', 'added'])).toBe(after);
  });

  it('works for Bangla text', () => {
    const parts = diffText('আমি ভাত খাই', 'আমি রুটি খাই');
    expect(joined(parts, ['same', 'removed'])).toBe('আমি ভাত খাই');
    expect(joined(parts, ['same', 'added'])).toBe('আমি রুটি খাই');
  });

  it('handles an empty side and very long texts without hanging', () => {
    expect(diffText('', 'new')).toEqual([{ kind: 'added', text: 'new' }]);
    expect(diffText('old', '')).toEqual([{ kind: 'removed', text: 'old' }]);
    const big = 'word '.repeat(5000);
    const parts = diffText(big, `${big}extra`);
    expect(joined(parts, ['same', 'added'])).toBe(`${big}extra`);
  });
});
