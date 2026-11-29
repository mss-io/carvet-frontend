// Renders scripts/og-image.svg to public/og-image.png (1200x630) for social link previews.
// Run manually after editing the SVG (from any directory); the PNG is committed.
// Text uses system fonts (Helvetica Neue / Helvetica / Arial): librsvg cannot load the
// @fontsource woff files, so re-render on macOS to match the committed image.
import sharp from 'sharp'

const svg = new URL('./og-image.svg', import.meta.url)
const png = new URL('../public/og-image.png', import.meta.url)

const info = await sharp(svg.pathname).png({ compressionLevel: 9 }).toFile(png.pathname)
console.log(`og-image: public/og-image.png ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)} KB`)
