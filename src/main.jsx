import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './theme.css'
import './platform/preferences'
import { installDeviceEvents } from './platform/runtime'
import App from './App.jsx'

installDeviceEvents()
createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
