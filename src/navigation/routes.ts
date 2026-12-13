/** Pages with their own address. The hash is language-neutral so links work in every UI language. */
export type Route = 'discover' | 'library' | 'privacy'
export type View = Exclude<Route, 'privacy'>

const ROUTES: Route[] = ['discover', 'library', 'privacy']

/** Addresses published earlier, kept working for links already shared. */
const ALIASES: Record<string, Route> = { datenschutz: 'privacy' }

/** The start page: the reader's own library, which the guide helps to fill. */
export const START_ROUTE: Route = 'library'

/** The page a hash points to; unknown or empty hashes show the start page. */
export function routeFromHash(hash: string): { route: Route; canonical: string | null } {
  const name = decodeURIComponent(hash.replace(/^#/, '')).toLowerCase()
  if (ALIASES[name]) return { route: ALIASES[name], canonical: `#${ALIASES[name]}` }
  return { route: (ROUTES as string[]).includes(name) ? (name as Route) : START_ROUTE, canonical: null }
}
