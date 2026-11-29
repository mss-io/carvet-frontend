// Renders scripts/og-image.svg to public/og-image.png (1200x630) for social link previews.
// Run manually after editing the SVG; the PNG is committed. Uses sharp (installed via wrangler).
import sharp from 'sharp'

const info = await sharp('scripts/og-image.svg')
  .png({ compressionLevel: 9 })
  .toFile('public/og-image.png')
console.log(`og-image: public/og-image.png ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)} KB`)
