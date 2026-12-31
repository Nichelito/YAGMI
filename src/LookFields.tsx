import type { Look } from './logic'
import { inherited, lookOf } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { EmojiPicker } from './EmojiPicker'
import { AreaPick, Check, ColorPick } from './ui'

interface Props {
  look: Look & { override: boolean; visionId: string | null; goalId?: string | null; projectId?: string | null }
  onChange: (change: Partial<Look & { override: boolean }>) => void
  /** Can it have a colour of its own without being linked? Goals can, since others take theirs from them. */
  ownColor?: boolean
}
/** Emoji, area and colour: shown as locked when they come from a link, with one box to unlock all three. */
export function LookFields({ look: x, onChange, ownColor = false }: Props) {
  const { data } = useApp(), from = inherited(data, x), seen = lookOf(data, x), area = data.areas.find(a => a.id === seen.areaId)
  const own = (
    <div className="row">
      <EmojiPicker value={x.icon} onPick={icon => onChange({ icon })} label="Emoji" optional />
      <AreaPick value={x.areaId} onPick={areaId => onChange({ areaId })} />
      {(ownColor || from) && <ColorPick value={x.color} onPick={color => onChange({ color })} />}
    </div>
  )
  if (!from) return own
  return (
    <div className="lock">
      {!x.override && (
        <p className="lock-line"><span className="swatch" style={paint(seen.color)}>{seen.icon}</span>
          <span>🔒 Look taken from <b>{from.source}</b>. Counts for <b>{area ? `${area.icon} ${area.name}` : 'no area'}</b>.</span></p>
      )}
      <Check on={x.override} onChange={override => onChange(override ? { override, icon: x.icon || from.icon, color: x.color || from.color, areaId: x.areaId ?? from.areaId } : { override })}>Unlock to choose my own emoji, area and colour</Check>
      {x.override && own}
    </div>
  )
}
