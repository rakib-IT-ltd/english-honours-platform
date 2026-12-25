import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RichTextEditor } from '../src/components/admin/RichTextEditor';
import {
  htmlIsEmpty,
  plainToHtml,
  stripImageBase,
  usesRichEditor,
  withImageBase,
} from '../src/lib/richText';

const uploadPicture = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/imageUpload', () => ({
  IMAGE_ACCEPT: 'image/jpeg,image/png,image/webp',
  uploadPicture,
}));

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
      'Insert picture',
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

describe('pictures', () => {
  const id = '3f2b8c1e-5d4a-4b7e-9c10-0a1b2c3d4e5f';

  it('adds and removes the API address around stored picture paths', () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.example/api/v1');
    const stored = `<p><img src="/study-images/${id}" alt="Map"></p><a href="/study-images/x">l</a>`;
    const shown = withImageBase(stored);
    expect(shown).toContain(`src="https://api.example/api/v1/study-images/${id}"`);
    expect(shown).toContain('href="/study-images/x"');
    expect(stripImageBase(shown)).toBe(stored);
    vi.unstubAllEnvs();
  });

  it('counts a picture as content', () => {
    expect(htmlIsEmpty(`<p><img src="/study-images/${id}" alt="x"></p>`)).toBe(false);
  });

  it('needs a description before a picture can be added, then inserts it', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.example/api/v1');
    uploadPicture.mockResolvedValue(`/study-images/${id}`);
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
    fireEvent.click(screen.getByLabelText('Insert picture'));
    const add = screen.getByRole('button', { name: 'Add picture' });
    const file = new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText(/Picture \(JPEG/), { target: { files: [file] } });
    expect((add as HTMLButtonElement).disabled).toBe(true); // no description yet
    fireEvent.change(screen.getByLabelText(/Description of the picture/), {
      target: { value: 'The map of Ireland' },
    });
    expect((add as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(add);
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const html = String(onChange.mock.calls.at(-1)?.[0]);
    expect(html).toContain(`src="/study-images/${id}"`);
    expect(html).toContain('alt="The map of Ireland"');
    expect(uploadPicture).toHaveBeenCalledWith(file);
    vi.unstubAllEnvs();
  });

  it('shows why a picture could not be added', async () => {
    uploadPicture.mockRejectedValue(new Error('Only the Owner can add pictures.'));
    render(
      <RichTextEditor
        id="t"
        language="en"
        label="Summary"
        value="<p>Test</p>"
        onChange={vi.fn()}
      />,
    );
    await screen.findByRole('textbox', { name: 'Summary' });
    fireEvent.click(screen.getByLabelText('Insert picture'));
    const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText(/Picture \(JPEG/), { target: { files: [file] } });
    fireEvent.change(screen.getByLabelText(/Description of the picture/), {
      target: { value: 'x' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add picture' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Only the Owner');
  });
});
