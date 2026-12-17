import { createRoot } from 'react-dom/client'
import { App } from './App'
import { OverlayApp } from './OverlayApp'
import './styles/tokens.css'
import './styles/global.css'
import './styles/main.css'
import './styles/settings.css'
import './styles/audio-dialog.css'
import './styles/overlay.css'

const container = document.getElementById('root')
if (!container) throw new Error('Root element not found')
const isOverlay = window.location.hash === '#overlay'
createRoot(container).render(isOverlay ? <OverlayApp /> : <App />)
