import { renderAsync } from '@resvg/resvg-js'
import { expect, test } from 'vitest'
import { encodePng } from './png.ts'

test('a card keeps the colors resvg would write, half-transparent ones too', async () => {
  const drawn = await renderAsync(
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="64"><linearGradient id="g"><stop stop-color="#c83264"/><stop offset="1" stop-color="#1964fa" stop-opacity="0"/></linearGradient><rect width="256" height="32" fill="url(#g)"/><rect y="32" width="128" height="32" fill="#c83264"/></svg>',
  )
  const png = await encodePng(drawn.pixels, drawn.width, drawn.height)
  const again = async (image: Buffer) =>
    (
      await renderAsync(
        `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="64"><image width="256" height="64" href="data:image/png;base64,${image.toString('base64')}"/></svg>`,
      )
    ).pixels
  expect(await again(png)).toEqual(await again(drawn.asPng()))
})
