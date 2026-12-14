import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { flexRender, useTable, type RowData, type SortingState } from '@tanstack/react-table'
import type { MouseEvent } from 'react'
import { useNavigate, type To } from 'react-router'
import { features, type Columns } from './table'
import { canTransition } from '../lib/motion'

interface Props<T extends RowData> {
  caption: string
  columns: Columns<T>
  data: T[]
  getRowId: (row: T) => string
  /** Sorting is done by the server: the table only shows and changes it. */
  sort?: { id: string; desc: boolean }
  onSort?: (id: string, desc: boolean) => void
  busy?: boolean
  /** Clicking anywhere on a row opens this (a mouse shortcut: each row also has a real link). */
  rowLink?: (row: T) => To
  /** Called when the pointer rests on a row: a chance to prefetch what its link will show. */
  onRowIntent?: (row: T) => void
  /** The row shown in the open detail panel. */
  activeRowId?: string
  className?: string
}

const cellClass = (meta?: { numeric?: boolean; className?: string }) =>
  [meta?.numeric && 'num', meta?.className].filter(Boolean).join(' ') || undefined

export function DataTable<T extends RowData>({
  caption,
  columns,
  data,
  getRowId,
  sort,
  onSort,
  busy,
  rowLink,
  onRowIntent,
  activeRowId,
  className,
}: Props<T>) {
  const navigate = useNavigate()
  const open = (row: T) => (event: MouseEvent) => {
    // Let links, buttons and text selection do their own thing.
    if ((event.target as HTMLElement).closest('a, button') || getSelection()?.toString()) return
    void navigate(rowLink!(row), { viewTransition: canTransition })
  }
  const sorting: SortingState = sort ? [sort] : []
  const table = useTable({
    features,
    columns,
    data,
    getRowId,
    state: { sorting },
    manualSorting: true,
    enableSorting: Boolean(onSort),
    enableSortingRemoval: false,
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      if (next[0]) onSort?.(next[0].id, next[0].desc)
    },
  })

  return (
    <div
      className={`table-wrap has-sticky-head${className ? ` ${className}` : ''}`}
      role="region"
      aria-label={caption}
      tabIndex={0}
    >
      <table aria-busy={busy || undefined}>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted()
                const label = flexRender(header.column.columnDef.header, header.getContext())
                return (
                  <th
                    key={header.id}
                    scope="col"
                    className={cellClass(header.column.columnDef.meta)}
                    aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                  >
                    {header.column.getCanSort() ? (
                      <button
                        type="button"
                        className="sort-button"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {label}
                        <span className="sort-icon" aria-hidden="true">
                          {sorted === 'asc' ? (
                            <ArrowUp size={14} />
                          ) : sorted === 'desc' ? (
                            <ArrowDown size={14} />
                          ) : (
                            <ArrowUpDown size={14} />
                          )}
                        </span>
                      </button>
                    ) : (
                      label
                    )}
                  </th>
                )
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              className={
                [rowLink && 'is-linked', row.id === activeRowId && 'is-active'].filter(Boolean).join(' ') ||
                undefined
              }
              onClick={rowLink && open(row.original)}
              onPointerEnter={onRowIntent && (() => onRowIntent(row.original))}
              onFocus={onRowIntent && (() => onRowIntent(row.original))}
            >
              {row.getAllCells().map((cell) => (
                <td key={cell.id} className={cellClass(cell.column.columnDef.meta)}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
