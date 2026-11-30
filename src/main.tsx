import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { ToastProvider } from './components/Toaster'
import { consumeApiKeyFromUrl } from './lib/urlApiKey'

// 화면을 그리기 전에 ?apiKey= 를 저장하고 주소에서 지운다
const apiKeyFromUrl = consumeApiKeyFromUrl()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <App apiKeyFromUrl={apiKeyFromUrl} />
    </ToastProvider>
  </StrictMode>,
)
