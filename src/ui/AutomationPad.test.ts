import { describe, it, expect, vi } from 'vitest'
import { AutomationPad, PAD_FALLBACK_SIZE_PX } from './AutomationPad'

function makeContainer(): HTMLElement {
  const div = document.createElement('div')
  document.body.appendChild(div)
  return div
}

function makePad(): { pad: AutomationPad; container: HTMLElement } {
  const container = makeContainer()
  const pad = new AutomationPad(container)
  pad.mount()
  return { pad, container }
}

function pointerDown(el: Element, opts: Partial<PointerEventInit> = {}): void {
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, ...opts }))
}
function pointerUp(el: Element, opts: Partial<PointerEventInit> = {}): void {
  el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, ...opts }))
}
function pointerMove(el: Element, opts: Partial<PointerEventInit> = {}): void {
  el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, ...opts }))
}

// jsdom gives every element a zeroed getBoundingClientRect, so the pad's
// normalized coordinates fall back to PAD_FALLBACK_SIZE_PX (see toNormalized).
const SIZE = PAD_FALLBACK_SIZE_PX

// ─── Rendering ───────────────────────────────────────────────────────────────

describe('AutomationPad rendering', () => {
  it('renders two default points', () => {
    const { container } = makePad()
    expect(container.querySelectorAll('.am-point')).toHaveLength(2)
  })

  it('marks the first point as home', () => {
    const { container } = makePad()
    expect(container.querySelector('.am-point-home')).not.toBeNull()
  })

  it('renders a path "d" attribute through the points', () => {
    const { container } = makePad()
    const path = container.querySelector('[data-region="path"]')!
    expect(path.getAttribute('d')).toMatch(/^M /)
  })

  it('defaults the X and Y selects to different parameters', () => {
    const { container } = makePad()
    const x = container.querySelector<HTMLSelectElement>('[data-action="param-x"]')!
    const y = container.querySelector<HTMLSelectElement>('[data-action="param-y"]')!
    expect(x.value).not.toBe('')
    expect(y.value).not.toBe('')
    expect(x.value).not.toBe(y.value)
  })

  it('shows a readout with both parameter labels', () => {
    const { container } = makePad()
    const readout = container.querySelector('[data-region="readout"]')!
    const x = container.querySelector<HTMLSelectElement>('[data-action="param-x"]')!
    expect(readout.textContent).toContain(x.selectedOptions[0].textContent)
  })
})

// ─── Point editing ───────────────────────────────────────────────────────────

describe('AutomationPad point editing', () => {
  it('deletes a point on click without drag', () => {
    const { container } = makePad()
    const point = container.querySelector<HTMLElement>('.am-point[data-index="0"]')!
    pointerDown(point, { clientX: 60, clientY: 240, pointerId: 1 })
    const pad = container.querySelector('[data-region="pad"]')!
    pointerUp(pad, { clientX: 60, clientY: 240, pointerId: 1 })
    expect(container.querySelectorAll('.am-point')).toHaveLength(1)
  })

  it('refuses to delete the last remaining point', () => {
    const { container } = makePad()
    const padEl = container.querySelector<HTMLElement>('[data-region="pad"]')!

    // Delete point 0.
    pointerDown(container.querySelector('.am-point[data-index="0"]')!, { clientX: 60, clientY: 240 })
    pointerUp(padEl, { clientX: 60, clientY: 240 })
    expect(container.querySelectorAll('.am-point')).toHaveLength(1)

    // Try to delete the only remaining point.
    pointerDown(container.querySelector('.am-point[data-index="0"]')!, { clientX: 240, clientY: 60 })
    pointerUp(padEl, { clientX: 240, clientY: 60 })
    expect(container.querySelectorAll('.am-point')).toHaveLength(1)
  })

  it('moves a point when dragged beyond the click threshold', () => {
    const { container } = makePad()
    const padEl = container.querySelector<HTMLElement>('[data-region="pad"]')!
    const point = container.querySelector<HTMLElement>('.am-point[data-index="0"]')!

    pointerDown(point, { clientX: 60, clientY: 240, pointerId: 2 })
    pointerMove(padEl, { clientX: 150, clientY: 150, pointerId: 2 })
    pointerUp(padEl, { clientX: 150, clientY: 150, pointerId: 2 })

    expect(container.querySelectorAll('.am-point')).toHaveLength(2)
    const moved = container.querySelector<HTMLElement>('.am-point[data-index="0"]')!
    expect(moved.style.left).toBe(`${(150 / SIZE) * 100}%`)
    expect(moved.style.top).toBe(`${(150 / SIZE) * 100}%`)
  })

  it('adds a point when clicking near the path', () => {
    const { container } = makePad()
    const padEl = container.querySelector<HTMLElement>('[data-region="pad"]')!
    // Default points are (0.2, 0.8) and (0.8, 0.2) — a straight line through
    // the center, so clicking dead center lands right on the path.
    pointerDown(padEl, { clientX: SIZE / 2, clientY: SIZE / 2 })
    pointerUp(padEl, { clientX: SIZE / 2, clientY: SIZE / 2 })
    expect(container.querySelectorAll('.am-point')).toHaveLength(3)
  })

  it('does nothing when clicking far from the path', () => {
    const { container } = makePad()
    const padEl = container.querySelector<HTMLElement>('[data-region="pad"]')!
    pointerDown(padEl, { clientX: 5, clientY: 5 })
    pointerUp(padEl, { clientX: 5, clientY: 5 })
    expect(container.querySelectorAll('.am-point')).toHaveLength(2)
  })
})

// ─── Controls ────────────────────────────────────────────────────────────────

describe('AutomationPad controls', () => {
  it('updates the axis label when the X parameter changes', () => {
    const { container } = makePad()
    const select = container.querySelector<HTMLSelectElement>('[data-action="param-x"]')!
    select.value = 'master-volume'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    expect(container.querySelector('[data-region="axis-x"]')!.textContent).toContain('Master Volume')
  })

  it('toggles the enable button label and class', () => {
    const { container } = makePad()
    const btn = container.querySelector<HTMLButtonElement>('[data-action="enable"]')!
    btn.dispatchEvent(new Event('click', { bubbles: true }))
    expect(btn.classList.contains('am-enable-btn-active')).toBe(true)
    btn.dispatchEvent(new Event('click', { bubbles: true }))
    expect(btn.classList.contains('am-enable-btn-active')).toBe(false)
  })

  it('updates the phase readout on input', () => {
    const { container } = makePad()
    const phase = container.querySelector<HTMLInputElement>('[data-action="phase"]')!
    phase.value = '0.25'
    phase.dispatchEvent(new Event('input', { bubbles: true }))
    expect(container.querySelector('[data-for="phase"]')!.textContent).toBe('25%')
  })

  it('closes the drawn path and switches to loop traversal when Loop is checked', () => {
    const { pad, container } = makePad()
    const loop = container.querySelector<HTMLInputElement>('[data-action="loop"]')!
    loop.checked = true
    loop.dispatchEvent(new Event('change', { bubbles: true }))

    expect(pad['path'].isClosed()).toBe(true)
    const path = container.querySelector('[data-region="path"]')!
    expect(path.getAttribute('d')).toMatch(/Z$/)
  })
})

// ─── Value mapping ───────────────────────────────────────────────────────────

describe('AutomationPad value mapping', () => {
  it('maps the resting position to the selected parameter ranges', () => {
    const { pad, container } = makePad()
    const cb = vi.fn()
    pad.setOnValuesChange(cb)

    // Re-trigger a rest-state refresh via a no-op reverse toggle.
    const reverseInput = container.querySelector<HTMLInputElement>('[data-action="reverse"]')!
    reverseInput.checked = false
    reverseInput.dispatchEvent(new Event('change', { bubbles: true }))

    expect(cb).toHaveBeenCalled()
    const [, xVal, , yVal] = cb.mock.calls[cb.mock.calls.length - 1]
    // Default point 0 is (0.2, 0.8); default params are osc1-detune [-100,100]
    // and osc1-volume [0,1], with Y inverted so top of the pad is max.
    expect(xVal).toBeCloseTo(-60)
    expect(yVal).toBeCloseTo(0.2)
  })

  it('fires updated values at the midpoint of the cycle via computeFrame', () => {
    const { pad } = makePad()
    const cb = vi.fn()
    pad.setOnValuesChange(cb)
    pad['computeFrame'](pad['durationSec'] / 2)
    const [, xVal] = cb.mock.calls[cb.mock.calls.length - 1]
    // At the cycle's midpoint the playhead is at the far point (0.8, 0.2).
    expect(xVal).toBeCloseTo(-100 + 0.8 * 200)
  })
})
