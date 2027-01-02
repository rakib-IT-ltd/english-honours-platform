'use client';

import { Extension, Node } from '@tiptap/core';
import { Highlight } from '@tiptap/extension-highlight';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { TextAlign } from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { useState } from 'react';
import { EDITOR_DEFAULT_HEIGHT } from '../../lib/editorSize';
import { EditorResizeHandle } from './EditorResizeHandle';
import { IMAGE_ACCEPT, uploadPicture } from '../../lib/imageUpload';
import { pictureUrl, stripImageBase, withImageBase } from '../../lib/richText';

/** Indent and paragraph spacing, stored as the margins the server's sanitiser allows. */
const BlockSpacing = Extension.create({
  name: 'blockSpacing',
  addGlobalAttributes() {
    const style = (property: string, attribute: string) => ({
      [attribute]: {
        default: null,
        parseHTML: (element: HTMLElement) => element.style.getPropertyValue(property) || null,
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes[attribute] ? { style: `${property}: ${String(attributes[attribute])}` } : {},
      },
    });
    return [
      {
        types: ['paragraph', 'heading', 'blockquote'],
        attributes: { ...style('margin-left', 'indent') },
      },
      {
        types: ['paragraph', 'heading'],
        attributes: { ...style('margin-bottom', 'spaceAfter') },
      },
    ];
  },
});

/** A picture on its own line. Its address and description are all the server keeps. */
const Picture = Node.create({
  name: 'picture',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: null }, alt: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'img[src]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['img', HTMLAttributes];
  },
});

const FONTS: { label: string; value: string }[] = [
  { label: 'Default', value: '' },
  { label: 'Serif', value: 'Georgia, serif' },
  { label: 'Sans-serif', value: 'Arial, sans-serif' },
  { label: 'Monospace', value: 'Courier New, monospace' },
  { label: 'বাংলা (Noto Sans Bengali)', value: 'Noto Sans Bengali, sans-serif' },
  { label: 'বাংলা (Noto Serif Bengali)', value: 'Noto Serif Bengali, serif' },
];
const SIZES = ['', '14px', '16px', '18px', '20px', '24px', '28px'];
const LINE_HEIGHTS = ['', '1.2', '1.5', '1.8', '2'];
const SPACES = ['', '0px', '8px', '16px', '24px'];
const SWATCHES: { label: string; value: string }[] = [
  { label: 'Default', value: '' },
  { label: 'Navy', value: '#0b2a5b' },
  { label: 'Red', value: '#b3261e' },
  { label: 'Green', value: '#0f7a58' },
  { label: 'Grey', value: '#55627a' },
];
const HIGHLIGHTS: { label: string; value: string }[] = [
  { label: 'None', value: '' },
  { label: 'Yellow', value: '#fff3a3' },
  { label: 'Green', value: '#c9f0dc' },
  { label: 'Blue', value: '#cfe5ff' },
];

function Button({
  label,
  active,
  onClick,
  disabled,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className="rte-button"
      aria-label={label}
      title={label}
      aria-pressed={active ?? false}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function Pick({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <select
      className="rte-select"
      aria-label={label}
      title={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

const plainOptions = (label: string, values: string[]) =>
  values.map((value) => ({ value, label: value === '' ? label : value }));

/** Two steps: the toolbar below only reads the editor's state through this snapshot. */
function useToolbarState(editor: Editor) {
  return useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const text = current.getAttributes('textStyle') as Record<string, string | null>;
      const block = current.isActive('heading')
        ? current.getAttributes('heading')
        : current.getAttributes('paragraph');
      return {
        bold: current.isActive('bold'),
        italic: current.isActive('italic'),
        underline: current.isActive('underline'),
        strike: current.isActive('strike'),
        bulletList: current.isActive('bulletList'),
        orderedList: current.isActive('orderedList'),
        blockquote: current.isActive('blockquote'),
        link: current.isActive('link'),
        table: current.isActive('table'),
        left: current.isActive({ textAlign: 'left' }),
        center: current.isActive({ textAlign: 'center' }),
        right: current.isActive({ textAlign: 'right' }),
        justify: current.isActive({ textAlign: 'justify' }),
        block: current.isActive('heading', { level: 1 })
          ? 'h1'
          : current.isActive('heading', { level: 2 })
            ? 'h2'
            : current.isActive('heading', { level: 3 })
              ? 'h3'
              : 'p',
        fontFamily: (text['fontFamily'] ?? '').replace(/"/g, ''),
        fontSize: text['fontSize'] ?? '',
        color: text['color'] ?? '',
        highlight: (current.getAttributes('highlight') as { color?: string }).color ?? '',
        lineHeight: text['lineHeight'] ?? '',
        spaceAfter: (block as { spaceAfter?: string | null }).spaceAfter ?? '',
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
      };
    },
  });
}

function Toolbar({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const state = useToolbarState(editor);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [pictureOpen, setPictureOpen] = useState(false);
  const [pictureFile, setPictureFile] = useState<File | null>(null);
  const [pictureAlt, setPictureAlt] = useState('');
  const [pictureBusy, setPictureBusy] = useState(false);
  const [pictureError, setPictureError] = useState<string | null>(null);
  const chain = () => editor.chain().focus();

  const shiftIndent = (step: number) => {
    const block = editor.isActive('heading')
      ? editor.getAttributes('heading')
      : editor.isActive('blockquote')
        ? editor.getAttributes('blockquote')
        : editor.getAttributes('paragraph');
    const current = Number.parseFloat(String((block as { indent?: string }).indent ?? '0')) || 0;
    const next = Math.max(0, Math.min(6, current + step));
    const value = next === 0 ? null : `${next}em`;
    chain()
      .updateAttributes('paragraph', { indent: value })
      .updateAttributes('heading', { indent: value })
      .run();
  };

  const applyLink = () => {
    const url = linkUrl.trim();
    if (url === '') {
      chain().extendMarkRange('link').unsetLink().run();
    } else if (/^(https?:\/\/|mailto:|tel:)/i.test(url)) {
      chain().extendMarkRange('link').setLink({ href: url }).run();
    } else {
      return;
    }
    setLinkOpen(false);
    setLinkUrl('');
  };

  const insertPicture = async () => {
    if (!pictureFile || pictureAlt.trim() === '' || pictureBusy) return;
    setPictureBusy(true);
    setPictureError(null);
    try {
      const path = await uploadPicture(pictureFile);
      chain()
        .insertContent({
          type: 'picture',
          attrs: { src: pictureUrl(path), alt: pictureAlt.trim().slice(0, 300) },
        })
        .run();
      setPictureOpen(false);
      setPictureFile(null);
      setPictureAlt('');
    } catch (error) {
      setPictureError(error instanceof Error ? error.message : 'The picture could not be added.');
    } finally {
      setPictureBusy(false);
    }
  };

  return (
    <div className="rte-toolbar" role="toolbar" aria-label="Formatting">
      <div className="rte-group">
        <Button
          label="Undo"
          disabled={disabled || !state.canUndo}
          onClick={() => chain().undo().run()}
        >
          ↶
        </Button>
        <Button
          label="Redo"
          disabled={disabled || !state.canRedo}
          onClick={() => chain().redo().run()}
        >
          ↷
        </Button>
      </div>
      <div className="rte-group">
        <Pick
          label="Paragraph style"
          value={state.block}
          disabled={disabled}
          options={[
            { label: 'Paragraph', value: 'p' },
            { label: 'Heading 1', value: 'h1' },
            { label: 'Heading 2', value: 'h2' },
            { label: 'Heading 3', value: 'h3' },
          ]}
          onChange={(value) => {
            if (value === 'p') chain().setParagraph().run();
            else
              chain()
                .setHeading({ level: Number(value.slice(1)) as 1 | 2 | 3 })
                .run();
          }}
        />
        <Pick
          label="Font"
          value={FONTS.some((f) => f.value === state.fontFamily) ? state.fontFamily : ''}
          disabled={disabled}
          options={FONTS}
          onChange={(value) =>
            value ? chain().setFontFamily(value).run() : chain().unsetFontFamily().run()
          }
        />
        <Pick
          label="Font size"
          value={state.fontSize}
          disabled={disabled}
          options={plainOptions('Size', SIZES)}
          onChange={(value) =>
            value ? chain().setFontSize(value).run() : chain().unsetFontSize().run()
          }
        />
      </div>
      <div className="rte-group">
        <Button
          label="Bold"
          active={state.bold}
          disabled={disabled}
          onClick={() => chain().toggleBold().run()}
        >
          <strong>B</strong>
        </Button>
        <Button
          label="Italic"
          active={state.italic}
          disabled={disabled}
          onClick={() => chain().toggleItalic().run()}
        >
          <em>I</em>
        </Button>
        <Button
          label="Underline"
          active={state.underline}
          disabled={disabled}
          onClick={() => chain().toggleUnderline().run()}
        >
          <u>U</u>
        </Button>
        <Button
          label="Strikethrough"
          active={state.strike}
          disabled={disabled}
          onClick={() => chain().toggleStrike().run()}
        >
          <s>S</s>
        </Button>
      </div>
      <div className="rte-group">
        <Pick
          label="Text colour"
          value={state.color}
          disabled={disabled}
          options={SWATCHES.map((s) => ({ ...s, label: s.value ? s.label : 'Colour' }))}
          onChange={(value) => (value ? chain().setColor(value).run() : chain().unsetColor().run())}
        />
        <Pick
          label="Highlight"
          value={state.highlight}
          disabled={disabled}
          options={HIGHLIGHTS.map((s) => ({ ...s, label: s.value ? s.label : 'Highlight' }))}
          onChange={(value) =>
            value ? chain().setHighlight({ color: value }).run() : chain().unsetHighlight().run()
          }
        />
      </div>
      <div className="rte-group">
        <Button
          label="Align left"
          active={state.left}
          disabled={disabled}
          onClick={() => chain().setTextAlign('left').run()}
        >
          ⇤
        </Button>
        <Button
          label="Align centre"
          active={state.center}
          disabled={disabled}
          onClick={() => chain().setTextAlign('center').run()}
        >
          ↔
        </Button>
        <Button
          label="Align right"
          active={state.right}
          disabled={disabled}
          onClick={() => chain().setTextAlign('right').run()}
        >
          ⇥
        </Button>
        <Button
          label="Justify"
          active={state.justify}
          disabled={disabled}
          onClick={() => chain().setTextAlign('justify').run()}
        >
          ☰
        </Button>
      </div>
      <div className="rte-group">
        <Pick
          label="Line spacing"
          value={state.lineHeight}
          disabled={disabled}
          options={plainOptions('Line', LINE_HEIGHTS)}
          onChange={(value) =>
            value ? chain().setLineHeight(value).run() : chain().unsetLineHeight().run()
          }
        />
        <Pick
          label="Space after paragraph"
          value={state.spaceAfter}
          disabled={disabled}
          options={plainOptions('Gap', SPACES)}
          onChange={(value) => {
            const next = value === '' ? null : value;
            chain()
              .updateAttributes('paragraph', { spaceAfter: next })
              .updateAttributes('heading', { spaceAfter: next })
              .run();
          }}
        />
        <Button label="Indent more" disabled={disabled} onClick={() => shiftIndent(2)}>
          →|
        </Button>
        <Button label="Indent less" disabled={disabled} onClick={() => shiftIndent(-2)}>
          |←
        </Button>
      </div>
      <div className="rte-group">
        <Button
          label="Bullet list"
          active={state.bulletList}
          disabled={disabled}
          onClick={() => chain().toggleBulletList().run()}
        >
          •≡
        </Button>
        <Button
          label="Numbered list"
          active={state.orderedList}
          disabled={disabled}
          onClick={() => chain().toggleOrderedList().run()}
        >
          1≡
        </Button>
        <Button
          label="Nest list item"
          disabled={disabled}
          onClick={() => chain().sinkListItem('listItem').run()}
        >
          ⇒
        </Button>
        <Button
          label="Lift list item"
          disabled={disabled}
          onClick={() => chain().liftListItem('listItem').run()}
        >
          ⇐
        </Button>
        <Button
          label="Quote"
          active={state.blockquote}
          disabled={disabled}
          onClick={() => chain().toggleBlockquote().run()}
        >
          ❝
        </Button>
        <Button
          label="Divider"
          disabled={disabled}
          onClick={() => chain().setHorizontalRule().run()}
        >
          —
        </Button>
      </div>
      <div className="rte-group">
        <Button
          label="Link"
          active={state.link}
          disabled={disabled}
          onClick={() => {
            setLinkUrl((editor.getAttributes('link') as { href?: string }).href ?? '');
            setLinkOpen((open) => !open);
          }}
        >
          🔗
        </Button>
        <Button
          label="Insert picture"
          disabled={disabled}
          onClick={() => setPictureOpen((open) => !open)}
        >
          🖼
        </Button>
        <Button
          label="Insert table"
          disabled={disabled}
          onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        >
          ▦
        </Button>
        {state.table ? (
          <>
            <Button label="Add row" disabled={disabled} onClick={() => chain().addRowAfter().run()}>
              +row
            </Button>
            <Button
              label="Add column"
              disabled={disabled}
              onClick={() => chain().addColumnAfter().run()}
            >
              +col
            </Button>
            <Button
              label="Delete row"
              disabled={disabled}
              onClick={() => chain().deleteRow().run()}
            >
              −row
            </Button>
            <Button
              label="Delete column"
              disabled={disabled}
              onClick={() => chain().deleteColumn().run()}
            >
              −col
            </Button>
            <Button
              label="Delete table"
              disabled={disabled}
              onClick={() => chain().deleteTable().run()}
            >
              ✕▦
            </Button>
          </>
        ) : null}
        <Button
          label="Clear formatting"
          disabled={disabled}
          onClick={() =>
            chain()
              .unsetAllMarks()
              .clearNodes()
              .updateAttributes('paragraph', { indent: null, spaceAfter: null })
              .run()
          }
        >
          Tx
        </Button>
      </div>
      {pictureOpen ? (
        <div className="rte-link rte-picture">
          <label>
            Picture (JPEG, PNG or WebP)
            <input
              type="file"
              accept={IMAGE_ACCEPT}
              onChange={(event) => {
                setPictureFile(event.target.files?.[0] ?? null);
                setPictureError(null);
              }}
            />
          </label>
          <label>
            Description of the picture (required, for readers who cannot see it)
            <input
              type="text"
              value={pictureAlt}
              maxLength={300}
              onChange={(event) => setPictureAlt(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="admin-button"
            disabled={!pictureFile || pictureAlt.trim() === '' || pictureBusy}
            onClick={() => void insertPicture()}
          >
            {pictureBusy ? 'Adding…' : 'Add picture'}
          </button>
          <button type="button" className="admin-button" onClick={() => setPictureOpen(false)}>
            Close
          </button>
          {pictureError ? (
            <p role="alert" className="admin-error">
              {pictureError}
            </p>
          ) : null}
        </div>
      ) : null}
      {linkOpen ? (
        <div className="rte-link">
          <label>
            Link address
            <input
              type="url"
              value={linkUrl}
              placeholder="https://"
              onChange={(event) => setLinkUrl(event.target.value)}
            />
          </label>
          <button type="button" className="admin-button" onClick={applyLink}>
            Apply
          </button>
          <button type="button" className="admin-button" onClick={() => setLinkOpen(false)}>
            Close
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The formatting editor for study text. It reports HTML only when the person changes something, so
 * opening a draft never marks it as edited. The server sanitises whatever is sent.
 */
export function RichTextEditor({
  id,
  language,
  value,
  onChange,
  disabled,
  label,
}: {
  id: string;
  language: 'en' | 'bn';
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  label: string;
}) {
  const [height, setHeight] = useState(EDITOR_DEFAULT_HEIGHT);
  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    content: withImageBase(value),
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: false } }),
      TextStyleKit,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      BlockSpacing,
      Picture,
    ],
    editorProps: {
      attributes: {
        id,
        lang: language,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        class: 'rte-content rich-text',
      },
    },
    onUpdate: ({ editor: current }) =>
      onChange(current.isEmpty ? '' : stripImageBase(current.getHTML())),
  });

  if (!editor) return <div className="rte rte-loading">Loading editor…</div>;
  if (editor.isEditable === disabled) editor.setEditable(!disabled);
  // The box has its own height (the Owner can drag it): the toolbar stays at its top while only the
  // text scrolls, so the formatting buttons are always in reach, in every editor separately.
  return (
    <div className="rte" style={{ height }}>
      <Toolbar editor={editor} disabled={Boolean(disabled)} />
      <div className="rte-body">
        <EditorContent editor={editor} />
      </div>
      <EditorResizeHandle height={height} onResize={setHeight} />
    </div>
  );
}
