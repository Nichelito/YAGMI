import { useState } from 'react'

const ICONS = ['💪', '🏃', '🧘', '🚶', '🚴', '🏊', '🥗', '💧', '😴', '💊', '🦷', '🚿', '🧠', '📖', '✍️', '🎓', '🗣️', '💻', '💼', '📈', '💰', '📧', '🧹', '🛠️',
  '❤️', '👨‍👩‍👧', '👋', '📞', '🎁', '🐶', '🎸', '🎨', '🎮', '🎬', '📷', '🍳', '🌱', '🌍', '☀️', '🌙', '🙏', '🕯️', '🚭', '📵', '⭐', '🎯', '🔥', '🎈']

/** The last emoji typed, so a new one replaces the old one. */
function lastEmoji(text: string): string {
  const parts = [...new Intl.Segmenter().segment(text.trim())].map(s => s.segment)
  return parts.filter(p => /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(p)).at(-1) ?? ''
}

export function IconPicker({ value, onPick, label, optional = false }: { value: string; onPick: (icon: string) => void; label: string; optional?: boolean }) {
  const [open, setOpen] = useState(false)
  const pick = (icon: string) => { onPick(icon); setOpen(false) }
  return (
    <div className="icon-picker" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <button type="button" className="icon-button" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        {value || <span className="no-icon">+</span>}
      </button>
      {open && (
        <div className="icon-panel" tabIndex={-1}>
          <div className="icon-grid">
            {ICONS.map(i => <button type="button" key={i} aria-pressed={i === value} onClick={() => pick(i)}>{i}</button>)}
          </div>
          <div className="icon-own">
            <input className="text" aria-label="Type or paste any emoji" placeholder="Or paste any emoji" value=""
              onChange={e => { const i = lastEmoji(e.target.value); if (i) pick(i) }} />
            {optional && value && <button type="button" className="quiet" onClick={() => pick('')}>No icon</button>}
          </div>
        </div>
      )}
    </div>
  )
}
