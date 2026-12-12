import { PAGE_SIZES } from '../api/query'
import { useI18n } from '../i18n/context'
import { Select } from './Select'

interface Props {
  page: number
  size: number
  total: number
  onPage: (page: number) => void
  onSize: (size: number) => void
}

export function Pager({ page, size, total, onPage, onSize }: Props) {
  const { t, fmt } = useI18n()
  const pages = Math.max(1, Math.ceil(total / size))
  return (
    <nav className="pager" aria-label={t('pager.label')}>
      <Select
        label={t('pager.size')}
        value={String(size)}
        options={PAGE_SIZES.map((s) => [String(s), String(s)])}
        onChange={(value) => onSize(Number(value))}
      />
      <span className="pager-status" aria-live="polite">
        {t('pager.status', { page: fmt.number(page), pages: fmt.number(pages) })}
      </span>
      <button type="button" className="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <span aria-hidden="true">‹</span> <span className="visually-hidden">{t('pager.prev')}</span>
      </button>
      <button type="button" className="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        <span className="visually-hidden">{t('pager.next')}</span> <span aria-hidden="true">›</span>
      </button>
    </nav>
  )
}
