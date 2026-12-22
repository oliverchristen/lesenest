import { describe, expect, it } from 'vitest'
import { libraryBook } from '../test/factories'
import { earnedFor, earnedNow, longestSeriesRun, longestWord, noFeats, progress } from './badges'
import { award, parseState } from './store'

const NOON = '2026-12-01T12:00:00'
const book = (id: string, overrides = {}) => libraryBook({ id, addedAt: NOON, ...overrides })

describe('badges', () => {
  it('earns nothing for an ordinary library', () => {
    expect(earnedNow([book('a'), book('b')], noFeats)).toEqual([])
  })

  it('counts a series only from volume 1 on, without a gap', () => {
    const vol = (id: string, volume: number, name = 'Harry Potter') => book(id, { series: { name, volume } })
    expect(longestSeriesRun([vol('a', 1), vol('b', 2), vol('c', 4)])).toBe(2)
    expect(longestSeriesRun([vol('a', 2), vol('b', 3), vol('c', 4)])).toBe(0)
    expect(earnedNow([vol('a', 1), vol('b', 2), vol('c', 3, 'harry potter ')], noFeats)).toContain('seriesHero')
  })

  it('counts read books, languages, shelves and books taken from «For you»', () => {
    const read = Array.from({ length: 10 }, (_, i) => book(`r${i}`, { status: 'read' }))
    expect(earnedNow(read, noFeats)).toEqual(['bookworm'])
    expect(progress('globetrotter', [book('a', { language: 'ger' }), book('b', { language: 'eng' }), book('c', { language: 'ger' })], noFeats)).toBe(2)
    expect(progress('allRounder', [book('a', { shelfId: 's1' }), book('b', { shelfId: 's2' }), book('c')], noFeats)).toBe(2)
    const five = Array.from({ length: 6 }, (_, i) => book(`f${i}`))
    expect(progress('explorer', five, { ...noFeats, fromSuggestions: ['f1', 'f2', 'gone'] })).toBe(2)
  })

  it('finds the hidden ones', () => {
    expect(earnedNow([book('a', { addedAt: '2026-12-01T00:30:00' })], noFeats)).toEqual(['nightOwl'])
    expect(earnedNow([book('a', { pages: 1001 })], noFeats)).toEqual(['brick'])
    expect(earnedNow([book('a', { title: 'Der satanarchäolügenialkohöllische Wunschpunsch' })], noFeats)).toEqual(['tongueTwister'])
    expect(earnedNow([book('a', { year: 1899 })], noFeats)).toEqual(['timeTraveller'])
    expect(earnedNow(Array.from({ length: 5 }, (_, i) => book(`r${i}`, { status: 'reading' })), noFeats)).toEqual(['eternalBeginner'])
    expect(earnedNow([], { ...noFeats, pets: 20, triedTwice: true })).toEqual(['repeatOffender', 'catLover'])
  })

  it('names the book or series a badge was given for', () => {
    expect(earnedFor('brick', [book('a'), book('b', { title: 'Krieg und Frieden', pages: 1600 })], noFeats)).toBe('Krieg und Frieden')
    const vol = (id: string, volume: number) => book(id, { series: { name: 'Harry Potter', volume } })
    expect(earnedFor('seriesHero', [vol('a', 1), vol('b', 2), vol('c', 3)], noFeats)).toBe('Harry Potter')
    expect(earnedFor('repeatOffender', [], { ...noFeats, triedTwice: true, triedTwiceTitle: 'Monsterjagen für Fortgeschrittene' })).toBe('Monsterjagen für Fortgeschrittene')
    expect(earnedFor('bookworm', [], noFeats)).toBeUndefined()
  })

  it('counts letters only, so hyphens split words', () => {
    expect(longestWord('Wunsch-Punsch')).toBe(6)
    expect(longestWord('')).toBe(0)
  })
})

describe('award', () => {
  const started = { ...parseState(null), started: true }

  it('does not celebrate what a reader already had, but keeps it', () => {
    const next = award(parseState(null), [book('a', { pages: 1200 })])
    expect(next).toMatchObject({ started: true, earned: ['brick'], celebrated: ['brick'] })
  })

  it('waits while the library is still empty', () => {
    expect(award(parseState(null), [])).toMatchObject({ started: false, earned: [] })
  })

  it('adds new badges for celebration, and keeps earned ones', () => {
    const next = award(started, [book('a', { title: 'Faust', year: 1850 })])
    expect(next).toMatchObject({ earned: ['timeTraveller'], celebrated: [], reasons: { timeTraveller: 'Faust' } })
    expect(award(next, [book('b')]).earned).toEqual(['timeTraveller'])
  })

  it('survives a broken store', () => {
    expect(parseState('{nope').earned).toEqual([])
    expect(parseState(JSON.stringify({ earned: ['brick', 'unknown'], feats: { pets: 3 } }))).toMatchObject({ earned: ['brick'], feats: { pets: 3, fromSuggestions: [], triedTwice: false } })
  })
})
