import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import { Markdown } from '@tiptap/markdown'
import StarterKit from '@tiptap/starter-kit'
import { PopButton } from './ui'

const PARTS = [
  StarterKit.configure({ heading: { levels: [2, 3] }, codeBlock: false, code: false, underline: false, strike: false, horizontalRule: false, link: { openOnClick: false, defaultProtocol: 'https', protocols: ['http', 'https', 'mailto'] } }),
  TaskList, TaskItem.configure({ nested: true }), Placeholder.configure({ placeholder: 'Write anything' }), Markdown.configure({ markedOptions: { gfm: true, breaks: true } }),
]
/** What is stored: Markdown, with < and & as they were typed wherever that can't be misread. */
const stored = (e: Editor) => (e.isEmpty ? '' : e.getMarkdown().replace(/&gt;/g, '>').replace(/&lt;(?![a-z/!?])/gi, '<').replace(/&amp;(?!#?\w+;)/g, '&').trimEnd())

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
function Tools({ editor: e }: { editor: Editor }) {
  const on = useEditorState({ editor: e, selector: ({ editor: x }) => ({ title: x.isFocused && x.isActive('heading'), bold: x.isFocused && x.isActive('bold'), italic: x.isFocused && x.isActive('italic'), list: x.isFocused && x.isActive('bulletList'), check: x.isFocused && x.isActive('taskList'), link: (x.getAttributes('link').href as string | undefined) ?? '' }) })
  const tool = (name: string, active: boolean, run: () => void, face: ReactNode) => <button type="button" aria-pressed={active} aria-label={name} title={name} onMouseDown={ev => ev.preventDefault()} onClick={run}>{face}</button>
  return (
    <div className="writing-tools" role="toolbar" aria-label="Formatting">
      {tool('Title', on.title, () => e.chain().focus().toggleHeading({ level: 2 }).run(), <b>T</b>)}
      {tool('Bold (Ctrl+B)', on.bold, () => e.chain().focus().toggleBold().run(), <b>B</b>)}
      {tool('Italic (Ctrl+I)', on.italic, () => e.chain().focus().toggleItalic().run(), <i>I</i>)}
      {tool('List', on.list, () => e.chain().focus().toggleBulletList().run(), <Icon d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />)}
      {tool('Checklist', on.check, () => e.chain().focus().toggleTaskList().run(), <Icon d="m3 6.5 1.8 1.8L8 5M3 16.5l1.8 1.8L8 15M12 7h8.5M12 17h8.5" />)}
      <PopButton label="Link" className={on.link ? 'on' : ''} panel="editor-pop" button={<Icon d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />}>{close => <LinkForm editor={e} start={on.link} close={close} />}</PopButton>
    </div>
  )
}
function LinkForm({ editor: e, start, close }: { editor: Editor; start: string; close: () => void }) {
  const [to, setTo] = useState(start), address = /^[a-z]+:/i.test(to.trim()) ? to.trim() : `https://${to.trim()}`
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    ev.stopPropagation()
    if (!/^(https?:\/\/[^\s]+\.[^\s]+|mailto:\S+)$/i.test(address)) return
    const chain = e.chain().focus()
    if (start) chain.extendMarkRange('link').setLink({ href: address }).run()
    else if (e.state.selection.empty) chain.insertContent({ type: 'text', text: to.trim(), marks: [{ type: 'link', attrs: { href: address } }] }).run()
    else chain.setLink({ href: address }).run()
    close()
  }
  return (
    <form className="link-form" onSubmit={submit}>
      <input className="text" autoFocus data-autofocus aria-label="Address" placeholder="example.org" value={to} onChange={ev => setTo(ev.target.value)} />
      <div className="row"><button className="primary">{start ? 'Change' : 'Add link'}</button>{start && <><a className="secondary" href={start} target="_blank" rel="noreferrer" onClick={close}>Open</a><button type="button" className="quiet" onClick={() => { e.chain().focus().extendMarkRange('link').unsetLink().run(); close() }}>Remove</button></>}</div>
    </form>
  )
}

/** Title and text, like one piece of writing: Enter goes on in the text, and Backspace at its start goes back up. */
export default function Writing({ text, onChange, onBlur, onSave, readOnly = false, focus = text ? undefined : 'title' }: { text: string; onChange: (text: string) => void; onBlur?: () => void; onSave?: () => void; readOnly?: boolean; focus?: 'title' | 'text' }) {
  const [start] = useState(() => { const at = text.indexOf('\n'); return at < 0 ? { title: text, body: '' } : { title: text.slice(0, at), body: text.slice(at + 1) } })
  const [title, setTitle] = useState(start.title), top = useRef<HTMLTextAreaElement>(null), now = useRef(start), caret = useRef<number | null>(null), heard = useRef({ onChange, onBlur, onSave })
  heard.current = { onChange, onBlur, onSave }
  const tell = (c: Partial<typeof start>) => { now.current = { ...now.current, ...c }; if (c.title !== undefined) setTitle(c.title); const { title: t, body } = now.current; heard.current.onChange(body ? `${t}\n${body}` : t) }
  const up = (at: number) => { caret.current = at; top.current!.focus(); top.current!.setSelectionRange(at, at) }
  // Right away, so that what is typed next already goes there.
  const down = () => { editor.commands.setTextSelection(1); editor.view.focus() }
  const editor = useEditor({
    extensions: PARTS, content: start.body, contentType: 'markdown', editable: !readOnly, immediatelyRender: true,
    editorProps: {
      attributes: { class: 'note-body', 'aria-label': 'Note', role: 'textbox', 'aria-multiline': 'true' },
      handleClick: (_, __, e) => { const a = (e.target as Element).closest('a'); if (a && (e.ctrlKey || e.metaKey || readOnly)) { window.open((a as HTMLAnchorElement).href, '_blank', 'noreferrer'); return true } return false },
      handleKeyDown(view, e) {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && heard.current.onSave) { heard.current.onSave(); return true }
        const { empty, $from } = view.state.selection, first = $from.index(0) === 0 && $from.depth === 1
        if (!empty || !first) return false
        if (e.key === 'ArrowUp' && view.endOfTextblock('up')) { up(now.current.title.length); return true }
        if (e.key !== 'Backspace' || $from.parentOffset || $from.parent.type.name !== 'paragraph') return false
        // The first line of the text joins the title.
        const line = $from.parent.textContent, at = now.current.title.length
        view.dispatch(view.state.doc.childCount > 1 ? view.state.tr.delete(0, $from.parent.nodeSize) : view.state.tr.delete(1, 1 + $from.parent.content.size))
        tell({ title: now.current.title + line })
        up(at)
        return true
      },
    },
    onUpdate: ({ editor: e }) => tell({ body: stored(e) }),
    onBlur: () => heard.current.onBlur?.(),
  })
  useLayoutEffect(() => { if (caret.current !== null) { top.current!.setSelectionRange(caret.current, caret.current); caret.current = null } }, [title])
  useEffect(() => { if (focus === 'title') top.current!.focus(); else if (focus) { editor.commands.setTextSelection(editor.state.doc.content.size); editor.view.focus() } }, [])
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const { selectionStart: a, selectionEnd: b } = e.currentTarget
    if (e.key === 'Enter') {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) return onSave?.()
      const rest = title.slice(b)
      if (rest) editor.commands.insertContentAt(0, { type: 'paragraph', content: [{ type: 'text', text: rest }] })
      if (rest || a !== b) tell({ title: title.slice(0, a) })
      down()
    } else if (e.key === 'ArrowDown' && b === title.length) { e.preventDefault(); down() }
  }
  return (
    <div className="writing">
      {!readOnly && <Tools editor={editor} />}
      <textarea ref={top} className="note-title" rows={1} aria-label="Title" placeholder="Title" readOnly={readOnly} value={title} onKeyDown={onKeyDown} onBlur={onBlur} onChange={e => tell({ title: e.target.value.replace(/\n/g, ' ') })}
        onPaste={e => {
          // Several lines at once: the first is the title, the others go to the text.
          const all = e.clipboardData.getData('text/plain').replace(/\r/g, ''), at = all.indexOf('\n')
          if (at < 0) return
          e.preventDefault()
          const { selectionStart: a, selectionEnd: b } = e.currentTarget
          tell({ title: title.slice(0, a) + all.slice(0, at) + title.slice(b) })
          editor.commands.insertContentAt(0, all.slice(at + 1), { contentType: 'markdown' })
          editor.view.focus()
        }} />
      <EditorContent editor={editor} className="note-paper" />
    </div>
  )
}
