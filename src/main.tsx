import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/standard.css'
import './styles.css'
import { App } from './App'
import { StoreProvider } from './store'
import { Scene } from './theme'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Scene />
    <StoreProvider><App /></StoreProvider>
  </StrictMode>,
)
