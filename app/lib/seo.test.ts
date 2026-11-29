import { describe, expect, it } from 'vitest'
import { DEFAULT_DESCRIPTION, pageMeta } from './seo'

const content = (tags: ReturnType<typeof pageMeta>, key: string) =>
  tags.find((t) => t.property === key || t.name === key)?.content

describe('pageMeta', () => {
  const tags = pageMeta({ page: 'Predict', path: '/predict' })

  it('keeps the page title and default description', () => {
    expect(tags).toContainEqual({ title: 'CarVet · Predict' })
    expect(content(tags, 'description')).toBe(DEFAULT_DESCRIPTION)
  })

  it('emits Open Graph tags with absolute URLs for link previews', () => {
    expect(content(tags, 'og:title')).toBe('CarVet · Predict')
    expect(content(tags, 'og:description')).toBe(DEFAULT_DESCRIPTION)
    expect(content(tags, 'og:url')).toBe('https://carvet.mss.io/predict')
    expect(content(tags, 'og:image')).toBe('https://carvet.mss.io/og-image.png')
    expect(content(tags, 'og:image:width')).toBe('1200')
    expect(content(tags, 'og:image:height')).toBe('630')
    expect(content(tags, 'og:image:type')).toBe('image/png')
  })

  it('emits a large Twitter card', () => {
    expect(content(tags, 'twitter:card')).toBe('summary_large_image')
    expect(content(tags, 'twitter:image')).toBe('https://carvet.mss.io/og-image.png')
  })

  it('uses a custom description everywhere it appears', () => {
    const custom = pageMeta({ page: 'Health', path: '/health', description: 'Live status.' })
    for (const key of ['description', 'og:description', 'twitter:description']) {
      expect(content(custom, key)).toBe('Live status.')
    }
    expect(content(custom, 'og:url')).toBe('https://carvet.mss.io/health')
  })

  it('maps the home path to the site root', () => {
    expect(content(pageMeta({ page: 'Home', path: '/' }), 'og:url')).toBe('https://carvet.mss.io/')
  })
})
