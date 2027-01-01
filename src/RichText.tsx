import { Fragment, type ReactNode } from 'react'

/** **Bold** and _italic_, in the texts of the journal's templates. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*.+?\*\*|(?<!\w)_.+?_(?!\w))/g).filter(Boolean).map((part, i) =>
    part.startsWith('**') && part.length > 4 ? <strong key={i}>{inline(part.slice(2, -2))}</strong> : part.startsWith('_') && part.endsWith('_') && part.length > 2 ? <em key={i}>{inline(part.slice(1, -1))}</em> : <Fragment key={i}>{part}</Fragment>)
}
/** A small text with paragraphs and "- " lists. */
export function RichText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={`rich ${className}`}>
      {text.split(/\n{2,}/).map((block, i) => {
        const lines = block.split('\n').filter(l => l.trim())
        if (lines.length && lines.every(l => l.startsWith('- '))) return <ul key={i}>{lines.map((l, k) => <li key={k}>{inline(l.slice(2))}</li>)}</ul>
        return <p key={i}>{lines.map((l, k) => <Fragment key={k}>{k > 0 && <br />}{inline(l)}</Fragment>)}</p>
      })}
    </div>
  )
}
