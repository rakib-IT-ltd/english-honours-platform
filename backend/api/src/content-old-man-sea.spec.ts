import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = new URL('../../../', import.meta.url);
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, root)));
const sql = read(
  'database/prisma/content/nu-english-masters-2013-2014.study-old-man-and-the-sea.sql',
).toString('utf8');
const code = sql
  .split('\n')
  .filter((line) => !line.trimStart().startsWith('--'))
  .join('\n');

describe('The Old Man and the Sea study content file', () => {
  it('loads everything as DRAFT and never changes publication status on re-run', () => {
    expect(code).toContain("'DRAFT'");
    expect(code).not.toContain("'PUBLISHED'");
    for (const update of code.split('ON CONFLICT ("id")').slice(1)) {
      expect(update.split(';')[0]).not.toContain('publicationStatus');
    }
    expect(code).not.toMatch(/SAMPLE:/);
  });

  it('belongs to the Masters paper 311109 and loads after the syllabus', () => {
    expect(code).toContain("c.code = '311109'");
    expect(code).toContain('b."titleEn" = \'The Old Man and the Sea\'');
    expect(code).toContain('Load the NU Masters content first');
  });

  it("uses the book's question bank and does not collide with an existing section", () => {
    expect(code).toContain(
      'NOT EXISTS (SELECT 1 FROM "BookSection" s WHERE s."bookId" = b.id AND s."isQuestionBank")',
    );
    expect(code).toContain('MAX(s."sequence")');
  });

  it('states its source and gaps, and the stored file matches the hash in the README', () => {
    expect(sql).toContain('DRAFT');
    expect(sql).toContain('not an official or verified document');
    const dir = 'academic-content/literature/the-old-man-and-the-sea/';
    const readme = read(dir + 'README.md').toString('utf8');
    const hash = createHash('sha256')
      .update(read(dir + 'the-old-man-and-the-sea-study-notes.txt'))
      .digest('hex');
    expect(readme).toContain(hash);
  });

  it('has the supplied material, no stray web text, and leaves short questions unanswered', () => {
    expect(code).not.toContain('Live Science');
    expect(code).not.toContain('Exam tip');
    expect(code).not.toContain('ORIGINAL_TEXT');
    expect(code.match(/'VOCABULARY',\d+,/g)).toHaveLength(25);
    expect(code.match(/'QUOTATION',\d+,/g)).toHaveLength(2);
    expect(code.match(/'SUMMARY',\d+,/g)).toHaveLength(3);
    expect(code.match(/'BANGLA_EXPLANATION',\d+,/g)).toHaveLength(2);
    expect(code.match(/'CRITICAL_ANALYSIS',\d+,/g)).toHaveLength(10);
    expect(code).toContain('A man can be destroyed but not defeated.');
    expect(code.match(/\(\d+,'BROAD',/g)).toHaveLength(3);
    const short = [...code.matchAll(/\(\d+,'SHORT',[^\n]*/g)];
    expect(short).toHaveLength(10);
    for (const row of short) expect(row[0]).toMatch(/,NULL\)/);
  });
});
