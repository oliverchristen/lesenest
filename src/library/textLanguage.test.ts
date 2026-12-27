import { describe, expect, it } from 'vitest'
import { detectTextLanguage } from './textLanguage'

describe('detectTextLanguage', () => {
  it('tells the four languages apart', () => {
    expect(detectTextLanguage('Startling revelations that Switzerland helped to bankroll the war effort have shaken its reputation. In this account, a leading sociologist examines the relationship between bankers and Germany.')).toBe('en')
    expect(detectTextLanguage('Zwei Jungen besuchen die gleiche Schule. Der eine ist Sohn eines Arztes, der andere stammt aus einer reichen Familie. Zwischen den beiden entsteht eine innige Freundschaft.')).toBe('de')
    expect(detectTextLanguage("Un enfant découvre le monde des adultes dans une petite ville du sud. Il part avec son frère pour la mer, et rien n'est plus comme avant.")).toBe('fr')
    expect(detectTextLanguage('La storia di una famiglia che vive nella campagna del nord. Il padre non parla più con il figlio, e la madre cerca di unirli.')).toBe('it')
  })

  it('does not guess from too little text', () => {
    expect(detectTextLanguage('Roman.')).toBeUndefined()
    expect(detectTextLanguage('')).toBeUndefined()
  })
})
