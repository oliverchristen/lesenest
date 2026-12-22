/** Pages with their own address. The hash is language-neutral so links work in every UI language. */
export type Route = 'discover' | 'library' | 'privacy'
export type View = Exclude<Route, 'privacy'>
/** The two ways to see the library: the 3D room and the flat shelves. */
export type LibraryMode = 'room' | 'list'

const ROUTES: Route[] = ['discover', 'library', 'privacy']

/** Addresses published earlier, kept working for links already shared. */
const ALIASES: Record<string, Route> = { datenschutz: 'privacy' }

/** The library's views have an address each. The bare one stays the room, where links shared earlier lead. */
const LIBRARY_HASHES: Record<LibraryMode, string> = { room: 'library', list: 'library/list' }

/** The start page: the reader's own library, which the guide helps to fill. */
export const START_ROUTE: Route = 'library'

/** The hash of a page, without «#»; the library's depends on its view. */
export function hashFor(route: Route, libraryMode: LibraryMode): string {
  return route === 'library' ? LIBRARY_HASHES[libraryMode] : route
}

/** The library view a hash asks for; null when it points to another page. */
export function libraryModeFromHash(hash: string): LibraryMode | null {
  if (routeFromHash(hash).route !== 'library') return null
  return nameOf(hash) === LIBRARY_HASHES.list ? 'list' : 'room'
}

function nameOf(hash: string): string {
  return decodeURIComponent(hash.replace(/^#/, '')).toLowerCase()
}

/** The page a hash points to; unknown or empty hashes show the start page. */
export function routeFromHash(hash: string): { route: Route; canonical: string | null } {
  const name = nameOf(hash)
  if (ALIASES[name]) return { route: ALIASES[name], canonical: `#${ALIASES[name]}` }
  return { route: (ROUTES as string[]).includes(name) ? (name as Route) : START_ROUTE, canonical: null }
}
