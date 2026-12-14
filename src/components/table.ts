import {
  createColumnHelper,
  rowSortingFeature,
  tableFeatures,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table'

/** TanStack Table v9: only the features the app uses get bundled. */
export const features = tableFeatures({
  rowSortingFeature,
  columnMeta: {} as { numeric?: boolean; className?: string },
})
type Features = typeof features

export const columnHelper = <T extends RowData>() => createColumnHelper<Features, T>()
// oxlint-disable-next-line typescript/no-explicit-any -- each column has its own value type
export type Columns<T extends RowData> = ColumnDef<Features, T, any>[]
