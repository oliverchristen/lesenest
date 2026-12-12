import type { RemoteLibrary } from '../storage/types'

export interface Account {
  id: string
  email?: string
}

/**
 * Everything the app needs from a server. The app talks only to this interface,
 * so the hosting provider can be swapped by writing another implementation.
 */
export interface Backend {
  currentAccount(): Promise<Account | null>
  /** Calls back on every sign-in and sign-out; returns a function that stops listening. */
  onAccountChange(listener: (account: Account | null) => void): () => void
  /** Sends a one-time sign-in link in the given UI language; a new address creates the account. */
  sendSignInLink(email: string, language: string): Promise<void>
  /** Remembers the UI language for the account, so its emails use it. */
  setLanguage(language: string): Promise<void>
  signOut(): Promise<void>
  /** Deletes the signed-in account and everything stored for it, then signs out. */
  deleteAccount(): Promise<void>
  library(account: Account): RemoteLibrary
}
