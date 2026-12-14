import {
  Bookmark,
  Database,
  LayoutDashboard,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Loading } from '../components/States'
import { LOCALES, useI18n, type Locale } from '../i18n/context'
import type { MessageKey } from '../i18n/messages'
import { DATA_END } from '../api/meta'
import { useTheme } from '../theme/context'
import { CommandPalette } from './CommandPalette'
import { canTransition } from '../lib/motion'

const NAV: readonly { to: string; label: MessageKey; icon: LucideIcon }[] = [
  { to: '/', label: 'nav.overview', icon: LayoutDashboard },
  { to: '/orders', label: 'nav.orders', icon: ShoppingBag },
  { to: '/customers', label: 'nav.customers', icon: Users },
]

/** Bookmarked filter combinations: every view is just a URL, so saving one is saving a link. */
const VIEWS: readonly { to: string; label: MessageKey }[] = [
  { to: '/?period=12m&region=eu', label: 'views.euYear' },
  { to: '/?period=30d&channel=mobile', label: 'views.mobileMonth' },
  { to: '/orders?status=cancelled', label: 'views.cancelled' },
]

function Brand() {
  const { t } = useI18n()
  return (
    <Link to="/" className="brand" viewTransition={canTransition}>
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20">
          <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="18.5" cy="6.5" r="2.5" fill="currentColor" />
        </svg>
      </span>
      <span className="brand-text">
        <span className="brand-name">{t('app.name')}</span>
        <span className="brand-tagline">{t('app.tagline')}</span>
      </span>
    </Link>
  )
}

export default function AppLayout() {
  const { t, fmt, locale, setLocale } = useI18n()
  const { theme, toggleTheme } = useTheme()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const { pathname, search } = useLocation()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        {t('app.skip')}
      </a>
      <nav className="sidenav" aria-label={t('nav.label')}>
        <Brand />
        <ul className="nav-list">
          {NAV.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={to === '/'} title={t(label)} viewTransition={canTransition}>
                <Icon size={20} aria-hidden />
                <span className="nav-label">{t(label)}</span>
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="nav-views">
          <h2 className="nav-heading" id="views-title">
            {t('views.title')}
          </h2>
          <ul className="nav-list" aria-labelledby="views-title">
            {VIEWS.map(({ to, label }) => (
              <li key={to}>
                <Link
                  to={to}
                  aria-current={pathname + search === to ? 'page' : undefined}
                  viewTransition={canTransition}
                >
                  <Bookmark size={18} aria-hidden />
                  <span className="nav-label">{t(label)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <p className="nav-foot">{t('nav.footer')}</p>
      </nav>
      <div className="content">
        <header className="topbar">
          <Brand />
          <span className="data-pill">
            <Database size={14} aria-hidden />
            {t('app.demoData', { date: fmt.date(DATA_END) })}
          </span>
          <div className="toolbar">
            <button type="button" className="search-button" onClick={() => setPaletteOpen(true)}>
              <Search size={16} aria-hidden />
              <span className="search-label">{t('palette.open')}</span>
              <kbd aria-hidden="true">Ctrl K</kbd>
            </button>
            <label className="visually-hidden" htmlFor="locale">
              {t('lang.label')}
            </label>
            <select id="locale" value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
              {Object.entries(LOCALES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button type="button" className="icon-button" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
              <span className="visually-hidden">{theme === 'dark' ? t('theme.light') : t('theme.dark')}</span>
            </button>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  )
}
