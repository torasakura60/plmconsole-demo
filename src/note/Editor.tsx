// noteのブロックエディタ（Tiptap）。表はその場で編集できる
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { MouseEvent, useEffect, useRef, useState } from 'react';

type Props = {
  html: string;
  editable: boolean;
  cadFiles: string[];
  onChange: (html: string) => void;
  onCadClick: (file: string) => void;
  toast: (m: string) => void;
};

/** 画像は縮めてから埋め込む（Excelの1セルに収めるため） */
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new window.Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    for (const [w, q] of [[520, 0.72], [420, 0.62], [320, 0.55], [240, 0.5]] as const) {
      const scale = Math.min(1, w / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', q);
      if (data.length < 24000) return data;
    }
    throw new Error('画像が大きすぎます');
  } finally { URL.revokeObjectURL(url); }
}

export default function NoteEditor({ html, editable, cadFiles, onChange, onCadClick, toast }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [cadPick, setCadPick] = useState(false);
  const timer = useRef<number>();
  // エディタは最初の設定を持ち続けるので、最新の onChange を参照で渡す
  const changeRef = useRef(onChange);
  const base = useRef('');
  changeRef.current = onChange;
  const editor = useEditor({
    extensions: [
      StarterKit,
      Table.configure({ resizable: false }), TableRow, TableHeader, TableCell,
      TaskList, TaskItem.configure({ nested: true }),
      Image,
      Link.configure({ openOnClick: false, autolink: true }),
      Placeholder.configure({ placeholder: 'ここに書きます。見出し・箇条書き・チェックリスト・表・画像・CADへのリンクが使えます' }),
    ],
    content: html,
    editable,
    onCreate: ({ editor: e }) => { base.current = e.getHTML(); },
    onUpdate: ({ editor: e }) => {
      // 読み込み直後の整形だけの変更は保存しない
      if (e.getHTML() === base.current) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => changeRef.current(e.getHTML()), 350);
    },
  });
  useEffect(() => { editor?.setEditable(editable); }, [editor, editable]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!editor) return null;
  const btn = (label: string, run: () => void, active = false, title?: string) => (
    <button type="button" className={active ? 'on' : ''} title={title ?? label} aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={run}>{label}</button>
  );
  const c = () => editor.chain().focus();
  const inTable = editor.isActive('table');

  const onClick = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a');
    const href = a?.getAttribute('href') ?? '';
    if (href.startsWith('#cad/')) { e.preventDefault(); onCadClick(decodeURIComponent(href.slice(5))); }
    else if (a && !editable) { e.preventDefault(); window.open(href, '_blank', 'noopener'); }
  };

  return (
    <div className="note-editor">
      {editable && (
        <div className="ed-tools" role="toolbar" aria-label="書式">
          {btn('見出し1', () => c().toggleHeading({ level: 2 }).run(), editor.isActive('heading', { level: 2 }))}
          {btn('見出し2', () => c().toggleHeading({ level: 3 }).run(), editor.isActive('heading', { level: 3 }))}
          {btn('太字', () => c().toggleBold().run(), editor.isActive('bold'))}
          <span className="sep" />
          {btn('・箇条書き', () => c().toggleBulletList().run(), editor.isActive('bulletList'))}
          {btn('1. 番号', () => c().toggleOrderedList().run(), editor.isActive('orderedList'))}
          {btn('☑ チェック', () => c().toggleTaskList().run(), editor.isActive('taskList'))}
          <span className="sep" />
          {btn('表', () => c().insertTable({ rows: 3, cols: 4, withHeaderRow: true }).run(), false, '表を入れる')}
          {inTable && btn('＋行', () => c().addRowAfter().run(), false, '下に行を足す')}
          {inTable && btn('＋列', () => c().addColumnAfter().run(), false, '右に列を足す')}
          {inTable && btn('－行', () => c().deleteRow().run(), false, 'この行を消す')}
          {inTable && btn('－列', () => c().deleteColumn().run(), false, 'この列を消す')}
          <span className="sep" />
          {btn('画像', () => fileRef.current?.click(), false, '画像を入れる')}
          <span className="pop-wrap">
            {btn('CADリンク', () => setCadPick(!cadPick), cadPick, 'CADデータへのリンクを入れる')}
            {cadPick && (
              <span className="pop" role="listbox" aria-label="リンクするCADデータ">
                {cadFiles.length === 0 && <span className="muted small">登録済みのCADデータがありません</span>}
                {cadFiles.map((f) => (
                  <button key={f} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => {
                    c().insertContent([{ type: 'text', text: f, marks: [{ type: 'link', attrs: { href: `#cad/${encodeURIComponent(f)}` } }] }, { type: 'text', text: ' ' }]).run();
                    setCadPick(false);
                  }}>{f}</button>
                ))}
              </span>
            )}
          </span>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f) return;
            try { c().setImage({ src: await shrinkImage(f), alt: f.name }).run(); toast('画像を縮めて入れました'); }
            catch (err) { toast(err instanceof Error ? err.message : String(err)); }
          }} />
        </div>
      )}
      <div className="ed-body" onClick={onClick}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
