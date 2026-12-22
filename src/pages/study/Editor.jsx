import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import {
  Bold,
  Italic,
  Underline,
  Heading2,
  Pilcrow,
  List,
  ListOrdered,
  ListChecks,
  Code,
  Link2,
  Table,
  ImagePlus,
  Sigma,
  Undo2,
  Redo2,
} from 'lucide-react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { useState } from 'react';

// Block remote image loads even from pasted HTML or a directly modified JSON record.
const LocalImage = Image.extend({
  renderHTML({ node }) {
    const src = node.attrs.src;
    return /^data:image\/(png|jpeg|webp);base64,[A-Za-z\d+/=]+$/.test(src)
      ? ['img', { src, alt: node.attrs.alt || '' }]
      : ['span', {}, 'Unsupported image'];
  },
}).configure({ allowBase64: true });
export default function Editor({ initial, change, select, report }) {
  const [, refresh] = useState(0);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: false } }),
      TaskList,
      TaskItem,
      TableKit,
      LocalImage,
    ],
    content: initial,
    editorProps: {
      attributes: { 'aria-label': 'Note content', role: 'textbox', 'aria-multiline': 'true' },
      handlePaste: (_, event) => {
        if (event.clipboardData.files.length) {
          report('Use Insert image to add a local image.');
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => change({ editor: e.getJSON() }),
    onSelectionUpdate: ({ editor: e }) => {
      const { from, to } = e.state.selection;
      select(e.state.doc.textBetween(from, to, '\n'));
      refresh((n) => n + 1);
    },
  });
  if (!editor) return null;
  const action = (title, Icon, cmd, active) => (
    <button
      key={title}
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active ? editor.isActive(active) : undefined}
      onClick={() => cmd(editor.chain().focus())?.run()}
    >
      <Icon size={17} />
    </button>
  );
  return (
    <>
      <div className="study-tools">
        {action('Undo', Undo2, (c) => c.undo())}
        {action('Redo', Redo2, (c) => c.redo())}
        {action('Heading', Heading2, (c) => c.toggleHeading({ level: 2 }), 'heading')}
        {action('Paragraph', Pilcrow, (c) => c.setParagraph(), 'paragraph')}
        {action('Bold', Bold, (c) => c.toggleBold(), 'bold')}
        {action('Italic', Italic, (c) => c.toggleItalic(), 'italic')}
        {action('Underline', Underline, (c) => c.toggleUnderline(), 'underline')}
        {action('Bullets', List, (c) => c.toggleBulletList(), 'bulletList')}
        {action('Numbered list', ListOrdered, (c) => c.toggleOrderedList(), 'orderedList')}
        {action('Checklist', ListChecks, (c) => c.toggleTaskList(), 'taskList')}
        {action('Code block', Code, (c) => c.toggleCodeBlock(), 'codeBlock')}
        {action(
          'Link',
          Link2,
          (c) => {
            const href = prompt(
              'Enter a full https:// link or clear to remove',
              editor.getAttributes('link').href || 'https://',
            );
            if (href === null) return;
            if (!href) return c.unsetLink();
            if (!/^https?:\/\/\S+$/i.test(href)) {
              report('Enter a full web address.');
              return;
            }
            return editor.state.selection.empty
              ? c.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
              : c.setLink({ href });
          },
          'link',
        )}
        {action('Insert table', Table, (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }))}
        {editor.isActive('table') && (
          <>
            {[
              ['Row', 'addRowAfter'],
              ['Column', 'addColumnAfter'],
              ['Remove table', 'deleteTable'],
            ].map(([title, key]) => (
              <button key={key} onClick={() => editor.chain().focus()[key]().run()}>
                {title}
              </button>
            ))}
          </>
        )}
        {action('Insert equation', Sigma, (c) => {
          const formula = prompt('Enter a LaTeX formula');
          if (!formula) return;
          try {
            katex.renderToString(formula, { trust: false, maxExpand: 200 });
            return c.insertContent({ type: 'text', text: '$' + formula + '$' });
          } catch {
            report('Check the LaTeX expression.');
          }
        })}
        <label title="Insert image" className="study-file">
          <ImagePlus size={17} />
          <input
            aria-label="Insert image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files[0];
              e.target.value = '';
              if (!file) return;
              if (file.size > 1000000) {
                report('Choose an image under 1 MB.');
                return;
              }
              const reader = new FileReader();
              reader.onload = () =>
                editor.chain().focus().setImage({ src: reader.result, alt: file.name }).run();
              reader.readAsDataURL(file);
            }}
          />
        </label>
      </div>
      <EditorContent editor={editor} />
      {editor
        .getText()
        .match(/\$[^$\n]{1,500}\$/g)
        ?.map((m, i) => (
          <div
            key={i}
            className="study-equation"
            dangerouslySetInnerHTML={{
              __html: katex.renderToString(m.slice(1, -1), {
                throwOnError: false,
                trust: false,
                maxExpand: 200,
                maxSize: 10,
              }),
            }}
          />
        ))}
    </>
  );
}
