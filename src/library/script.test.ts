import { describe, expect, it } from 'vitest'
import { libraryBook } from '../test/factories'
import { hasCyrillic, isLatinScript, latinBook, latinName, toLatin } from './script'

describe('latinName', () => {
  it.each([
    ['Фёдор Достоевский', 'Fjodor Dostojewski'],
    ['Михаил Булгаков', 'Michail Bulgakow'],
    ['Александр Солженицын', 'Alexander Solschenizyn'],
    ['Александр Сергеевич Пушкин', 'Alexander Puschkin'],
    ['Антон Павлович Чехов', 'Anton Tschechow'],
    ['Лев Толстой', 'Lew Tolstoi'],
    ['Ива́н Серге́евич Турге́нев', 'Iwan Turgenew'],
    ['Василий Гроссман', 'Wassili Grossman'],
    ['Сергей Лукьяненко', 'Sergei Lukjanenko'],
    ['Максим Горький', 'Maxim Gorki'],
    ['М. А. Булгаков', 'M. A. Bulgakow'],
    ['Haruki Murakami', 'Haruki Murakami'],
  ])('%s becomes %s', (name, latin) => expect(latinName(name)).toBe(latin))
})

describe('toLatin', () => {
  it('leaves no Cyrillic behind, whatever the language', () => {
    for (const text of ['Записки изъ подполья', 'Бѣсы', 'Їжак і Ґава', 'Љубав и њен џеп', 'Қазақ әні', 'ВОЙНА И МИР']) {
      expect(hasCyrillic(toLatin(text))).toBe(false)
    }
    expect(toLatin('ВОЙНА И МИР')).toBe('WOINA I MIR')
  })

  it('keeps the Latin part of a mixed text', () => {
    expect(toLatin('Der Idiot (Идиот), Größe')).toBe('Der Idiot (Idiot), Größe')
  })
})

describe('isLatinScript', () => {
  it('accepts accents, digits and punctuation, and refuses other scripts', () => {
    expect(isLatinScript('«Čapek» & Söhne – 1984, Gogolʹ')).toBe(true)
    for (const text of ['Идиот', '村上春樹', 'Ὅμηρος', 'עמוס עוז']) expect(isLatinScript(text)).toBe(false)
  })
})

describe('latinBook', () => {
  it('changes title, authors and series, and keeps an unaffected book as it is', () => {
    const plain = libraryBook({})
    expect(latinBook(plain)).toBe(plain)
    const book = latinBook(libraryBook({ title: 'Идиот', authors: ['Фёдор Достоевский'], series: { name: 'Дозоры', volume: 1 } }))
    expect(book).toMatchObject({ title: 'Idiot', authors: ['Fjodor Dostojewski'], series: { volume: 1 } })
    expect(hasCyrillic(JSON.stringify(book))).toBe(false)
  })
})
