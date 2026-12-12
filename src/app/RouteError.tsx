import { RotateCw, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { useI18n } from '../i18n/context'

/** Shown instead of a page that crashed (render error or a chunk that failed to load). */
export default function RouteError() {
  const { t } = useI18n()
  return (
    <div className="state" role="alert">
      <span className="state-icon">
        <TriangleAlert size={28} aria-hidden />
      </span>
      <h1>{t('error.title')}</h1>
      <p>{t('error.text')}</p>
      <p className="toolbar">
        <button type="button" className="button button-primary" onClick={() => window.location.reload()}>
          <RotateCw size={16} aria-hidden />
          {t('error.reload')}
        </button>
        <Link to="/" className="button">
          {t('notFound.back')}
        </Link>
      </p>
    </div>
  )
}
