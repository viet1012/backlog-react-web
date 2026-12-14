import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted Inter (variable weight, all subsets incl. Vietnamese; the
// browser only downloads the subsets a page actually uses)
import '@fontsource-variable/inter'
import './index.css'
import App from './App.tsx'
import { I18nProvider } from './i18n/I18nProvider'
import { preloadRoute } from './pages/lazyPages'
import { consumeSsoTicketFromUrl, getDefaultAuthRoute, hasToken, SSO_PARAM } from './services/authService'
import { consumeSsoError, redirectToDashboardSso } from './services/ssoRedirect'
import { startWebVitals } from './utils/webVitals'

// Đo hiệu năng: chỉ khi dev hoặc ?vitals=1 (xem utils/webVitals.ts); tắt thì không làm gì
startWebVitals()

// F5 / mở thẳng link: tải ngay chunk của trang đang mở (trang chủ: cả three.js + font)
// song song với lúc React khởi động, thay vì tải tuần tự chunk trang -> chunk 3D -> font.
// Vào gốc "/" (mở project) thì sẽ bị chuyển sang trang mặc định (thường là /user-home): tải trang đó
const bootPath = window.location.pathname.replace(/(.)\/+$/, '$1')
preloadRoute(bootPath === '/' ? getDefaultAuthRoute() : bootPath)

// Pages are separate chunks: after a redeploy, a tab opened earlier asks for
// chunk names that no longer exist. Reload to pick up the new build, at most
// once per 10s so a server that is really down does not loop.
window.addEventListener('vite:preloadError', (event) => {
  try {
    const lastReload = Number(sessionStorage.getItem('chunkReloadAt') ?? 0)
    if (Date.now() - lastReload < 10_000) return
    sessionStorage.setItem('chunkReloadAt', String(Date.now()))
  } catch {
    return
  }

  event.preventDefault()
  window.location.reload()
})

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <I18nProvider>
        <App />
      </I18nProvider>
    </StrictMode>,
  )
}

// Mở từ IT PRO Dashboard (?sso_ticket=…): đổi ticket lấy token trước, rồi mới render.
// Không có token -> sang dashboard xin ticket (ssoRedirect.ts); dashboard trả ?sso_error -> login như thường.
async function boot() {
  consumeSsoError()
  if (new URLSearchParams(window.location.search).has(SSO_PARAM)) {
    await consumeSsoTicketFromUrl()
  }
  if (!hasToken() && redirectToDashboardSso()) return
  render()
}

void boot().catch(render)
