import { useEffect } from 'react'

// Windows with something unsaved in them, the topmost last. Each can ask whether to throw it away.
const asking: (() => void)[] = []
/** Asks about unsaved changes, if there are any. Then the page has to stay. */
export function mustStay(): boolean {
  asking.at(-1)?.()
  return asking.length > 0
}
/** While `unsaved`, going back asks first, and so does the browser before it closes or reloads the app. */
export function useAskBeforeLeaving(unsaved: boolean, ask: () => void) {
  useEffect(() => {
    if (!unsaved) return
    const stop = (e: BeforeUnloadEvent) => e.preventDefault()
    asking.push(ask)
    addEventListener('beforeunload', stop)
    return () => { asking.splice(asking.indexOf(ask), 1); removeEventListener('beforeunload', stop) }
  }, [unsaved])
}
