/** The room follows the system setting: pale wood in light mode, smoked wood and lamp light in dark mode. */
export type RoomThemeId = 'light' | 'dark'

type Rgb = [number, number, number]

export interface RoomTheme {
  id: RoomThemeId
  exposure: number
  fogColor: string
  fogDensity: number
  /** Strength and colours of the light that comes from everywhere: from above and from the floor. */
  ambient: number
  sky: string
  ground: string
  lamp: string
  /** Base colours of the wood textures. */
  shelfWood: Rgb
  darkWood: Rgb
  timber: Rgb
  floor: Rgb
  boards: Rgb
  /** The back panels of the shelves. */
  shelfBack: string
  ceiling: string
  /** The plain old books that fill the shelves. */
  books: string[]
  /** Label plates and the board of badges: their surface and the writing on it. */
  plate: string
  lettering: string
}

export const ROOM_THEMES: Record<RoomThemeId, RoomTheme> = {
  light: {
    id: 'light', exposure: 0.78, fogColor: '#c9d3c8', fogDensity: 0.06, ambient: 0.5, sky: '#f1f5fa', ground: '#9fb5ad', lamp: '#fffaf4',
    shelfWood: [206, 176, 136], darkWood: [150, 122, 92], timber: [214, 196, 168], floor: [214, 196, 168], boards: [226, 222, 210],
    shelfBack: '#9fb5ad', ceiling: '#ffffff',
    books: ['#2f5d50', '#7fa08c', '#c9d5c5', '#e6e1d3', '#d98b6a', '#e9c9a8', '#46606b', '#9db4bb', '#f1eee6', '#b9a58a', '#24403a', '#c4694a'],
    plate: '#f7f9f5', lettering: '#1b2a25',
  },
  dark: {
    id: 'dark', exposure: 1.1, fogColor: '#1b2621', fogDensity: 0.05, ambient: 1.6, sky: '#e6dccb', ground: '#8d8676', lamp: '#ffe4c4',
    shelfWood: [146, 124, 98], darkWood: [96, 84, 70], timber: [128, 114, 96], floor: [146, 126, 102], boards: [122, 124, 112],
    shelfBack: '#4a5c53', ceiling: '#dcdcd2',
    books: ['#3f7565', '#6d8f7d', '#a9b8a6', '#c9c1ae', '#b8704f', '#c9a67f', '#4d6a76', '#7f979f', '#d6d0c2', '#927f66', '#2c4f46', '#a4573c'],
    plate: '#2c3632', lettering: '#e9f0ec',
  },
}
