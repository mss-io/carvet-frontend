import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { version } from '../../package.json'
import { Co2BandChip } from './Co2BandChip'
import { Icon } from './Icon'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'

// Strip React's text-node separators before asserting on text.
const html = (node: React.ReactNode) => renderToString(node).replace(/<!-- -->/g, '')

describe('SiteHeader', () => {
  const out = html(
    <MemoryRouter initialEntries={['/predict']}>
      <SiteHeader />
    </MemoryRouter>,
  )

  it('marks only the /predict links current, in both navs', () => {
    expect(out.match(/aria-current="page"/g)).toHaveLength(2)
    const currentLinks = out.match(/<a[^>]*aria-current="page"[^>]*>/g) ?? []
    expect(currentLinks).toHaveLength(2)
    for (const link of currentLinks) expect(link).toContain('href="/predict"')
  })

  it('renders a collapsed mobile menu toggle', () => {
    expect(out).toContain('aria-controls="mobileNav"')
    expect(out).toContain('aria-expanded="false"')
  })

  it.each(['/', '/explore', '/predict', '/compare'])('uses one consistent header layout on %s', (path) => {
    const pageHtml = html(
      <MemoryRouter initialEntries={[path]}>
        <SiteHeader />
      </MemoryRouter>,
    )
    expect(pageHtml).not.toContain('translateX')
    expect(pageHtml).not.toContain('Data source: Natural Resources Canada')
  })
})

describe('SiteFooter', () => {
  it('renders the credits', () => {
    expect(html(<MemoryRouter><SiteFooter /></MemoryRouter>)).toContain('CarVet by Team Moneyball · Data: NRCan, OGL-Canada')
  })
  it('links to the status page with a client-side route', () => {
    expect(html(<MemoryRouter><SiteFooter /></MemoryRouter>)).toContain('href="/health"')
  })
  it('shows the frontend version number', () => {
    expect(html(<MemoryRouter><SiteFooter /></MemoryRouter>)).toContain(`v${version}`)
  })
})

describe('Icon', () => {
  it('renders an inline lucide svg', () => {
    const out = html(<Icon name="car" />)
    expect(out).toContain('<svg')
    expect(out).toContain('stroke="currentColor"')
    expect(out).toContain('aria-hidden="true"')
  })
})

describe('Co2BandChip', () => {
  it('renders the band class and label', () => {
    const out = html(<Co2BandChip gkm={199} />)
    expect(out).toContain('chip-elevated')
    expect(out).toContain('Elevated')
  })
})
