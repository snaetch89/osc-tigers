import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/standard.css'
import './styles.css'
import { App } from './App'
import { StoreProvider } from './store'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div className="scene" aria-hidden="true"><i className="sun" /><i className="sea" /><i className="palm left" /><i className="palm right" /></div>
    <StoreProvider><App /></StoreProvider>
  </StrictMode>,
)
