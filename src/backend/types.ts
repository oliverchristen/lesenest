import type { RemoteLibrary } from '../storage/types'

/** What the AI read on a cover photo. */
export type CoverResult = { found: false } | { found: true; title: string; author: string }

/** Why the AI could not read a cover: not signed in, daily limit reached, or the service is not set up or failing. */
export class CoverError extends Error {
  readonly reason: 'signin' | 'limit' | 'unavailable'
  constructor(reason: 'signin' | 'limit' | 'unavailable') {
    super(reason)
    this.reason = reason
  }
}

/** A book the AI suggests, with one sentence on why it fits, in the UI language. */
export interface AiSuggestion {
  title: string
  author: string
  reason: string
}

/** Why the AI could not suggest books: not signed in, no consent given, daily limit reached, or the service is failing. */
export class SuggestionError extends Error {
  readonly reason: 'signin' | 'consent' | 'limit' | 'unavailable'
  constructor(reason: 'signin' | 'consent' | 'limit' | 'unavailable') {
    super(reason)
    this.reason = reason
  }
}

/** The reader's answer to the offer of AI suggestions, with the date it was given. */
export interface AiSuggestionChoice {
  /** When the reader switched AI suggestions on and confirmed being 18 or older; missing while off. */
  consentedAt?: string
  /** When the reader said «No thanks», so the offer is not shown again. */
  declinedAt?: string
}

export interface Account {
  id: string
  email?: string
  aiSuggestions?: AiSuggestionChoice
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
  /** Reads title and author from a cover photo (base64 JPEG) with an AI service. Signed-in users only. */
  readCover(jpegBase64: string): Promise<CoverResult>
  /**
   * Stores the reader's choice about AI suggestions in the account: 'on' (consent, 18 or older, dated),
   * 'off' (consent withdrawn) or 'declined' (offer turned down).
   */
  setAiSuggestions(choice: 'on' | 'off' | 'declined'): Promise<void>
  /** Suggests books matching the given library with an AI service. Signed-in users who switched it on only. */
  suggestBooks(books: { title: string; author: string }[], language: string): Promise<AiSuggestion[]>
}
