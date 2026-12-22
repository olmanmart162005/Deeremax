import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import './index.css'
import './styles/design-system.css'
import './styles/liquid-glass.css'
import './styles/refinado.css'
import App from './App.tsx'
import { AvisoActualizacion } from './components/AvisoActualizacion'
import { inicializarTema } from './lib/tema'

inicializarTema()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* Respeta prefers-reduced-motion en todas las animaciones de framer-motion */}
      <MotionConfig reducedMotion="user">
        <App />
        <AvisoActualizacion />
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
)
