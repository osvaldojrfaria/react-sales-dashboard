import { Database, LayoutDashboard, Moon, ShoppingBag, Sun, Users, type LucideIcon } from 'lucide-react'
import { Suspense } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { Loading } from '../components/States'
import { LOCALES, useI18n, type Locale } from '../i18n/context'
import type { MessageKey } from '../i18n/messages'
import { DATA_END } from '../api/meta'
import { useTheme } from '../theme/context'

const NAV: readonly { to: string; label: MessageKey; icon: LucideIcon }[] = [
  { to: '/', label: 'nav.overview', icon: LayoutDashboard },
  { to: '/orders', label: 'nav.orders', icon: ShoppingBag },
  { to: '/customers', label: 'nav.customers', icon: Users },
]

function Brand() {
  const { t } = useI18n()
  return (
    <Link to="/" className="brand">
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
              <NavLink to={to} end={to === '/'} title={t(label)}>
                <Icon size={20} aria-hidden />
                <span className="nav-label">{t(label)}</span>
              </NavLink>
            </li>
          ))}
        </ul>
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
    </div>
  )
}
