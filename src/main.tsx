import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque/wdth.css'
import './style.css'
import './prefs'
import { App } from './App'

// Ask the browser not to evict the data when disk space is short.
void navigator.storage?.persist?.().catch(() => {})
createRoot(document.getElementById('root')!).render(<App />)
