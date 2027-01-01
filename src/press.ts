import { useRef, type MouseEvent, type TouchEvent } from 'react'
import { MouseSensor, TouchSensor, useSensor, useSensors, type MouseSensorOptions, type TouchSensorOptions } from '@dnd-kit/core'
import type { MouseEvent as Down, TouchEvent as Touch } from 'react'
import { tap } from './feedback'

const HOLD = 420
/**
 * The same everywhere: a press opens, a right-click edits. On a phone, holding and letting go edits, and holding and
 * moving drags. A right-click acts when the button is let go: on Linux it is reported as the button goes down, and
 * letting go would close what just opened.
 */
export function usePress(open: (el: HTMLElement) => void, change: (el: HTMLElement) => void) {
  const edit = (el: HTMLElement) => { tap('edit'); change(el) }
  const touch = useRef<{ at: number; x: number; y: number; moved: boolean } | null>(null), held = useRef(false)
  return {
    onClick: (e: MouseEvent<HTMLElement>) => { if (held.current) held.current = false; else open(e.currentTarget) },
    onContextMenu: (e: MouseEvent<HTMLElement>) => {
      e.preventDefault()
      e.stopPropagation()
      const el = e.currentTarget
      if (touch.current) return
      if (e.buttons) addEventListener('pointerup', () => setTimeout(() => edit(el)), { once: true })
      else edit(el)
    },
    onTouchStart: (e: TouchEvent<HTMLElement>) => { const p = e.touches[0]; held.current = false; touch.current = { at: Date.now(), x: p.clientX, y: p.clientY, moved: false } },
    onTouchMove: (e: TouchEvent<HTMLElement>) => { const p = e.touches[0], t = touch.current; if (t && Math.hypot(p.clientX - t.x, p.clientY - t.y) > 9) t.moved = true },
    onTouchEnd: (e: TouchEvent<HTMLElement>) => {
      const t = touch.current, el = e.currentTarget
      if (t && !t.moved && Date.now() - t.at > HOLD) { e.preventDefault(); held.current = true; setTimeout(() => { held.current = false }, 400); edit(el) }
      setTimeout(() => { touch.current = null }, 60)
    },
  }
}

// Typing, ticking and what happens inside a panel never starts a drag.
const loose = (el: EventTarget | null) => !(el as Element | null)?.closest('input, textarea, .pop')
/** Picking something up and letting it go can be heard. */
const heard = <P extends ConstructorParameters<typeof MouseSensor>[0] | ConstructorParameters<typeof TouchSensor>[0]>(p: P): P => ({ ...p, onStart: at => { tap('grab'); p.onStart(at) }, onEnd: () => { tap('drop'); p.onEnd() } })
class Mouse extends MouseSensor {
  constructor(p: ConstructorParameters<typeof MouseSensor>[0]) { super(heard(p)) }
  static activators = [{ eventName: 'onMouseDown' as const, handler: ({ nativeEvent: e }: Down, _: MouseSensorOptions) => e.button === 0 && loose(e.target) }]
}
class Finger extends TouchSensor {
  constructor(p: ConstructorParameters<typeof TouchSensor>[0]) { super(heard(p)) }
  static activators = [{ eventName: 'onTouchStart' as const, handler: ({ nativeEvent: e }: Touch, _: TouchSensorOptions) => e.touches.length === 1 && loose(e.target) }]
}
export const useDrag = () => useSensors(useSensor(Mouse, { activationConstraint: { distance: 6 } }), useSensor(Finger, { activationConstraint: { delay: 220, tolerance: 8 } }))
