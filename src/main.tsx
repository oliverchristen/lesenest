// First: the installed app's start page is settled before anything reads the address.
import './navigation/launch'
// Early, so the browser's install offer is kept for the card that asks at a good moment.
import './pwa/install'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts ship with the app, so no request goes to a font CDN.
import '@fontsource/fredoka/latin-500.css'
import '@fontsource/fredoka/latin-600.css'
import '@fontsource/fredoka/latin-700.css'
import '@fontsource/nunito/latin-400.css'
import '@fontsource/nunito/latin-600.css'
import '@fontsource/nunito/latin-700.css'
import './i18n'
import './index.css'
import App from './App'
import { watchVersion } from './pwa/newVersion'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Installed as an app (home screen), Lesenest opens from the device and also works offline.
// Not in the single-file build, which opens from disk, nor during development.
if (import.meta.env.PROD && import.meta.env.MODE !== 'single' && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* the app works without it */ })
  })
}

// The single-file build has no version.txt to compare with.
if (import.meta.env.PROD && import.meta.env.MODE !== 'single') watchVersion()
