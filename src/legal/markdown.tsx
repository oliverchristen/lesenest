import { Fragment, type ReactNode } from 'react'

/** Inline markup: **bold** and [text](https://link) or [text](mailto:address). */
function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = []
  const pattern = /\*\*(.+?)\*\*|\[(.+?)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)/g
  let last = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    if (match[1]) parts.push(<strong key={match.index}>{match[1]}</strong>)
    else if (match[3].startsWith('mailto:')) parts.push(<a key={match.index} href={match[3]}>{match[2]}</a>)
    else parts.push(<a key={match.index} href={match[3]} target="_blank" rel="noreferrer">{match[2]}</a>)
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

/**
 * Renders the small Markdown subset used by the legal texts: headings, paragraphs
 * (single line breaks kept), bullet lists, bold and links.
 */
export function Markdown({ source }: { source: string }) {
  const blocks = source.trim().split(/\n\s*\n/)
  return (
    <>
      {blocks.map((block, i) => {
        const lines = block.split('\n')
        const heading = /^(#{1,3}) (.*)$/.exec(block)
        if (heading && lines.length === 1) {
          const Tag = `h${heading[1].length + 1}` as 'h2' | 'h3' | 'h4'
          return <Tag key={i}>{inline(heading[2])}</Tag>
        }
        if (lines.every((line) => line.startsWith('- '))) {
          return <ul key={i}>{lines.map((line, j) => <li key={j}>{inline(line.slice(2))}</li>)}</ul>
        }
        return (
          <p key={i}>
            {lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(line)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </>
  )
}
