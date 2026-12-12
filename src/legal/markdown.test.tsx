import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from './markdown'

describe('Markdown', () => {
  it('renders headings, lists, line breaks, bold and links', () => {
    const html = renderToStaticMarkup(
      <Markdown source={'# Title\n\nName\nStreet\n\n- **one**\n- [two](https://example.com)\n\n## Part'} />,
    )
    expect(html).toBe(
      '<h2>Title</h2><p>Name<br/>Street</p><ul><li><strong>one</strong></li>' +
        '<li><a href="https://example.com" target="_blank" rel="noreferrer">two</a></li></ul><h3>Part</h3>',
    )
  })

  it('renders mail links without a new tab', () => {
    expect(renderToStaticMarkup(<Markdown source={'[a@b.ch](mailto:a@b.ch)'} />)).toBe('<p><a href="mailto:a@b.ch">a@b.ch</a></p>')
  })

  it('leaves other markup as plain text', () => {
    expect(renderToStaticMarkup(<Markdown source={'<b>x</b> [bad](javascript:alert(1))'} />)).toBe(
      '<p>&lt;b&gt;x&lt;/b&gt; [bad](javascript:alert(1))</p>',
    )
  })
})
