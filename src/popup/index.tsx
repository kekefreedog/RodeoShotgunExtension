import React from 'react'
import ReactDOM from 'react-dom/client'

import App from './component.jsx'
import { ImportView } from './ViewLibrary'

const pluginTagId = 'extension-root'
const component = document.getElementById(pluginTagId)!
const importing = /^#import(?:=\d+)?$/.test(location.hash)
document.body.classList.toggle('importing', importing)
ReactDOM.createRoot(component).render(
  <React.StrictMode>
    {importing ? <ImportView /> : <App />}
  </React.StrictMode>
)
