import { ChevronLeft, ChevronRight } from 'lucide-react'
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
      <button type="button" className="icon-button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft size={18} aria-hidden />
        <span className="visually-hidden">{t('pager.prev')}</span>
      </button>
      <button type="button" className="icon-button" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        <span className="visually-hidden">{t('pager.next')}</span>
        <ChevronRight size={18} aria-hidden />
      </button>
    </nav>
  )
}
