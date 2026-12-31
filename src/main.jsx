import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './theme.css'
import './platform/preferences'
import {installFormKeys} from './platform/keyboard'
import { installDeviceEvents } from './platform/runtime'
import {lazy,Suspense} from 'react'
import {BootScreen} from './components/Loading'
export const App=lazy(()=>location.pathname==='/home-exercises'?import('./clinic/PatientProgram'):import('./App'))

installDeviceEvents()
const stopFormKeys = installFormKeys()
if(import.meta.hot)import.meta.hot.dispose(stopFormKeys)
createRoot(document.getElementById('root')).render(<StrictMode><Suspense fallback={<BootScreen/>}><App /></Suspense></StrictMode>)
