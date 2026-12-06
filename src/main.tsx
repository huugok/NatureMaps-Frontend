import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AppProvider } from './context/AppContext'
import { AuthProvider } from './context/AuthContext'
import { plantCache, sponsorCache } from './services/offlineStorage'
import '@fontsource-variable/literata/opsz.css'
import '@fontsource-variable/literata/opsz-italic.css'
import '@fontsource/atkinson-hyperlegible/400.css'
import '@fontsource/atkinson-hyperlegible/700.css'
import './index.css'
import { prepareOfflineApp } from './services/offlineApp'
import { installSimulatedGeolocation } from './services/simulatedLocation'

// Solo con la posición simulada del panel de pruebas del modo aventura (backend local).
installSimulatedGeolocation()

void prepareOfflineApp().catch(() => undefined)

// Caché de sesión: se limpia al abrir la app, así que la primera carga siempre
// consulta a Neon. Las zonas/rutas descargadas viven en otros stores y no se tocan.
void plantCache().clear();
void sponsorCache().clear();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
)
