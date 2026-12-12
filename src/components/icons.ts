import {
  CircleCheck,
  CircleX,
  Clock,
  Cpu,
  PenTool,
  Shirt,
  Sofa,
  Tent,
  Truck,
  type LucideIcon,
} from 'lucide-react'
import type { Category, OrderStatus } from '../api/types'

export const CATEGORY_ICON: Record<Category, LucideIcon> = {
  electronics: Cpu,
  home: Sofa,
  office: PenTool,
  outdoor: Tent,
  apparel: Shirt,
}

export const STATUS_ICON: Record<OrderStatus, LucideIcon> = {
  processing: Clock,
  shipped: Truck,
  delivered: CircleCheck,
  cancelled: CircleX,
}
