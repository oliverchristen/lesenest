import type { Weather } from './LibraryScene'

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'

/** The season of a day in the northern hemisphere, by whole months: spring is March to May, and so on. */
export function seasonOf(date: Date): Season {
  const month = date.getMonth()
  if (month >= 2 && month <= 4) return 'spring'
  if (month >= 5 && month <= 7) return 'summer'
  if (month >= 8 && month <= 10) return 'autumn'
  return 'winter'
}

/** The season the landscape shows: when it snows, everything is white whatever the calendar says. */
export function landscapeFor(season: Season, weather: Weather): Season {
  return weather === 'snow' ? 'winter' : season
}

/** Whether the window mists over, to be drawn on: only when it snows in winter, not when snow is chosen in another season. */
export function windowMistsOver(season: Season, weather: Weather): boolean {
  return season === 'winter' && weather === 'snow'
}

/** The weather until the visitor chooses one: snow in winter, otherwise dry, by day or by night like the room. */
export function defaultWeather(season: Season, dark: boolean): Weather {
  if (season === 'winter') return 'snow'
  return dark ? 'clear' : 'sunny'
}

type Rgb = [number, number, number]

export interface Landscape {
  /** Colour of the meadow and of the flowers or fallen leaves on it; null under snow. */
  meadow: { base: Rgb; specks: string[] } | null
  /** Mountain ranges from far to near: colour, colour of the top, and how far down the top colour reaches. */
  ranges: { color: Rgb; top: Rgb; reach: number }[]
  needles: string
  /** The upper side of the firs' branches: snow, or lighter green. */
  needleTips: string
  /** Crowns of the broad-leaved trees; none stand there in winter. */
  crowns: string[]
  /** Flowers in the boxes under the windows; none in winter. */
  flowers: string[]
  /** The roof of the cabin in the distance. */
  cabinRoof: string
  /** Petals or leaves drifting through the air in dry weather. */
  drift: string | null
}

const SNOW: Rgb = [215, 225, 240]

export const LANDSCAPES: Record<Season, Landscape> = {
  winter: {
    meadow: null,
    ranges: [
      { color: [92, 108, 140], top: SNOW, reach: 0.55 },
      { color: [62, 76, 104], top: SNOW, reach: 0.45 },
      { color: [36, 46, 64], top: SNOW, reach: 0.2 },
    ],
    needles: '#1f3a2b', needleTips: '#e8eef8', crowns: [], flowers: [], cabinRoof: '#e9eff8', drift: null,
  },
  spring: {
    meadow: { base: [122, 164, 84], specks: ['#fff7e0', '#f6d64a', '#ffffff', '#e9a6c4'] },
    ranges: [
      { color: [96, 114, 140], top: SNOW, reach: 0.4 },
      { color: [70, 98, 88], top: [150, 172, 168], reach: 0.35 },
      { color: [54, 88, 58], top: [92, 130, 80], reach: 0.3 },
    ],
    needles: '#2b5238', needleTips: '#4f8050', crowns: ['#f3c6d6', '#f8e3ea', '#9cc267', '#b3d27c'],
    flowers: ['#f6d64a', '#e86f9a', '#fff3e0'], cabinRoof: '#7a4f3c', drift: '#f7cfdc',
  },
  summer: {
    meadow: { base: [96, 142, 66], specks: ['#ffffff', '#f3cf3d', '#d8574a', '#7d86d6'] },
    ranges: [
      { color: [98, 112, 132], top: [200, 210, 222], reach: 0.16 },
      { color: [66, 96, 84], top: [112, 140, 118], reach: 0.35 },
      { color: [44, 78, 48], top: [78, 116, 66], reach: 0.3 },
    ],
    needles: '#264a32', needleTips: '#3f6e45', crowns: ['#4f8a3c', '#5f9a45', '#6fa64e', '#457c3a'],
    flowers: ['#d8323c', '#e8505a', '#f08a94'], cabinRoof: '#7a4f3c', drift: null,
  },
  autumn: {
    meadow: { base: [152, 142, 78], specks: ['#c8642c', '#d99a34', '#a8482a', '#e0b84c'] },
    ranges: [
      { color: [96, 108, 132], top: SNOW, reach: 0.28 },
      { color: [104, 92, 78], top: [156, 140, 116], reach: 0.35 },
      { color: [104, 76, 44], top: [168, 116, 56], reach: 0.35 },
    ],
    needles: '#27442f', needleTips: '#45663f', crowns: ['#d9822b', '#c4512a', '#e3ae3a', '#a8452c'],
    flowers: ['#c8642c', '#8c4a86', '#e0b84c'], cabinRoof: '#6d4636', drift: '#d98232',
  },
}
