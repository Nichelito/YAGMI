import { inherited, lookOf, type Look } from './logic'
import { useApp } from './app-context'
import { paint } from './colors'
import { AreaPick, Check, ColorPick } from './ui'

interface Props {
  look: Look & { override: boolean; visionId: string | null; goalId?: string | null; projectId?: string | null }
  onChange: (change: Partial<Look & { override: boolean }>) => void
}
/** Area and colour: shown as locked when they come from a link, with one box to unlock both. */
export function LookFields({ look: x, onChange }: Props) {
  const { data } = useApp(), from = inherited(data, x), seen = lookOf(data, x), area = data.areas.find(a => a.id === seen.areaId)
  const own = <div className="row"><AreaPick value={x.areaId} onPick={areaId => onChange({ areaId })} /><ColorPick value={x.color} onPick={color => onChange({ color })} /></div>
  if (!from) return own
  return (
    <div className="lock">
      {!x.override && <p className="lock-line"><span className="swatch" style={paint(seen.color)} /><span>🔒 <b>{area ? `${area.icon} ${area.name}` : 'No area'}</b> and this colour come from <b>{from.source}</b>.</span></p>}
      <Check on={x.override} onChange={override => onChange(override ? { override, color: x.color || from.color, areaId: x.areaId ?? from.areaId } : { override })}>Unlock to choose my own area and colour</Check>
      {x.override && own}
    </div>
  )
}
