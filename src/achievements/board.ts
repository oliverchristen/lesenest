import type { BoardBadge } from '../room/furniture'
import { BADGES, type BadgeId } from './badges'

/** The badges as the board on the wall shows them. */
export function boardBadges(earned: Set<BadgeId>, t: (key: string) => string): BoardBadge[] {
  return BADGES.map((b) => ({
    icon: b.icon,
    label: t(`badges.${b.id}.name`),
    state: earned.has(b.id) ? 'earned' : b.hidden ? 'hidden' : 'open',
  }))
}
