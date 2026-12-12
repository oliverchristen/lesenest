import type { TFunction } from 'i18next'
import type { Shelf } from '../types'

export function shelfLabel(shelf: Shelf, t: TFunction): string {
  return shelf.category === 'custom' ? shelf.customLabel ?? '' : t(`categories.${shelf.category}`)
}
