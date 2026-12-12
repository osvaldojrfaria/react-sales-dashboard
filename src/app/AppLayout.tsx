import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router'
import { Loading } from '../components/States'
import { LOCALES, useI18n, type Locale } from '../i18n/context'
import { useTheme } from '../theme/context'

export default function AppLayout() {
  const { t, locale, setLocale } = useI18n()
  const { theme, toggleTheme } = useTheme()

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        {t('app.skip')}
      </a>
      <header className="topbar">
        <div className="brand">
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="var(--accent)" />
            <circle cx="12" cy="12" r="4" fill="var(--surface)" />
          </svg>
          <span className="brand-name">{t('app.name')}</span>
          <span className="brand-tagline">{t('app.tagline')}</span>
        </div>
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
            <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
            <span className="visually-hidden">{theme === 'dark' ? t('theme.light') : t('theme.dark')}</span>
          </button>
        </div>
      </header>
      <nav className="sidenav" aria-label={t('nav.label')}>
        <NavLink to="/" end>
          {t('nav.overview')}
        </NavLink>
        <NavLink to="/orders">{t('nav.orders')}</NavLink>
        <NavLink to="/customers">{t('nav.customers')}</NavLink>
      </nav>
      <main id="main" tabIndex={-1}>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}
