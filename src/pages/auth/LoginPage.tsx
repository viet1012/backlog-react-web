import { Box, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'

import dayBackground from '../../assets/login-scene-day.webp'
// Same night photo as the logout gate scene (one download for both)
import factoryBackground from '../../assets/logout-scene-night.webp'
import { AuthCardHeader } from '../../components/auth/AuthCardHeader'
import { LoginBrand } from '../../components/auth/LoginBrand'
import { LoginForm } from '../../components/auth/LoginForm'
import { LoginHeroText } from '../../components/auth/LoginHeroText'
import { LoginTraffic } from '../../components/auth/LoginTraffic'
import { RegisterForm } from '../../components/auth/RegisterForm'
import {
  authModeActionSx,
  BACKGROUND_FADE_MS,
  centerContainerSx,
  createAuthModeSwitchSx,
  createAuthThemeVars,
  createDayBackgroundLayerSx,
  createPageBackgroundSx,
  loginCardSx,
} from '../../components/auth/loginStyles'
import {
  AuthApiError,
  register,
} from '../../services/authService'
import { useAuth } from '../../components/auth/useAuth'
import { useIsDaytime } from '../../hooks/useIsDaytime'
import { useI18n } from '../../i18n/useI18n'
import { LanguageToggleButton } from '../../components/common/LanguageToggleButton'
import { CLOCK_IN_COVER_MS, startClockIn } from '../../components/shift/clockInStore'
import { randomAvatarSeed, writeAvatarSeed } from '../../components/shift/workerCharacter'
import { preloadRoute } from '../lazyPages'

type AuthMode = 'login' | 'register'

const HOME_ROUTE = '/user-home'

// BE đang khóa POST /auth/register (403 "Đăng ký tạm khóa, liên hệ IT") → ẩn link tạo tài khoản.
// Mở lại đăng ký: đổi thành true (form + xử lý 403 vẫn giữ nguyên).
const REGISTER_ENABLED = false

// BE khóa đăng nhập 5 phút sau nhiều lần sai (429)
const LOGIN_LOCK_SECONDS = 5 * 60

// Chỉ nhận đường dẫn nội bộ ("/backlog?q=…"): chặn "//site-khac" hay URL đầy đủ
// (tránh bị lợi dụng chuyển hướng ra ngoài) và chính trang /login.
// Nguồn: ?returnUrl= (ProtectedRoute / 401), hoặc state.from (link cũ)
function getReturnPath(search: string, state: unknown): string | null {
  const from = new URLSearchParams(search).get('returnUrl')
    ?? (state as { from?: unknown } | null)?.from

  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) {
    return null
  }

  return /^\/login(?:[/?#]|$)/.test(from) ? null : from
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useI18n()
  const { user, signIn } = useAuth()
  const [mode, setMode] = useState<AuthMode>('login')
  const [employeeId, setEmployeeId] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [registerEmployeeId, setRegisterEmployeeId] = useState('')
  const [registerPassword, setRegisterPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showRegisterPassword, setShowRegisterPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  // Bumped on every failed sign-in (replays the form's shake)
  const [failCount, setFailCount] = useState(0)
  // 429: khóa nút đăng nhập tới thời điểm này (ms), đếm ngược mỗi giây
  const [lockedUntil, setLockedUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const lockedSeconds = Math.max(0, Math.ceil((lockedUntil - now) / 1000))
  const isDaytime = useIsDaytime()

  useEffect(() => {
    if (!lockedUntil) return
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= lockedUntil) {
        setLockedUntil(0)
        setError('')
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [lockedUntil])

  // Bật fade màu cho toàn trang trong lúc chuyển ngày/đêm (khớp với fade background)
  const [prevIsDaytime, setPrevIsDaytime] = useState(isDaytime)
  const [modeSwitching, setModeSwitching] = useState(false)
  if (prevIsDaytime !== isDaytime) {
    setPrevIsDaytime(isDaytime)
    setModeSwitching(true)
  }

  useEffect(() => {
    if (!modeSwitching) return
    const timer = window.setTimeout(() => setModeSwitching(false), BACKGROUND_FADE_MS)
    return () => window.clearTimeout(timer)
  }, [modeSwitching])

  // Preload cả 2 ảnh để lúc chuyển ngày/đêm không bị trễ
  useEffect(() => {
    for (const src of [dayBackground, factoryBackground]) {
      const image = new Image()
      image.src = src
    }
  }, [])

  // Link đã mở trước khi bị chuyển sang đăng nhập (ProtectedRoute gửi kèm)
  const returnTo = getReturnPath(location.search, location.state)

  // Đang đăng nhập (loading) thì chờ hiệu ứng chấm công rồi tự chuyển trang
  if (user && !loading) {
    return <Navigate to={returnTo ?? HOME_ROUTE} replace />
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lockedSeconds > 0) return
    setError('')
    setLoading(true)

    try {
      const me = await signIn(employeeId.trim(), password, remember)
      // Quay lại đúng link đã mở (kèm bộ lọc); không có thì về trang chủ.
      // Không đủ quyền với trang đó thì PermRoute tự đưa về trang chủ.
      const target = returnTo ?? HOME_ROUTE
      const username = me.name || me.employeeId || employeeId.trim()

      // Download the landing page while the shutter is down
      preloadRoute(target.split(/[?#]/)[0])

      // New random factory character on every sign-in (sidebar, logout, animations)
      writeAvatarSeed(username, randomAvatarSeed())

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        navigate(target, { replace: true })
        return
      }

      // Clock-in overlay (App root) covers the screen first, then we navigate
      // underneath it. Loading stays on so no re-render redirects early.
      startClockIn(username)
      window.setTimeout(() => navigate(target, { replace: true }), CLOCK_IN_COVER_MS)
    } catch (requestError) {
      const status = requestError instanceof AuthApiError ? requestError.status : undefined

      if (status === 429 && requestError instanceof AuthApiError) {
        // Hiện đúng message BE; khóa nút theo Retry-After, BE không gửi thì theo khóa 5 phút của BE
        const failedAt = Date.now()
        setNow(failedAt)
        setLockedUntil(failedAt + (requestError.retryAfter ?? LOGIN_LOCK_SECONDS) * 1000)
      }

      setError(
        status === 429
          ? (requestError as Error).message || t.auth.tooManyAttempts
          // 400 "Invalid Employee ID or password." (BE trả tiếng Anh) → chữ theo ngôn ngữ đang chọn
          : status === 400 || status === 401
          ? t.auth.invalidCredentials
          : requestError instanceof Error
            ? requestError.message
            : t.auth.invalidCredentials,
      )
      setFailCount((count) => count + 1)
      setLoading(false)
    }
  }

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedEmployeeId = registerEmployeeId.trim()

    if (!trimmedEmployeeId) {
      setError(t.auth.employeeIdRequired)
      return
    }
    if (!registerPassword) {
      setError(t.auth.passwordRequired)
      return
    }
    if (registerPassword !== confirmPassword) {
      setError(t.auth.passwordMismatch)
      return
    }

    setError('')
    setLoading(true)

    try {
      await register(trimmedEmployeeId, registerPassword)
      setEmployeeId(trimmedEmployeeId)
      setMode('login')
      setRegisterPassword('')
      setConfirmPassword('')
    } catch (requestError) {
      setError(
        requestError instanceof AuthApiError && requestError.status === 403
          ? t.auth.registerLocked
          : requestError instanceof Error
            ? requestError.message
            : t.auth.registerFailed,
      )
    } finally {
      setLoading(false)
    }
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError('')
  }

  const isLogin = mode === 'login'

  return (
    <Box
      data-mode-switching={modeSwitching}
      style={createAuthThemeVars(isDaytime)}
      sx={[
        createPageBackgroundSx(factoryBackground, { nightOverlayVisible: !isDaytime }),
        createAuthModeSwitchSx(),
      ]}
    >
      {/* Traffic on the photo's roads: night set under the day photo, day set
          inside its layer (under its dark overlay). Each runs only while its photo shows. */}
      <LoginTraffic night running={!isDaytime || modeSwitching} />
      <Box aria-hidden sx={createDayBackgroundLayerSx(dayBackground, isDaytime)}>
        <LoginTraffic running={isDaytime || modeSwitching} />
      </Box>
      <LoginBrand />
      <LoginHeroText />

      <Box sx={{ position: 'absolute', top: { xs: 16, md: 36, lg: 44 }, right: { xs: 16, md: 48, lg: 64 }, zIndex: 4 }}>
        <LanguageToggleButton tone="glass" />
      </Box>

      <Box sx={centerContainerSx}>
        <Box component="section" sx={loginCardSx}>
          <Box
            key={mode}
            sx={{
              animation: 'authModeEnter 220ms ease-out',
              '@keyframes authModeEnter': {
                from: { opacity: 0, transform: 'translateY(5px)' },
                to: { opacity: 1, transform: 'translateY(0)' },
              },
              '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
            }}
          >
            {isLogin ? (
              <AuthCardHeader
                title="Production Control"
                subtitle={t.auth.loginSubtitle}
              />
            ) : (
              <AuthCardHeader
                title={t.auth.registerTitle}
                subtitle={t.auth.registerSubtitle}
                hint={(
                  <>
                    {t.auth.registerHintBefore}
                    <Typography
                      component="button"
                      type="button"
                      onClick={() => changeMode('login')}
                      disabled={loading}
                      sx={authModeActionSx}
                    >
                      {t.auth.registerHintAction}
                    </Typography>
                    .
                  </>
                )}
              />
            )}

            {isLogin ? (
              <LoginForm
                employeeId={employeeId}
                password={password}
                remember={remember}
                showPassword={showPassword}
                loading={loading}
                error={error}
                failCount={failCount}
                lockedSeconds={lockedSeconds}
                onEmployeeIdChange={(value) => {
                  setEmployeeId(value)
                  if (!lockedSeconds) setError('')
                }}
                onPasswordChange={(value) => {
                  setPassword(value)
                  if (!lockedSeconds) setError('')
                }}
                onRememberChange={setRemember}
                onTogglePassword={() => setShowPassword((value) => !value)}
                onCreateAccount={REGISTER_ENABLED ? () => changeMode('register') : undefined}
                onSubmit={handleLogin}
              />
            ) : (
              <RegisterForm
                employeeId={registerEmployeeId}
                password={registerPassword}
                confirmPassword={confirmPassword}
                showPassword={showRegisterPassword}
                loading={loading}
                error={error}
                onEmployeeIdChange={setRegisterEmployeeId}
                onPasswordChange={setRegisterPassword}
                onConfirmPasswordChange={setConfirmPassword}
                onTogglePassword={() => setShowRegisterPassword((value) => !value)}
                onSignIn={() => changeMode('login')}
                onSubmit={handleRegister}
              />
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
