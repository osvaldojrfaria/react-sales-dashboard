import {
  CircleCheck,
  Globe,
  Smartphone,
  Store,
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
import type { Category, Channel, OrderStatus } from '../api/types'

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

export const CHANNEL_ICON: Record<Channel, LucideIcon> = {
  web: Globe,
  mobile: Smartphone,
  marketplace: Store,
}
