import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque/wdth.css'
import './style.css'
import { App } from './App'
import { applyMotion } from './feedback'

applyMotion()
// Ask the browser not to evict the data when disk space is short.
void navigator.storage?.persist?.().catch(() => {})
createRoot(document.getElementById('root')!).render(<App />)
