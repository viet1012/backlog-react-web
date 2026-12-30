import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import {
  Box,
  ButtonBase,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Popper,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
  type Theme,
} from '@mui/material'
import { alpha, keyframes } from '@mui/material/styles'

import {
  ConstructionRounded,
  ExpandMoreRounded,
  LightModeRounded,
  LogoutRounded,
  NightsStayRounded,
  ScheduleRounded,
  SearchRounded,
  WbSunnyRounded,
  WbTwilightRounded,
} from '@mui/icons-material'
import logo from '../../assets/logo.webp'

import {
  NavLink,
  useLocation,
  useNavigate,
} from 'react-router-dom'

import { uiTokens } from '../../theme/uiTokens'
import { monoFont, type DayPeriod } from '../shift/shiftParts'

import {
  getGroupColor,
  menuGroups,
  type MenuGroupId,
  type MenuItemConfig,
} from './sidebarConfig'

import {
  getBrandCardSx,
  getEdgeRailSx,
  getToggleButtonSx,
  getFooterSx,
  getGroupHeaderSx,
  getMenuItemSx,
  getSidebarSlotSx,
  getSidebarSx,
  hazardStripe,
  iconTransition,
  labelTransitionFor,
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_WIDTH,
} from './sidebarStyles'
import { loadPreference, savePreference } from '../../utils/uiPreferences'
import { useAuth } from '../auth/useAuth'
import { getUserBadge } from '../auth/userBadge'
import { canOpenPage } from '../../routes/appPages'

import { randomAvatarSeed, readAvatarSeed, writeAvatarSeed } from '../shift/workerCharacter'
import { FactoryAvatar } from './FactoryAvatar'
import { LogoutConfirmDialog } from './LogoutConfirmDialog'
import { SidebarSettingsMenu } from './SidebarSettingsMenu'
import { SidebarToggleIcon } from './SidebarToggleIcon'
import { QuickJumpDialog, type QuickJumpItem } from './QuickJumpDialog'
import { useI18n } from '../../i18n/useI18n'
import { BrandHoliday, LogoHoliday, SidebarHoliday } from '../holiday'
import { preloadRoute, preloadRoutesWhenIdle } from '../../pages/lazyPages'
import { setNavPending } from './navPending'
import { onOpenQuickJump } from './quickJump'
import { useDayPeriod } from '../shift/useDayPeriod'

// =========================================================
// CONSTANTS
// =========================================================

// openGroups key of the "Coming soon" section (not a MenuGroupId)
const UPCOMING = 'upcoming'

const ledPulse = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.8); }
`

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`

const logoIn = keyframes`
  from { opacity: 0; transform: scale(0.85); }
  to { opacity: 1; transform: none; }
`

const onlinePing = keyframes`
  0% { opacity: 0.7; transform: scale(1); }
  100% { opacity: 0; transform: scale(2.4); }
`

const periodIcons: Record<DayPeriod, { icon: ReactNode, color: string }> = {
  morning: { icon: <WbTwilightRounded />, color: '#f97316' },
  noon: { icon: <LightModeRounded />, color: '#eab308' },
  afternoon: { icon: <WbSunnyRounded />, color: '#ea580c' },
  night: { icon: <NightsStayRounded />, color: '#818cf8' },
}

interface NavEntry {
  item: MenuItemConfig
  groupId: MenuGroupId
}

// Indicator transitions: slide only when the active page changes; snap when
// the layout moves under it (collapse/expand, group toggle) so it never lags.
const indicatorSlide = 'transform 280ms cubic-bezier(.3,1.25,.5,1), width 180ms ease, height 180ms ease, opacity 160ms ease, background-color 220ms ease, border-color 220ms ease'
const indicatorSnap = 'opacity 160ms ease, background-color 220ms ease, border-color 220ms ease'

function isVisible(item: MenuItemConfig, canOpen: (item: MenuItemConfig) => boolean) {
  return !item.disabled && canOpen(item)
}

function isReady(item: MenuItemConfig) {
  return (item.status ?? 'ready') === 'ready'
}

const logoutButtonSx = (theme: Theme) => ({
  width: 28,
  height: 28,
  flexShrink: 0,
  color: 'text.secondary',
  bgcolor: theme.palette.mode === 'dark'
    ? 'rgba(255,255,255,0.035)'
    : 'rgba(60, 110, 150, 0.035)',
  border: '1px solid rgba(135, 178, 207, 0.12)',
  borderRadius: '10px',
  transition: 'color 180ms ease, background 180ms ease, border-color 180ms ease, transform 180ms ease, box-shadow 180ms ease',

  '&:hover': {
    color: 'error.main',
    bgcolor: 'rgba(210, 65, 65, 0.08)',
    borderColor: 'rgba(220, 92, 92, 0.22)',
    transform: 'translateY(-1px)',
    boxShadow: '0 6px 14px rgba(120, 30, 30, 0.10)',
  },
})

// =========================================================
// SIDEBAR
// =========================================================

const COLLAPSED_KEY = 'sidebarCollapsed'

// Expanded menu item = panel − list padding (2 × 2.8px) − item margin (2 × 7.2px) = 218px.
// Label starts at 34px and leaves 22px for the active LED.
const ITEM_LABEL_WIDTH = SIDEBAR_WIDTH - 20 - 34 - 22

// Pieces that keep their expanded width while the panel animates (the panel
// clips them), so text never reflows mid-animation.
const BRAND_WIDTH = SIDEBAR_WIDTH
const SEARCH_WIDTH = SIDEBAR_WIDTH - 20

function isTypingTarget(target: EventTarget | null) {
  return target instanceof HTMLElement
    && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
}

interface LeftSidebarProps {
  onToggleMode: () => void
  /**
   * Called synchronously when the reserved width changes (px, + = wider),
   * so the layout can slide <main> in the same frame.
   */
  onWidthChange?: (delta: number) => void
}

export function LeftSidebar({ onToggleMode, onWidthChange }: LeftSidebarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const theme = useTheme()
  const mode = theme.palette.mode
  const dark = mode === 'dark'
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const { t } = useI18n()

  const { user: session, can, signOut } = useAuth()
  const username = session?.name || session?.employeeId || t.sidebar.fallbackUser
  // Badge bộ phận (section/dept) chỉ để hiển thị; quyền dùng perms (can)
  const badge = getUserBadge(session, t.sidebar)
  const canOpen = (item: MenuItemConfig) => canOpenPage(item, can)
  const period = useDayPeriod()

  const [logoutOpen, setLogoutOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [collapsed, setCollapsedState] = useState(() => loadPreference(COLLAPSED_KEY) === true)
  const collapsedRef = useRef(collapsed)
  const onWidthChangeRef = useRef(onWidthChange)
  onWidthChangeRef.current = onWidthChange

  function setCollapsed(next: boolean) {
    if (next === collapsedRef.current) return
    collapsedRef.current = next
    setCollapsedState(next)
    setFlyout(null)
    savePreference(COLLAPSED_KEY, next)
    const delta = SIDEBAR_WIDTH - SIDEBAR_COLLAPSED_WIDTH
    onWidthChangeRef.current?.(next ? -delta : delta)
  }

  const toggleCollapsedRef = useRef(() => {})
  toggleCollapsedRef.current = () => setCollapsed(!collapsedRef.current)

  function handleLogout() {
    setLogoutOpen(false)
    signOut()
    navigate('/login', { replace: true })
  }

  // =======================================================
  // MENU DATA
  // Ready pages stay in their group; everything not ready yet
  // is gathered into a single "Coming soon" section.
  // =======================================================

  const groups = menuGroups
    .map((group) => ({
      id: group.id,
      items: group.items.filter((item) => isVisible(item, canOpen) && isReady(item)),
    }))
    .filter((group) => group.items.length > 0)

  const upcoming: NavEntry[] = menuGroups.flatMap((group) =>
    group.items
      .filter((item) => isVisible(item, canOpen) && !isReady(item))
      .map((item) => ({ item, groupId: group.id })))

  // Router updates run in a transition, so location changes only after the
  // new page has rendered. Highlight the clicked item right away instead.
  const [pendingPath, setPendingPath] = useState<string | null>(null)
  const currentPath = pendingPath ?? location.pathname

  const activeEntry: NavEntry | undefined = groups
    .flatMap((group) => group.items.map((item) => ({ item, groupId: group.id })))
    .find((entry) => entry.item.path === currentPath)

  const activePath = activeEntry?.item.path

  // After sign-in: fetch the code of every page this user can open while the
  // browser is idle → first visits no longer wait for a chunk download
  const readyPathsKey = groups.flatMap((group) => group.items.map((item) => item.path)).join('|')
  useEffect(
    () => preloadRoutesWhenIdle(readyPathsKey.split('|')),
    [readyPathsKey],
  )

  // =======================================================
  // GROUP STATE
  // =======================================================

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    production: true,
    planning: true,
    management: true,
    monitoring: true,
    documents: true,
    setting: true,
    [UPCOMING]: false,
  })

  // Vào trang thuộc group đang thu gọn thì tự mở group đó
  const [openedForPath, setOpenedForPath] = useState<string | null>(null)

  if (openedForPath !== location.pathname) {
    setOpenedForPath(location.pathname)
    setPendingPath(null)

    if (activeEntry && !openGroups[activeEntry.groupId]) {
      setOpenGroups((current) => ({ ...current, [activeEntry.groupId]: true }))
    }
  }

  function toggleGroup(id: string) {
    setOpenGroups((current) => ({ ...current, [id]: !current[id] }))
  }

  // =======================================================
  // QUICK JUMP (Ctrl+K)
  // =======================================================

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
      const key = event.key.toLowerCase()

      if (key === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      } else if (key === 'b' && !isTypingTarget(event.target)) {
        event.preventDefault()
        toggleCollapsedRef.current()
      }
    }

    window.addEventListener('keydown', handleKey)
    const offOpen = onOpenQuickJump(() => setSearchOpen(true))
    return () => {
      window.removeEventListener('keydown', handleKey)
      offOpen()
    }
  }, [])

  const quickJumpItems: QuickJumpItem[] = groups.flatMap((group) =>
    group.items.map((item) => ({
      path: item.path,
      label: t.nav[item.labelKey],
      groupLabel: t.nav.groups[group.id],
      color: getGroupColor(group.id, mode),
      icon: item.icon,
      actionLabel: actionLabelOf(item),
    })))

  function actionLabelOf(item: MenuItemConfig) {
    if (item.action === 'input') return t.sidebar.input
    if (item.action === 'view') return t.sidebar.view
    return undefined
  }

  // =======================================================
  // SLIDING ACTIVE INDICATOR
  // One shared highlight that glides to the active item.
  // =======================================================

  const menuInnerRef = useRef<HTMLDivElement>(null)
  const indicatorRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef(new Map<string, HTMLElement>())
  const placedPathRef = useRef<string | undefined>(undefined)

  // Positioned straight on the DOM: the ResizeObserver fires every frame
  // while the sidebar width animates, and a React re-render per frame of
  // the whole sidebar is what made collapse/expand stutter.
  useLayoutEffect(() => {
    const inner = menuInnerRef.current
    const indicatorEl = indicatorRef.current
    if (!inner || !indicatorEl) return

    const place = (slide: boolean) => {
      const el = activePath ? itemRefs.current.get(activePath) : undefined

      // Hidden when the active item's group is closed
      if (!el || el.getClientRects().length === 0) {
        indicatorEl.style.transition = indicatorSnap
        indicatorEl.style.opacity = '0'
        return
      }

      const box = inner.getBoundingClientRect()
      const rect = el.getBoundingClientRect()
      const wasHidden = indicatorEl.style.opacity !== '1'

      indicatorEl.style.transition = slide && !wasHidden ? indicatorSlide : indicatorSnap
      indicatorEl.style.transform = `translate(${rect.left - box.left}px, ${rect.top - box.top}px)`
      indicatorEl.style.width = `${rect.width}px`
      indicatorEl.style.height = `${rect.height}px`
      indicatorEl.style.opacity = '1'
    }

    const pathChanged = placedPathRef.current !== activePath
    placedPathRef.current = activePath
    place(pathChanged)

    // Skip the observer's initial callback (same size) so it does not
    // cut the slide that just started.
    let lastWidth = inner.offsetWidth
    let lastHeight = inner.offsetHeight
    const observer = new ResizeObserver(() => {
      if (inner.offsetWidth === lastWidth && inner.offsetHeight === lastHeight) return
      lastWidth = inner.offsetWidth
      lastHeight = inner.offsetHeight
      place(false)
    })
    observer.observe(inner)
    return () => observer.disconnect()
  }, [activePath, collapsed, openGroups])

  const indicatorColor = activeEntry
    ? getGroupColor(activeEntry.groupId, mode)
    : theme.palette.primary.main

  // =======================================================
  // COLLAPSED FLYOUT
  // Hovering a group's icons shows its pages with labels.
  // =======================================================

  const [flyout, setFlyout] = useState<{ groupId: MenuGroupId, anchor: HTMLElement } | null>(null)
  const flyoutTimer = useRef<number | undefined>(undefined)

  function openFlyout(groupId: MenuGroupId, anchor: HTMLElement) {
    window.clearTimeout(flyoutTimer.current)
    setFlyout({ groupId, anchor })
  }

  function keepFlyout() {
    window.clearTimeout(flyoutTimer.current)
  }

  function scheduleFlyoutClose() {
    window.clearTimeout(flyoutTimer.current)
    flyoutTimer.current = window.setTimeout(() => setFlyout(null), 140)
  }

  useEffect(() => () => window.clearTimeout(flyoutTimer.current), [])

  const flyoutGroup = collapsed && flyout
    ? groups.find((group) => group.id === flyout.groupId)
    : undefined

  // =======================================================
  // ITEMS
  // =======================================================

  function renderItem(item: MenuItemConfig, groupId: MenuGroupId) {
    const color = getGroupColor(groupId, mode)
    const active = item.path === currentPath
    const label = t.nav[item.labelKey]
    const actionLabel = actionLabelOf(item)

    return (
      <Tooltip
        key={item.path}
        // Collapsed: the flyout shows the label instead
        title={!collapsed && actionLabel ? `${label} · ${actionLabel}` : ''}
        placement="right"
        arrow
        enterDelay={600}
        enterNextDelay={600}
      >
        <ListItemButton
          component={NavLink}
          to={item.path}
          onPointerEnter={() => preloadRoute(item.path)}
          onFocus={() => preloadRoute(item.path)}
          onClick={() => {
            setPendingPath(item.path)
            setNavPending(item.path)
          }}
          selected={active}
          aria-label={label}
          ref={(el: HTMLElement | null) => {
            if (el) itemRefs.current.set(item.path, el)
            else itemRefs.current.delete(item.path)
          }}
          sx={(th) => getMenuItemSx(th, collapsed, active, color)}
        >
          <ListItemIcon
            sx={{
              minWidth: 26,
              justifyContent: 'center',
              color: 'inherit',
              '& svg': { fontSize: 18, transition: iconTransition },
            }}
          >
            {item.icon}
          </ListItemIcon>

          <ListItemText
            aria-hidden
            primary={label}
            sx={{
              position: 'absolute',
              left: 34,
              // Fixed width (expanded item width − icon − LED): the panel clips
              // the label while it animates instead of re-ellipsizing it per frame
              width: ITEM_LABEL_WIDTH,
              overflow: 'hidden',
              opacity: collapsed ? 0 : 1,
              pointerEvents: collapsed ? 'none' : 'auto',
              transform: collapsed ? 'translateX(-6px)' : 'translateX(0)',
              transition: labelTransition,
            }}
            slotProps={{
              primary: {
                noWrap: true,
                sx: { fontSize: 11.5, fontWeight: active ? 700 : 500 },
              },
            }}
          />

          {/* Status LED of the active page */}
          {active && (
            <Box
              aria-hidden
              sx={{
                position: 'absolute',
                right: collapsed ? 6 : 10,
                top: collapsed ? 6 : 'calc(50% - 3.5px)',
                width: 7,
                height: 7,
                borderRadius: '50%',
                bgcolor: '#22c55e',
                boxShadow: '0 0 8px #22c55e',
                animation: reduceMotion ? 'none' : `${ledPulse} 1.6s ease-in-out infinite`,
              }}
            />
          )}
        </ListItemButton>
      </Tooltip>
    )
  }

  function renderUpcoming({ item, groupId }: NavEntry) {
    const developing = item.status === 'developing'
    const label = t.nav[item.labelKey]
    const status = developing
      ? { label: t.sidebar.developing, icon: <ConstructionRounded />, color: 'warning.main' }
      : { label: t.sidebar.notStarted, icon: <ScheduleRounded />, color: 'text.disabled' }

    return (
      <Tooltip
        key={item.path}
        title={developing ? t.sidebar.developingTooltip(label) : t.sidebar.notStartedTooltip(label)}
        placement="right"
        arrow
      >
        <ListItemButton
          component="div"
          aria-disabled="true"
          tabIndex={-1}
          disableRipple
          sx={(th) => ({
            ...getMenuItemSx(th, false, false, getGroupColor(groupId, mode)),
            minHeight: 32,
            opacity: developing ? 0.8 : 0.6,
            cursor: 'not-allowed',
            '&:hover': { bgcolor: 'transparent' },
          })}
        >
          <ListItemIcon
            sx={{
              minWidth: 26,
              justifyContent: 'center',
              color: 'inherit',
              '& svg': { fontSize: 16 },
            }}
          >
            {item.icon}
          </ListItemIcon>

          <ListItemText
            primary={label}
            sx={{ position: 'absolute', left: 34, right: 78, overflow: 'hidden' }}
            slotProps={{ primary: { noWrap: true, sx: { fontSize: 11 } } }}
          />

          <Box
            aria-hidden
            sx={{
              position: 'absolute',
              right: 8,
              display: 'flex',
              alignItems: 'center',
              gap: 0.3,
              color: status.color,
              '& svg': { fontSize: 11 },
            }}
          >
            {status.icon}
            <Typography component="span" sx={{ fontSize: 9, fontWeight: 700, whiteSpace: 'nowrap' }}>
              {status.label}
            </Typography>
          </Box>
        </ListItemButton>
      </Tooltip>
    )
  }

  // =======================================================
  // FOOTER PIECES
  // =======================================================

  const greeting = periodIcons[period]
  const [avatarSeed, setAvatarSeed] = useState(() => readAvatarSeed(username))

  function shuffleAvatar() {
    const seed = randomAvatarSeed()
    setAvatarSeed(seed)
    writeAvatarSeed(username, seed)
  }

  const avatar = (
    <ButtonBase
      aria-label={t.sidebar.shuffleAvatar}
      onClick={shuffleAvatar}
      sx={{
        position: 'relative',
        width: 36,
        height: 36,
        flexShrink: 0,
        borderRadius: '10px',
        '&:hover .factory-avatar-hat, &.Mui-focusVisible .factory-avatar-hat': {
          transform: 'translateY(-2.5px) rotate(-14deg)',
        },
        '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
      }}
    >
      <Box
        sx={{
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          borderRadius: '10px',
          border: '1px solid',
          borderColor: dark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.08)',
          boxShadow: '0 4px 10px rgba(15,23,42,0.18)',
        }}
      >
        <FactoryAvatar seed={avatarSeed} size={36} period={period} animate={!reduceMotion} />
      </Box>

      {/* Online dot */}
      <Box
        role="img"
        aria-label={t.sidebar.online}
        sx={{
          position: 'absolute',
          right: -3,
          bottom: -3,
          width: 12,
          height: 12,
          borderRadius: '50%',
          bgcolor: '#22c55e',
          border: '2px solid',
          borderColor: 'background.paper',

          '&::after': {
            content: '""',
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            bgcolor: '#22c55e',
            animation: reduceMotion ? 'none' : `${onlinePing} 1.8s ease-out infinite`,
          },
        }}
      />
    </ButtonBase>
  )

  const logoutButton = (
    <Tooltip title={t.sidebar.signOut} placement="right">
      <IconButton
        aria-label={t.sidebar.signOut}
        size="small"
        onClick={() => setLogoutOpen(true)}
        sx={logoutButtonSx}
      >
        <LogoutRounded sx={{ fontSize: 17 }} />
      </IconButton>
    </Tooltip>
  )

  const settingsButton = (
    <SidebarSettingsMenu
      mode={mode}
      onToggleMode={onToggleMode}
      collapsed={collapsed}
      buttonSx={logoutButtonSx}
    />
  )

  // =======================================================
  // RENDER
  // =======================================================

  const labelTransition = labelTransitionFor(collapsed)
  // Tooltip: action + shortcut as key caps
  const toggleTitle = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
      <span>{collapsed ? t.sidebar.expand : t.sidebar.collapse}</span>
      <Box sx={{ display: 'flex', gap: 0.3 }}>
        {['Ctrl', 'B'].map((key) => (
          <Box
            key={key}
            component="kbd"
            sx={{
              px: 0.5,
              minWidth: 16,
              textAlign: 'center',
              borderRadius: '4px',
              border: '1px solid rgba(255,255,255,0.28)',
              borderBottomWidth: 2,
              bgcolor: 'rgba(255,255,255,0.1)',
              fontFamily: monoFont,
              fontSize: 10,
              lineHeight: 1.5,
            }}
          >
            {key}
          </Box>
        ))}
      </Box>
    </Box>
  )

  // Logo tile: part of the brand card when expanded, the whole header when
  // collapsed (stays in place, so nothing jumps while the panel shrinks).
  const logoTile = (
    <Box sx={{ position: 'relative', flexShrink: 0 }}>
    <Box
      sx={{
        width: 36,
        height: 36,
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        borderRadius: '10px',
        overflow: 'hidden',
        bgcolor: dark ? 'rgba(255,255,255,0.08)' : '#EEF4FF',
        border: '1px solid',
        borderColor: dark ? 'rgba(132,207,255,0.22)' : 'rgba(37,99,235,0.14)',
        boxShadow: '0 4px 12px rgba(37,99,235,0.14)',
      }}
    >
      <Box
        component="img"
        src={logo}
        alt="F2"
        sx={{
          width: 30,
          height: 30,
          objectFit: 'contain',
          filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.18))',
        }}
      />
    </Box>
    <LogoHoliday />
    </Box>
  )

  return (
    <Box component="aside" sx={getSidebarSlotSx(collapsed)}>
    <Box sx={(th) => getSidebarSx(th, collapsed)}>
      <SidebarHoliday />

      {/* ===================================================
          HEADER
      =================================================== */}
      <Box
        sx={{
          position: 'relative',
          height: 68,
          minHeight: 68,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {/* COLLAPSED: the logo is the expand button – on hover it turns
            into the side-panel glyph (logo fades, glyph fades in) */}
        {collapsed ? (
          <Tooltip title={toggleTitle} placement="right" arrow>
            <ButtonBase
              className="sidebar-toggle"
              aria-label={t.sidebar.expand}
              aria-expanded={false}
              onClick={() => setCollapsed(false)}
              sx={(th) => ({
                position: 'relative',
                borderRadius: '10px',
                animation: reduceMotion ? 'none' : `${logoIn} 220ms ease-out 60ms backwards`,

                '& .logo-face, & .toggle-face': {
                  transition: 'opacity 160ms ease, transform 200ms cubic-bezier(0.2, 0, 0, 1)',
                },
                '& .toggle-face': {
                  position: 'absolute',
                  inset: 0,
                  display: 'grid',
                  placeItems: 'center',
                  borderRadius: '10px',
                  color: 'primary.main',
                  bgcolor: th.palette.mode === 'dark' ? 'rgba(30,58,95,0.96)' : '#EEF4FF',
                  border: '1px solid',
                  borderColor: th.palette.mode === 'dark' ? 'rgba(96,165,250,0.4)' : 'rgba(37,99,235,0.28)',
                  opacity: 0,
                  transform: 'scale(0.8)',
                },
                '&:hover, &.Mui-focusVisible': {
                  '& .logo-face': { opacity: 0, transform: 'scale(0.85)' },
                  '& .toggle-face': { opacity: 1, transform: 'none' },
                },
                '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
              })}
            >
              <Box className="logo-face">{logoTile}</Box>
              <Box className="toggle-face" aria-hidden>
                <SidebarToggleIcon open={false} size={20} />
              </Box>
            </ButtonBase>
          </Tooltip>
        ) : null}

        {/* EXPANDED brand card */}
        <Box
          aria-hidden={collapsed}
          sx={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: BRAND_WIDTH,
            display: 'flex',
            alignItems: 'center',
            px: 1.25,
            opacity: collapsed ? 0 : 1,
            visibility: collapsed ? 'hidden' : 'visible',
            pointerEvents: collapsed ? 'none' : 'auto',
            // opacity only: the logo inside must not slide
            transition: collapsed ? 'opacity 90ms ease, visibility 0s 90ms' : 'opacity 160ms ease',
          }}
        >
          <Box sx={(th) => ({ ...getBrandCardSx(th), pr: 0.6, position: 'relative', isolation: 'isolate' })}>
            <BrandHoliday />
            {logoTile}

            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                opacity: collapsed ? 0 : 1,
                transform: collapsed ? 'translateX(-6px)' : 'none',
                transition: labelTransition,
              }}
            >
              <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 800, lineHeight: 1.15, color: 'text.primary' }}>
                {t.sidebar.appName}
              </Typography>
              <Typography noWrap sx={{ mt: 0.2, fontSize: 10, fontWeight: 500, lineHeight: 1.15, color: 'text.secondary' }}>
                {t.sidebar.appTagline}
              </Typography>
            </Box>

            <Tooltip title={toggleTitle} placement="right" arrow>
              <ButtonBase
                className="sidebar-toggle"
                aria-label={t.sidebar.collapse}
                aria-expanded
                tabIndex={collapsed ? -1 : 0}
                onClick={() => setCollapsed(true)}
                sx={(th) => getToggleButtonSx(th)}
              >
                <SidebarToggleIcon open />
              </ButtonBase>
            </Tooltip>
          </Box>
        </Box>
      </Box>

      {/* ===================================================
          QUICK JUMP TRIGGER
      =================================================== */}
      <Box sx={{ px: collapsed ? 0 : 1.25, pb: 1, display: 'flex', justifyContent: collapsed ? 'center' : 'flex-start', flexShrink: 0 }}>
        {collapsed ? (
          <Tooltip title={t.sidebar.searchAria} placement="right" arrow>
            <IconButton
              aria-label={t.sidebar.searchAria}
              onClick={() => setSearchOpen(true)}
              sx={{
                width: 34,
                height: 34,
                color: 'text.secondary',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: '10px',
                '&:hover': { color: 'primary.main' },
              }}
            >
              <SearchRounded sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        ) : (
          <ButtonBase
            aria-label={t.sidebar.searchAria}
            onClick={() => setSearchOpen(true)}
            sx={{
              width: SEARCH_WIDTH,
              flexShrink: 0,
              height: 34,
              animation: reduceMotion ? 'none' : `${fadeIn} 180ms ease 80ms backwards`,
              px: 1.1,
              gap: 0.9,
              justifyContent: 'flex-start',
              borderRadius: '10px',
              color: 'text.secondary',
              bgcolor: dark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.62)',
              border: '1px solid',
              borderColor: 'divider',
              transition: 'color 160ms ease, border-color 160ms ease',
              '&:hover': { color: 'text.primary', borderColor: alpha(theme.palette.primary.main, 0.45) },
            }}
          >
            <SearchRounded sx={{ fontSize: 17 }} />
            <Typography noWrap sx={{ flex: 1, textAlign: 'left', fontSize: 11.5 }}>
              {t.sidebar.search}
            </Typography>
            <Box
              component="kbd"
              sx={{
                px: 0.6,
                py: 0.1,
                borderRadius: '5px',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'action.hover',
                fontFamily: monoFont,
                fontSize: 9.5,
                lineHeight: 1.5,
              }}
            >
              Ctrl K
            </Box>
          </ButtonBase>
        )}
      </Box>

      <Divider />

      {/* ===================================================
          MENU
      =================================================== */}
      <Box
        sx={{
          flex: 1,
          overflowX: 'hidden',
          overflowY: 'auto',
          py: 0.75,
          '&::-webkit-scrollbar': { width: 4 },
          '&::-webkit-scrollbar-thumb': { bgcolor: 'action.selected', borderRadius: '4px' },
        }}
      >
        <Box ref={menuInnerRef} sx={{ position: 'relative' }}>

          {/* Position / size / opacity are written by the layout effect above */}
          <Box
            ref={indicatorRef}
            aria-hidden
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              zIndex: 0,
              opacity: 0,
              pointerEvents: 'none',
              borderRadius: '11px',
              bgcolor: alpha(indicatorColor, dark ? 0.16 : 0.1),
              border: '1px solid',
              borderColor: alpha(indicatorColor, 0.3),
              boxShadow: `0 6px 18px ${alpha(indicatorColor, 0.16)}`,

              // Left rail
              '&::before': {
                content: '""',
                position: 'absolute',
                left: -1,
                top: 8,
                bottom: 8,
                width: 3,
                borderRadius: '0 4px 4px 0',
                bgcolor: indicatorColor,
                boxShadow: `0 0 10px ${alpha(indicatorColor, 0.7)}`,
              },
            }}
          />

          {groups.map((group) => {
            const color = getGroupColor(group.id, mode)
            const groupOpen = openGroups[group.id]

            return (
              <Box key={group.id} sx={{ mb: collapsed ? 0.75 : 1 }}>

                {/* GROUP HEADER */}
                <ListItemButton
                  aria-hidden={collapsed}
                  aria-expanded={groupOpen}
                  tabIndex={collapsed ? -1 : 0}
                  onClick={() => toggleGroup(group.id)}
                  sx={(th) => getGroupHeaderSx(th, collapsed)}
                >
                  <Box
                    aria-hidden
                    sx={{
                      width: 7,
                      height: 7,
                      flexShrink: 0,
                      borderRadius: '50%',
                      bgcolor: color,
                      boxShadow: `0 0 0 3px ${alpha(color, 0.18)}`,
                    }}
                  />
                  <Typography
                    noWrap
                    sx={{
                      flex: 1,
                      fontSize: uiTokens.sidebar.sectionFontSize,
                      fontWeight: 700,
                      letterSpacing: '0.1em',
                    }}
                  >
                    {t.nav.groups[group.id]}
                  </Typography>
                  <Typography sx={{ fontSize: 10, fontWeight: 700, color: 'text.disabled' }}>
                    {group.items.length}
                  </Typography>
                  <ExpandMoreRounded
                    sx={{
                      fontSize: 16,
                      transform: groupOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: iconTransition,
                    }}
                  />
                </ListItemButton>

                {/* ITEMS */}
                <Box
                  onMouseEnter={collapsed ? (event) => openFlyout(group.id, event.currentTarget) : undefined}
                  onMouseLeave={collapsed ? scheduleFlyoutClose : undefined}
                  sx={{ display: collapsed || groupOpen ? 'block' : 'none' }}
                >
                  <List disablePadding sx={{ px: 0.35 }}>
                    {group.items.map((item) => renderItem(item, group.id))}
                  </List>
                </Box>

                {collapsed && <Divider sx={{ mx: 1, mt: 0.75 }} />}
              </Box>
            )
          })}

          {/* COMING SOON */}
          {!collapsed && upcoming.length > 0 && (
            <Box sx={{ mt: 0.5 }}>
              <ListItemButton
                aria-expanded={openGroups[UPCOMING]}
                onClick={() => toggleGroup(UPCOMING)}
                sx={(th) => getGroupHeaderSx(th, false)}
              >
                <Box
                  aria-hidden
                  sx={{
                    width: 14,
                    height: 7,
                    flexShrink: 0,
                    borderRadius: '2px',
                    backgroundImage: hazardStripe(dark),
                  }}
                />
                <Typography
                  noWrap
                  sx={{
                    flex: 1,
                    fontSize: uiTokens.sidebar.sectionFontSize,
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                  }}
                >
                  {t.sidebar.comingSoon}
                </Typography>
                <Typography sx={{ fontSize: 10, fontWeight: 700, color: 'text.disabled' }}>
                  {upcoming.length}
                </Typography>
                <ExpandMoreRounded
                  sx={{
                    fontSize: 16,
                    transform: openGroups[UPCOMING] ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: iconTransition,
                  }}
                />
              </ListItemButton>

              {openGroups[UPCOMING] && (
                <List disablePadding sx={{ px: 0.35 }}>
                  {upcoming.map(renderUpcoming)}
                </List>
              )}
            </Box>
          )}
        </Box>
      </Box>

      {/* ===================================================
          FLYOUT (collapsed only)
      =================================================== */}
      <Popper
        open={Boolean(flyoutGroup)}
        anchorEl={flyout?.anchor}
        placement="right-start"
        modifiers={[{ name: 'offset', options: { offset: [-4, 10] } }]}
        sx={{ zIndex: theme.zIndex.tooltip }}
      >
        {flyoutGroup && (
          <Paper
            elevation={8}
            onMouseEnter={keepFlyout}
            onMouseLeave={scheduleFlyoutClose}
            sx={{
              minWidth: 200,
              p: 0.75,
              borderRadius: '12px',
              border: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.9, px: 1, pt: 0.25, pb: 0.75 }}>
              <Box
                sx={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  bgcolor: getGroupColor(flyoutGroup.id, mode),
                }}
              />
              <Typography sx={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.1em', color: 'text.secondary' }}>
                {t.nav.groups[flyoutGroup.id]}
              </Typography>
            </Box>

            {flyoutGroup.items.map((item) => {
              const color = getGroupColor(flyoutGroup.id, mode)
              const active = item.path === currentPath
              const actionLabel = actionLabelOf(item)

              return (
                <ListItemButton
                  key={item.path}
                  component={NavLink}
                  to={item.path}
                  onPointerEnter={() => preloadRoute(item.path)}
                  onFocus={() => preloadRoute(item.path)}
                  onClick={() => {
                    setPendingPath(item.path)
                    setNavPending(item.path)
                    setFlyout(null)
                  }}
                  sx={{
                    minHeight: 34,
                    gap: 1,
                    px: 1,
                    borderRadius: '8px',
                    color: active ? color : 'text.primary',
                    bgcolor: active ? alpha(color, 0.1) : 'transparent',
                    '& svg': { fontSize: 17, color },
                  }}
                >
                  {item.icon}
                  <Typography noWrap sx={{ flex: 1, fontSize: 12.5, fontWeight: active ? 700 : 500 }}>
                    {t.nav[item.labelKey]}
                  </Typography>
                  {actionLabel && (
                    <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>
                      {actionLabel}
                    </Typography>
                  )}
                </ListItemButton>
              )
            })}
          </Paper>
        )}
      </Popper>

      {/* ===================================================
          FOOTER (employee badge)
      =================================================== */}
      <Box sx={(th) => getFooterSx(th, collapsed)}>
        {collapsed ? (
          <>
            <Tooltip
              title={`${t.sidebar.greeting[period]}, ${username} · ${t.sidebar.shuffleAvatar}`}
              placement="right"
            >
              {avatar}
            </Tooltip>
            {settingsButton}
            {logoutButton}
          </>
        ) : (
          <>
            <Tooltip title={t.sidebar.shuffleAvatar} placement="top">
              {avatar}
            </Tooltip>

            {/* One piece per line (greeting / name / role) so none of them cuts another */}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box
                sx={{
                  mb: 0.3,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.4,
                  color: greeting.color,
                  '& svg': { fontSize: 13, flexShrink: 0 },
                }}
              >
                {greeting.icon}
                <Typography sx={{ fontSize: 10, fontWeight: 700, lineHeight: 1.2 }}>
                  {t.sidebar.greeting[period]}
                </Typography>
              </Box>

              <Typography
                title={username}
                sx={{
                  fontSize: 12,
                  fontWeight: 750,
                  lineHeight: 1.25,
                  letterSpacing: '-0.01em',
                  color: 'text.primary',
                  overflowWrap: 'anywhere',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {username}
              </Typography>

              {badge && <Box sx={{ mt: 0.4, display: 'flex', minWidth: 0 }}>
                <Box
                  component="span"
                  title={badge.tooltip || undefined}
                  sx={{
                    px: 0.7,
                    py: 0.2,
                    maxWidth: '100%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    borderRadius: 999,
                    color: dark ? '#72c7ff' : '#2563eb',
                    bgcolor: dark ? 'rgba(68, 170, 235, 0.10)' : 'rgba(37, 99, 235, 0.07)',
                    border: dark ? '1px solid rgba(94, 189, 245, 0.18)' : '1px solid rgba(37, 99, 235, 0.12)',
                    fontSize: 8.5,
                    fontWeight: 800,
                    lineHeight: 1,
                    letterSpacing: '0.09em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {badge.label}
                </Box>
              </Box>}
            </Box>

            {/* Settings above sign-out: keeps the badge one column narrower */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flexShrink: 0 }}>
              {settingsButton}
              {logoutButton}
            </Box>
          </>
        )}

        <LogoutConfirmDialog
          open={logoutOpen}
          username={username}
          employeeId={session?.employeeId}
          badge={badge}
          avatarSeed={avatarSeed}
          onCancel={() => setLogoutOpen(false)}
          onConfirm={handleLogout}
        />
      </Box>

      {searchOpen && (
        <QuickJumpDialog
          items={quickJumpItems}
          onClose={() => setSearchOpen(false)}
          onSelect={(path) => {
            setSearchOpen(false)
            preloadRoute(path)
            setPendingPath(path)
            setNavPending(path)
            navigate(path)
          }}
        />
      )}
    </Box>

    {/* Edge handle: outside the clipped panel, rides its right edge */}
    {/* Pointer-only shortcut (keyboard users have the header button / Ctrl+B) */}
    <Box
      aria-hidden
      onClick={() => setCollapsed(!collapsed)}
      sx={(th) => getEdgeRailSx(th, collapsed)}
    />
    </Box>
  )
}
