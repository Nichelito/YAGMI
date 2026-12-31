import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { closestCenter, DndContext, DragOverlay, useDraggable, useDroppable } from '@dnd-kit/core'
import { menuName, standardName } from './Menu'
import { MENU, setPrefs, usePrefs, type Menu, type MenuGroup, type Page } from './prefs'
import { useDrag } from './press'
import { Modal, Pick } from './ui'

type Item = Menu['items'][number]
const isGroup = (x: Item): x is MenuGroup => typeof x !== 'string'
/** Takes a page or group out of the menu and puts it back at a place: in a group, or in the bar itself. */
export function moveItem(items: Item[], id: string, group: string | null, at: number): Item[] {
  const whole = items.find(x => isGroup(x) && x.id === id)
  if (whole) {
    if (group) return items
    const from = items.indexOf(whole), rest = items.filter(x => x !== whole)
    rest.splice(from < at ? at - 1 : at, 0, whole)
    return rest
  }
  const page = id as Page, home = items.find((x): x is MenuGroup => isGroup(x) && x.pages.includes(page)) ?? null, from = home ? home.pages.indexOf(page) : items.indexOf(page)
  const place = (home?.id ?? null) === group && from < at ? at - 1 : at
  const put = <T,>(l: T[], x: T) => { const n = [...l]; n.splice(place, 0, x); return n }
  const out = items.filter(x => x !== page).map(x => (isGroup(x) ? { ...x, pages: x.pages.filter(p => p !== page) } : x))
  return group ? out.map(x => (isGroup(x) && x.id === group ? { ...x, pages: put(x.pages, page) } : x)) : put<Item>(out, page)
}

function Gap({ id, off }: { id: string; off: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: off })
  return <div ref={setNodeRef} className="menu-gap" data-over={isOver} />
}
function Grip({ id, name, onKey }: { id: string; name: string; onKey: (by: number) => void }) {
  const { setNodeRef, listeners } = useDraggable({ id })
  const keys = (e: KeyboardEvent) => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); onKey(by) } }
  return <button type="button" ref={setNodeRef} {...listeners} className="menu-grip" aria-label={`Move ${name}: drag it, or use the arrow keys`} title="Drag to move" onKeyDown={keys}>⠿</button>
}

/** Every page and group of the menu, to drag around, rename and hide. */
export function MenuEditor({ close }: { close: () => void }) {
  const { menu } = usePrefs(), sensors = useDrag(), [moving, setMoving] = useState<string | null>(null)
  const put = (c: Partial<Menu>) => setPrefs({ menu: { ...menu, ...c } }), groups = menu.items.filter(isGroup), big = groups.some(g => g.id === moving)
  const step = (id: string, list: string[], group: string | null) => (by: number) => { const i = list.indexOf(id), to = by < 0 ? i - 1 : i + 2; if (to >= 0 && to <= list.length) put({ items: moveItem(menu.items, id, group, to) }) }
  const page = (p: Page, list: string[], group: string | null): ReactNode => {
    const hidden = menu.hidden.includes(p)
    return (
      <div className="menu-row" data-hidden={hidden} data-moving={moving === p}>
        <Grip id={p} name={menuName(p)} onKey={step(p, list, group)} />
        <input className="text" aria-label={`Name of ${standardName(p)}`} value={menu.names[p] ?? ''} placeholder={standardName(p)} maxLength={20} onChange={e => put({ names: { ...menu.names, [p]: e.target.value } })} />
        <Pick label={`Group of ${standardName(p)}`} none="In the bar" value={group} options={groups.map(g => ({ id: g.id, name: g.name || 'Group' }))} onPick={to => to !== group && put({ items: moveItem(menu.items, p, to, to ? groups.find(g => g.id === to)!.pages.length : menu.items.length) })} />
        <button type="button" className="quiet" disabled={p === 'today'} onClick={() => put({ hidden: hidden ? menu.hidden.filter(x => x !== p) : [...menu.hidden, p] })}>{hidden ? 'Show' : 'Hide'}</button>
      </div>
    )
  }
  const names = menu.items.map(x => (isGroup(x) ? x.id : x)), lifted = groups.find(g => g.id === moving)
  return (
    <Modal name="the menu" onClose={close} className="menu-window">
      {() => (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={e => setMoving(String(e.active.id))} onDragCancel={() => setMoving(null)}
          onDragEnd={({ active, over }) => { setMoving(null); if (over) { const [group, at] = String(over.id).split('/'); put({ items: moveItem(menu.items, String(active.id), group || null, Number(at)) }) } }}>
          <div className="section-head"><h2>Menu</h2><button type="button" className="quiet" onClick={close}>Close</button></div>
          <p className="hint">Drag a page into a group, out of it, or to another place. Hiding a page never deletes what is in it.</p>
          <div className="menu-editor" data-dragging={!!moving}>
            <Gap id="/0" off={!moving} />
            {menu.items.map((x, i) => (
              <div key={names[i]}>
                {isGroup(x) ? (
                  <div className="menu-box" data-moving={moving === x.id}>
                    <div className="menu-row"><Grip id={x.id} name={x.name || 'group'} onKey={step(x.id, names, null)} />
                      <input className="text" aria-label="Name of the group" value={x.name} placeholder="Name of the group" maxLength={20} onChange={e => put({ items: menu.items.map(y => (y === x ? { ...x, name: e.target.value } : y)) })} />
                      <button type="button" className="quiet" title="Its pages go back to the bar" onClick={() => put({ items: menu.items.flatMap((y): Item[] => (y === x ? x.pages : [y])) })}>Ungroup</button></div>
                    <Gap id={`${x.id}/0`} off={!moving || big} />
                    {x.pages.map((p, k) => <div key={p}>{page(p, x.pages, x.id)}<Gap id={`${x.id}/${k + 1}`} off={!moving || big} /></div>)}
                    {!x.pages.length && <p className="hint">Empty: drag a page here. It isn’t shown until then.</p>}
                  </div>
                ) : page(x, names, null)}
                <Gap id={`/${i + 1}`} off={!moving} />
              </div>
            ))}
          </div>
          <div className="row ends">
            <button type="button" className="secondary" onClick={() => put({ items: [...menu.items, { id: `g${Date.now().toString(36)}`, name: '', pages: [] }] })}>Add a group</button>
            {JSON.stringify(menu) !== JSON.stringify(MENU) && <button type="button" className="quiet" onClick={() => setPrefs({ menu: MENU })}>Back to the standard menu</button>}
          </div>
          <DragOverlay dropAnimation={null} className="overlay">{moving && <div className="chip lifted-chip">{lifted ? lifted.name || 'Group' : menuName(moving as Page)}</div>}</DragOverlay>
        </DndContext>
      )}
    </Modal>
  )
}
