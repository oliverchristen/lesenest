import type { TextRequest } from '../../supabase/functions/_shared/bookText'
import type { SimilarPick } from '../../supabase/functions/_shared/similarBooks'
import type { RemoteLibrary } from '../storage/types'
import type { Book } from '../types'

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

/** A suggestion the reader dismissed: it is never suggested again. */
export interface Dismissal {
  /** Work key (normalised title and author surname), so other editions are left out too. */
  key: string
  title: string
  author: string
  dismissedAt: string
}

export interface Account {
  id: string
  email?: string
  aiSuggestions?: AiSuggestionChoice
  /** When the reader switched off the in-app hint about new volumes of their series; missing while on (the default). */
  seriesHintsOffAt?: string
}

/** A new volume of a series the reader collects, found by the daily check on the server. */
export interface SeriesNews {
  id: string
  seriesName: string
  book: Book
  foundAt: string
  seen: boolean
}

/** A browser's push subscription, as PushSubscription.toJSON() gives it. */
export interface PushDevice {
  endpoint: string
  p256dh: string
  auth: string
}

/**
 * Everything the app needs from a server. The app talks only to this interface,
 * so the hosting provider can be swapped by writing another implementation.
 */
export interface Backend {
  currentAccount(): Promise<Account | null>
  /** Calls back on every sign-in and sign-out; returns a function that stops listening. */
  onAccountChange(listener: (account: Account | null) => void): () => void
  /** Sends a one-time sign-in link and code in the given UI language; a new address creates the account. */
  sendSignInLink(email: string, language: string): Promise<void>
  /**
   * Signs in with the code from the email. For the iOS home-screen app, where the link opens Safari
   * (with its own storage) instead of the app.
   */
  verifySignInCode(email: string, code: string): Promise<void>
  /** Remembers the UI language for the account, so its emails use it. */
  setLanguage(language: string): Promise<void>
  signOut(): Promise<void>
  /** Deletes the signed-in account and everything stored for it, then signs out. */
  deleteAccount(): Promise<void>
  library(account: Account): RemoteLibrary
  /** The reader's own cover photo with this id (a data: URL), or null when the account has none. */
  ownCover(id: string): Promise<string | null>
  /** Keeps a cover photo in the account. It goes by itself when its book is removed or shows another one. */
  saveOwnCover(id: string, image: string): Promise<void>
  deleteOwnCover(id: string): Promise<void>
  /** Reads title and author from a cover photo (base64 JPEG) with an AI service. Signed-in users only. */
  readCover(jpegBase64: string): Promise<CoverResult>
  /**
   * Stores the reader's choice about AI suggestions in the account: 'on' (consent, 18 or older, dated),
   * 'off' (consent withdrawn) or 'declined' (offer turned down).
   */
  setAiSuggestions(choice: 'on' | 'off' | 'declined'): Promise<void>
  /** Suggests books matching the given library with an AI service. Signed-in users who switched it on only. */
  suggestBooks(books: { title: string; author: string }[], language: string, exclude?: { title: string; author: string }[]): Promise<AiSuggestion[]>
  /**
   * A short text about a book written by an AI service: the stored one, or for signed-in users a new one.
   * null when there is none, because the AI does not know the book, nobody is signed in or the daily limit is reached.
   */
  bookText(book: TextRequest): Promise<string | null>
  /**
   * Books like the given one, picked by an AI service: the stored picks, or for signed-in users new ones.
   * null when there are none, for the same reasons as with bookText.
   */
  similarBooks(book: TextRequest): Promise<SimilarPick[] | null>
  /** The texts already stored under these keys (see textKey). Never writes a new one. */
  storedBookTexts(keys: string[]): Promise<[key: string, text: string][]>
  /** Suggestions the reader dismissed. */
  dismissals(): Promise<Dismissal[]>
  /** Keeps a dismissal in the account, or takes it back. */
  dismiss(dismissal: Dismissal): Promise<void>
  undismiss(key: string): Promise<void>
  /** New volumes of the reader's series that are not dismissed, newest first. */
  seriesNews(): Promise<SeriesNews[]>
  /** Marks new volumes as seen (the dot on the tab goes) or dismissed (they are not shown again). */
  markSeriesNews(ids: string[], as: 'seen' | 'dismissed'): Promise<void>
  /** Switches the in-app hint about new volumes on (the default) or off. */
  setSeriesHints(on: boolean): Promise<void>
  /** Remembers this device for push messages about new volumes, or forgets it. */
  addPushDevice(device: PushDevice): Promise<void>
  removePushDevice(endpoint: string): Promise<void>
}
