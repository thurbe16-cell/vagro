import { createRoot } from 'react-dom/client'
import './estilo.css'
import { aplicaTema, temaSalvo } from './lib/contexto'
import { App } from './App'
aplicaTema(temaSalvo())
createRoot(document.getElementById('app')!).render(<App />)
