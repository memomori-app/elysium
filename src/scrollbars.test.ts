import { afterEach, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import '../assets/css/scrollbars.css'

afterEach(() => document.body.replaceChildren())

function block(color: string) {
  const element = document.createElement('div')
  element.style.cssText = `height: 40px; color: ${color}`
  document.body.append(element)
  return element
}

test('a hovered thumb ignores the text color, since Chrome 123 hangs transitioning a currentColor mix', async () => {
  const red = block('red')
  const blue = block('blue')

  await userEvent.hover(red)
  const onRed = getComputedStyle(red).scrollbarColor
  await userEvent.hover(blue)

  expect(onRed).not.toBe('rgba(0, 0, 0, 0) rgba(0, 0, 0, 0)')
  expect(getComputedStyle(blue).scrollbarColor).toBe(onRed)
})
