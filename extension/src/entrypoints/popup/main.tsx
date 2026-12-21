import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '~/assets/app.css'
import { initThemeEarly } from '~/lib/theme'

import { PopupApp } from './App'

initThemeEarly()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PopupApp />
  </StrictMode>,
)
