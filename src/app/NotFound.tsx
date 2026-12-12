import { Link } from 'react-router'
import { useI18n } from '../i18n/context'

export default function NotFound() {
  const { t } = useI18n()
  return (
    <div className="state">
      <title>{`${t('notFound.title')} · ${t('app.name')}`}</title>
      <h1>{t('notFound.title')}</h1>
      <p>
        <Link to="/">{t('notFound.back')}</Link>
      </p>
    </div>
  )
}
