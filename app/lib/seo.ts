// Social link previews (WhatsApp, Slack, LinkedIn, X, Facebook, iMessage) read
// Open Graph / Twitter tags from the prerendered HTML. Crawlers need absolute URLs.
export const SITE_URL = 'https://carvet.mss.io'
export const SITE_NAME = 'CarVet'
export const OG_IMAGE = {
  path: '/og-image.png',
  width: 1200,
  height: 630,
  alt: 'CarVet: predict fuel consumption and CO₂ emissions from vehicle specifications',
} as const

export const DEFAULT_DESCRIPTION =
  'CarVet: predicting combined fuel consumption and CO₂ emissions from vehicle specifications, by Team Moneyball.'

export type MetaTag = { title?: string; name?: string; property?: string; content?: string }

/** Title, description, Open Graph and Twitter card tags for one page. */
export function pageMeta({
  page,
  path,
  description = DEFAULT_DESCRIPTION,
}: {
  page: string
  path: string
  description?: string
}): MetaTag[] {
  const title = `${SITE_NAME} · ${page}`
  const url = new URL(path, SITE_URL).href
  const image = new URL(OG_IMAGE.path, SITE_URL).href
  return [
    { title },
    { name: 'description', content: description },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: SITE_NAME },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: url },
    { property: 'og:image', content: image },
    { property: 'og:image:secure_url', content: image },
    { property: 'og:image:type', content: 'image/png' },
    { property: 'og:image:width', content: String(OG_IMAGE.width) },
    { property: 'og:image:height', content: String(OG_IMAGE.height) },
    { property: 'og:image:alt', content: OG_IMAGE.alt },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: image },
    { name: 'twitter:image:alt', content: OG_IMAGE.alt },
  ]
}
