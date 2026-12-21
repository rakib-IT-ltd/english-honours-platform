import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RichTextEditor } from '../src/components/admin/RichTextEditor';
import { htmlIsEmpty, plainToHtml, usesRichEditor } from '../src/lib/richText';

afterEach(cleanup);

// jsdom has no layout; ProseMirror asks for these while it scrolls and measures.
const rect = { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 };
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => rect as DOMRect;
document.elementFromPoint = () => null;

describe('plain text helpers', () => {
  it('turns plain paragraphs into editor html and escapes markup', () => {
    expect(plainToHtml('One\n\nTwo\nline')).toBe('<p>One</p><p>Two<br>line</p>');
    expect(plainToHtml('<b>x</b> & "y"')).toBe('<p>&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;</p>');
    expect(plainToHtml(null)).toBe('');
  });
  it('knows when formatted text has no words', () => {
    expect(htmlIsEmpty('')).toBe(true);
    expect(htmlIsEmpty('<p></p><p> &nbsp; </p>')).toBe(true);
    expect(htmlIsEmpty('<p>বাংলা</p>')).toBe(false);
    expect(htmlIsEmpty('<hr>')).toBe(false);
  });
  it('uses the formatting editor for long writing only', () => {
    expect(usesRichEditor('SUMMARY', 'en')).toBe(true);
    expect(usesRichEditor('SUMMARY', 'bn')).toBe(true);
    expect(usesRichEditor('VOCABULARY', 'en')).toBe(false);
    expect(usesRichEditor('QUOTATION', 'bn')).toBe(false);
  });
});

describe('the formatting editor', () => {
  it('offers the formatting controls', async () => {
    render(
      <RichTextEditor
        id="t"
        language="en"
        label="Summary"
        value="<p>Test</p>"
        onChange={vi.fn()}
      />,
    );
    await screen.findByRole('toolbar', { name: 'Formatting' });
    for (const name of [
      'Bold',
      'Italic',
      'Underline',
      'Strikethrough',
      'Font',
      'Font size',
      'Text colour',
      'Highlight',
      'Paragraph style',
      'Align left',
      'Align centre',
      'Align right',
      'Justify',
      'Line spacing',
      'Space after paragraph',
      'Indent more',
      'Bullet list',
      'Numbered list',
      'Quote',
      'Divider',
      'Link',
      'Insert table',
      'Undo',
      'Redo',
      'Clear formatting',
    ]) {
      expect(screen.getByLabelText(name), name).toBeTruthy();
    }
  });

  it('shows English and Bangla text, marked with their language', async () => {
    render(
      <RichTextEditor
        id="bn"
        language="bn"
        label="সারাংশ"
        value="<p>পরীক্ষার লেখা</p>"
        onChange={vi.fn()}
      />,
    );
    const box = await screen.findByRole('textbox', { name: 'সারাংশ' });
    expect(box.getAttribute('lang')).toBe('bn');
    expect(box.textContent).toContain('পরীক্ষার লেখা');
  });

  it('does not report a change just for opening a draft', async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditor
        id="t"
        language="en"
        label="Summary"
        value="<p>Test</p>"
        onChange={onChange}
      />,
    );
    await screen.findByRole('textbox', { name: 'Summary' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('reports formatted html when a button is used', async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditor
        id="t"
        language="en"
        label="Summary"
        value="<p>Test</p>"
        onChange={onChange}
      />,
    );
    await screen.findByRole('textbox', { name: 'Summary' });
    fireEvent.click(screen.getByLabelText('Insert table'));
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.calls.at(-1)?.[0]).toContain('<table');
    fireEvent.click(screen.getByLabelText('Divider'));
    await waitFor(() => expect(onChange.mock.calls.at(-1)?.[0]).toContain('<hr'));
  });

  it('cannot be changed while locked', async () => {
    render(
      <RichTextEditor
        id="t"
        language="en"
        label="Summary"
        value="<p>Test</p>"
        onChange={vi.fn()}
        disabled
      />,
    );
    const box = await screen.findByRole('textbox', { name: 'Summary' });
    expect(box.getAttribute('contenteditable')).toBe('false');
    expect((screen.getByLabelText('Bold') as HTMLButtonElement).disabled).toBe(true);
  });
});
