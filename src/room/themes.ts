/** Only the comic style for now; «classic» looked too much like it. More styles may follow. */
export type RoomThemeId = 'comic'

export interface RoomTheme {
  id: RoomThemeId
  /** Flat light steps instead of smooth shading. */
  toon: boolean
  /** Dark contour lines around every object. */
  outline: boolean
  exposure: number
  fogColor: string
  fogDensity: number
  ambient: number
}

export const ROOM_THEMES: Record<RoomThemeId, RoomTheme> = {
  comic: { id: 'comic', toon: true, outline: true, exposure: 1.15, fogColor: '#241812', fogDensity: 0.06, ambient: 0.55 },
}

export const DEFAULT_ROOM_THEME: RoomThemeId = 'comic'
