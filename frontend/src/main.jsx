import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Sürüm etiketi artık App içinden gösterilir: ana ekranda SiteRozeti'nin
// (bayrak + alan adı + sürüm) içinde, oyun ekranında SurumRozeti olarak.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
