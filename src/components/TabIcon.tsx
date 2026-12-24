import type { View } from '../navigation/routes'

/** Books on a shelf for the library, a compass for Discover. */
export function TabIcon({ view }: { view: View }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {view === 'library'
        ? <path d="M4 4h4v16H4zM8 4h4v16H8zM13.5 5.2l3.8-1 4 15.4-3.8 1z" />
        : <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>}
    </svg>
  )
}
