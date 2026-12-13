import { useEffect, useState } from 'react'
import { loadBackend, type Account, type Backend } from './index'

/** Keeps the same object for the same account, so a refreshed session does not reload the library. */
export function sameAccount(prev: Account | null, next: Account | null): Account | null {
  const same = prev?.id === next?.id && prev?.email === next?.email &&
    prev?.aiSuggestions?.consentedAt === next?.aiSuggestions?.consentedAt &&
    prev?.aiSuggestions?.declinedAt === next?.aiSuggestions?.declinedAt &&
    prev?.seriesHintsOffAt === next?.seriesHintsOffAt
  return same ? prev : next
}

/** The server connection (null when none is configured) and the signed-in account. */
export function useAccount() {
  const [backend, setBackend] = useState<Backend | null>(null)
  const [account, setAccount] = useState<Account | null>(null)

  useEffect(() => {
    let stop = () => {}
    let cancelled = false
    loadBackend()?.then(async (loaded) => {
      if (cancelled) return
      setBackend(loaded)
      stop = loaded.onAccountChange((next) => setAccount((prev) => sameAccount(prev, next)))
      const current = await loaded.currentAccount()
      if (!cancelled) setAccount((prev) => sameAccount(prev, current))
    })
    return () => {
      cancelled = true
      stop()
    }
  }, [])

  return { backend, account }
}
