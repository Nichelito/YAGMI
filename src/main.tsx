import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque/wdth.css'
import './style.css'
import './prefs'
import { App } from './App'
import { Boundary } from './Boundary'
import { desk } from './desktop'
import { loadVault } from './vault'
import { VaultStart } from './VaultStart'

// Ask the browser not to evict the data when disk space is short.
void navigator.storage?.persist?.().catch(() => {})
const root = createRoot(document.getElementById('root')!), show = () => root.render(<Boundary><App /></Boundary>)
// The Linux app first needs a vault, and what is in it.
if (!desk) show()
else {
  const choose = (failed = false) => root.render(<VaultStart failed={failed} />)
  if (desk.vault) void loadVault().then(show, () => choose(true))
  else choose()
}
