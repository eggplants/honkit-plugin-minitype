import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Resvg } from '@resvg/resvg-js'

// How many pixels one SVG pixel becomes. At the width of a figure on an A5 page
// this is about 350 dpi, which keeps thin strokes sharp in print.
const SCALE = 2.5

/**
 * minitype draws an SVG itself only when its width and height carry a unit,
 * and it drops every glyph the base fonts do not have, which empties the
 * labels of a Japanese figure. Drawing the SVG to a PNG with the fonts that
 * ship with minitype avoids both.
 *
 * Returns a function that gives the path of the PNG that stands in for an SVG.
 *
 * @param options.fontDir Directory of minitype's fonts
 * @param options.cacheDir Where the PNGs are kept between builds
 */
export function createSvgRasterizer({
  fontDir,
  cacheDir,
}: {
  fontDir: string
  cacheDir: string
}): (svgFile: string) => string {
  const fontFiles = [
    'SourceHanSansJP-Regular.otf',
    'SourceHanSansJP-Bold.otf',
    'NOTONOTO35HS-Regular.ttf',
  ].map(name => path.join(fontDir, name))

  return svgFile => {
    const source = fs.readFileSync(svgFile)
    // The fonts and the scale are part of the picture, so part of the name
    const key = crypto
      .createHash('sha1')
      .update(source)
      .update(`${SCALE}:${fontFiles.map(file => path.basename(file)).join(',')}`)
      .digest('hex')
    const png = path.join(cacheDir, `svg-${key}.png`)
    if (fs.existsSync(png)) {
      return png
    }

    const resvg = new Resvg(source, {
      font: {
        loadSystemFonts: false,
        fontFiles,
        // The SVGs of a book name macOS and Windows fonts first and end on a generic family
        defaultFontFamily: 'Source Han Sans JP',
        sansSerifFamily: 'Source Han Sans JP',
        monospaceFamily: 'NOTONOTO35 HS',
      },
      fitTo: { mode: 'zoom', value: SCALE },
    })
    fs.mkdirSync(cacheDir, { recursive: true })
    // Write to a name of its own first so that a build that stops halfway leaves no broken PNG behind
    const partial = `${png}.${process.pid}.tmp`
    fs.writeFileSync(partial, resvg.render().asPng())
    fs.renameSync(partial, png)
    return png
  }
}
