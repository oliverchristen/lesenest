import { useEffect, useState } from 'react'
import { loadBackend, type Account, type Backend } from './index'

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
      stop = loaded.onAccountChange((next) => setAccount((prev) => (prev?.id === next?.id && prev?.email === next?.email ? prev : next)))
      const current = await loaded.currentAccount()
      if (!cancelled) setAccount(current)
    })
    return () => {
      cancelled = true
      stop()
    }
  }, [])

  return { backend, account }
}
