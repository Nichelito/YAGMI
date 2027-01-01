import { useState, type FormEvent, type ReactNode } from 'react'
import { DndContext, DragOverlay, pointerWithin, useDraggable, useDroppable } from '@dnd-kit/core'
import { conditions, fieldName, filterFields, groupChange, grouped, groupFields, matches, sorted, sortFields, valuesOf, type Condition, type Items, type ListKind, type Query, type SavedView } from './logic'
import { useApp } from './app-context'
import { useDrag } from './press'
import { getPrefs, setPrefs, usePrefs, type ListPrefs } from './prefs'
import { Chevron, count, Finished, Pick, PickMany, PopButton } from './ui'

/** How a list is filtered, sorted and grouped right now. */
export function useList(kind: ListKind) {
  const l = usePrefs().lists[kind]
  const put = (c: Partial<ListPrefs>) => { const { lists } = getPrefs(); setPrefs({ lists: { ...lists, [kind]: { ...lists[kind], ...c } } }) }
  const set = (c: Partial<Query>) => { const query = { ...l.query, ...c }; put({ query, ...(!l.view && { all: { ...query, where: [] } }) }) }
  return { ...l, put, set }
}
/** What passes the filter, in order. */
export function useListed<K extends ListKind>(kind: K, items: Items[K][]): Items[K][] {
  const { data, today } = useApp(), { query } = usePrefs().lists[kind]
  return sorted(kind, items.filter(x => matches(kind, x, query, data, today)), query.sort, data, today)
}

function FilterEditor({ kind }: { kind: ListKind }) {
  const { data, today } = useApp(), { query, set } = useList(kind), fields = filterFields(kind)
  const where = query.where.length ? query.where : [[]]
  const blank = (): Condition => ({ field: fields[0].id, not: false, values: [] })
  const save = (next: Condition[][]) => set({ where: next.filter((g, i) => g.length || i === 0) })
  const change = (g: number, c: number, to: Partial<Condition> | null) => save(where.map((x, i) => (i !== g ? x : to ? x.map((y, k) => (k === c ? { ...y, ...to } : y)) : x.filter((_, k) => k !== c))))
  return (
    <div className="filter-editor">
      {where.map((g, i) => (
        <section key={i}>
          {i > 0 && <p className="or">or where</p>}
          {g.map((c, k) => (
            <div key={k} className="rule">
              <span className="hint">{k ? 'and' : i ? '' : 'Where'}</span>
              <Pick label="Field" action none="Field" value={c.field} options={fields} onPick={field => field && change(i, k, { field, values: [] })} />
              <button type="button" className="toggle" title="Switch between is and is not" onClick={() => change(i, k, { not: !c.not })}>{c.not ? 'is not' : 'is'}</button>
              <PickMany label={fieldName(kind, c.field)} none="Choose…" value={c.values} options={valuesOf(kind, c.field, data, today, c.values)} onPick={values => change(i, k, { values })} />
              <button type="button" className="quiet" aria-label="Remove this rule" onClick={() => change(i, k, null)}>✕</button>
            </div>
          ))}
          <button type="button" className="quiet" onClick={() => save(where.map((x, j) => (j === i ? [...x, blank()] : x)))}>{g.length ? '+ and' : '+ Add a rule'}</button>
        </section>
      ))}
      {where[0].length > 0 && <div className="row ends"><button type="button" className="quiet" onClick={() => save([...where, [blank()]])}>+ or where</button><button type="button" className="quiet" onClick={() => set({ where: [] })}>Clear</button></div>}
    </div>
  )
}
function SortEditor({ kind }: { kind: ListKind }) {
  const { query: { sort }, set } = useList(kind), fields = sortFields(kind), left = fields.filter(f => !sort.some(o => o.field === f.id))
  return (
    <div className="filter-editor">
      {sort.map((o, i) => (
        <div key={o.field} className="rule">
          <span className="hint">{i ? 'then' : 'By'}</span>
          <Pick label="Sort by" action none="Field" value={o.field} options={[...fields.filter(f => f.id === o.field), ...left]} onPick={field => field && set({ sort: sort.map((x, k) => (k === i ? { field, down: false } : x)) })} />
          <button type="button" className="toggle" aria-label={o.down ? 'Last to first' : 'First to last'} title="Turn the order around" onClick={() => set({ sort: sort.map((x, k) => (k === i ? { ...x, down: !x.down } : x)) })}>{o.down ? '↑' : '↓'}</button>
          <button type="button" className="quiet" aria-label={`Don’t sort by ${fieldName(kind, o.field)}`} onClick={() => set({ sort: sort.filter((_, k) => k !== i) })}>✕</button>
        </div>
      ))}
      {left.length > 0 && <Pick label="Add another" action none={sort.length ? '+ Then by' : '+ Sort by'} value={null} options={left} onPick={field => field && set({ sort: [...sort, { field, down: false }] })} />}
    </div>
  )
}
function NameForm({ start, button, onSave }: { start: string; button: string; onSave: (name: string) => void }) {
  const [name, setName] = useState(start)
  const submit = (e: FormEvent) => { e.preventDefault(); if (name.trim()) onSave(name.trim()) }
  return <form className="row name-form" onSubmit={submit}><input className="text" data-autofocus autoFocus aria-label="Name of the view" placeholder="Name" value={name} maxLength={30} onChange={e => setName(e.target.value)} /><button className="primary">{button}</button></form>
}
function Views({ kind, close }: { kind: ListKind; close: () => void }) {
  const { notify } = useApp(), { view, views, all, put } = useList(kind), [naming, setNaming] = useState<string | null>(null)
  const show = (v: SavedView | null) => { put({ view: v?.id ?? null, query: v ? { where: v.where, sort: v.sort, group: v.group } : all }); close() }
  const remove = (v: SavedView) => {
    put({ views: views.filter(x => x.id !== v.id), ...(view === v.id && { view: null, query: all }) })
    close()
    notify({ text: `Deleted the view “${v.name}”`, undo: () => put({ views }) })
  }
  return (
    <>
      <div className="view-row"><button type="button" aria-pressed={!view} onClick={() => show(null)}>All</button></div>
      {views.map(v => naming === v.id ? <NameForm key={v.id} start={v.name} button="Rename" onSave={name => { put({ views: views.map(x => (x.id === v.id ? { ...x, name } : x)) }); setNaming(null) }} /> : (
        <div key={v.id} className="view-row">
          <button type="button" aria-pressed={view === v.id} onClick={() => show(v)}>{v.name}</button>
          <button type="button" className="mini" aria-label={`Rename ${v.name}`} title="Rename" onClick={() => setNaming(v.id)}>✎</button>
          <button type="button" className="mini danger-quiet" aria-label={`Delete ${v.name}`} title="Delete" onClick={() => remove(v)}>✕</button>
        </div>
      ))}
    </>
  )
}
/** View, filter, sort and group: the same on every list. */
export function ListBar({ kind, children }: { kind: ListKind; children?: ReactNode }) {
  const { view, views, query, put, set } = useList(kind), now = views.find(v => v.id === view), n = conditions(query)
  const same = (v: Query) => JSON.stringify([v.where, v.sort, v.group]) === JSON.stringify([query.where, query.sort, query.group]), changed = now ? !same(now) : n > 0
  const add = (name: string) => { const v = { ...query, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name }; put({ views: [...views, v], view: v.id }) }
  return (
    <div className="filter-bar">
      <div className="filters" role="group" aria-label="What to show">
        <PopButton label="Views" className="pick chosen view-pick" panel="list views-pop" button={<><span>{now?.name ?? 'All'}</span><Chevron /></>}>{close => <Views kind={kind} close={close} />}</PopButton>
        <PopButton label="Filter" className={`pick ${n ? 'chosen on' : ''}`} panel="editor-pop" button={<><span>Filter{n > 0 && ` (${n})`}</span><Chevron /></>}>{() => <FilterEditor kind={kind} />}</PopButton>
        <PopButton label="Sort by" className="pick" panel="editor-pop" button={<><span>Sort by <b>{query.sort.map(o => fieldName(kind, o.field)).join(', then ') || 'nothing'}</b></span><Chevron /></>}>{() => <SortEditor kind={kind} />}</PopButton>
        <PopButton label="Group by" className="pick" panel="list" button={<><span>Group by <b>{(query.group && fieldName(kind, query.group)) || 'nothing'}</b></span><Chevron /></>}>
          {close => [{ id: '', name: 'Nothing' }, ...groupFields(kind)].map(f => <button type="button" key={f.id} aria-pressed={(query.group ?? '') === f.id} onClick={() => { set({ group: f.id || null }); close() }}>{f.name}</button>)}
        </PopButton>
        {changed && now && <button className="quiet" onClick={() => put({ views: views.map(v => (v.id === now.id ? { ...v, ...query } : v)) })}>Save to “{now.name}”</button>}
        {changed && <PopButton label="Save as a view" className="quiet" panel="editor-pop" button={now ? 'Save as new' : 'Save as a view'}>{close => <NameForm start="" button="Save" onSave={name => { add(name); close() }} />}</PopButton>}
      </div>
      {children && <div className="filters">{children}</div>}
    </div>
  )
}

function Drag({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id, data: { name } })
  return <div ref={setNodeRef} {...listeners} className="drag" data-dragging={isDragging}>{children}</div>
}
function Drop({ id, active, children }: { id: string; active: boolean; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !active })
  return <section ref={setNodeRef} className="list-group-box" data-takes={active} data-over={isOver}>{children}</section>
}
/** A list in its groups. Dragging something to another group changes what that group stands for. Completed things rest in a closed part at the end. */
export function Grouped<K extends 'tasks' | 'projects' | 'goals'>({ kind, items, done, className, nameOf, render, onChange }: {
  kind: K; items: Items[K][]; done: Items[K][]; className: string; nameOf: (x: Items[K]) => string; render: (x: Items[K]) => ReactNode; onChange: (x: Items[K], change: Partial<Items[K]>) => void
}) {
  const { data, today } = useApp(), by = usePrefs().lists[kind].query.group, sensors = useDrag(), [moving, setMoving] = useState<Items[K] | null>(null)
  const groups = grouped(kind, items, by, data, today), home = moving && groups.find(g => g.items.includes(moving))?.id
  const takes = (id: string) => !!moving && !!by && id !== home && !!groupChange(kind, moving, by, id, data, today)
  const cells = (list: Items[K][], drag: boolean) => <div className={className}>{list.map(x => <div key={x.id} className="cell-box">{drag ? <Drag id={x.id} name={nameOf(x)}>{render(x)}</Drag> : render(x)}</div>)}</div>
  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={e => setMoving(items.find(x => x.id === e.active.id) ?? null)} onDragCancel={() => setMoving(null)}
      onDragEnd={({ over }) => { const change = moving && by && over && over.id !== home ? groupChange(kind, moving, by, String(over.id), data, today) : null; if (moving && change) onChange(moving, change); setMoving(null) }}>
      {groups.map(g => (g.items.length > 0 || takes(g.id)) && (
        <Drop key={g.id} id={g.id} active={takes(g.id)}>
          {g.name && <h2 className="group-name" data-late={by === 'due' && g.id === 'overdue'}>{g.icon} {g.name} <span>{g.items.length}</span></h2>}
          {g.items.length ? cells(g.items, !!by) : <p className="drop-here">Drop it here</p>}
        </Drop>
      ))}
      {done.length > 0 && <Finished label={<>Completed <span>{count(done.length, kind.slice(0, -1))}</span></>} items={done}>{shown => cells(shown, false)}</Finished>}
      <DragOverlay dropAnimation={null} className="overlay">{moving && <div className="chip lifted-chip">{nameOf(moving)}</div>}</DragOverlay>
    </DndContext>
  )
}
