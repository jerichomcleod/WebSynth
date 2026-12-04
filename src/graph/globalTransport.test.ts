import { describe, it, expect, vi } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../test-utils/toneMocks')
  return createToneModuleMock()
})

const { installGlobalTransport } = await import('./globalTransport')
const { onGlobalTimeSignatureChange } = await import('./sequencerSync')

describe('installGlobalTransport', () => {
  it('starts/stops the shared transport from the play button, flipping its own label', async () => {
    const Tone = await import('tone')
    const transport = Tone.getTransport()
    const container = document.createElement('div')
    installGlobalTransport(container)

    const playBtn = container.querySelector('.gt-play-btn') as HTMLButtonElement
    expect(playBtn.textContent).toContain('Play')

    playBtn.click()
    expect(transport.start).toHaveBeenCalled()

    ;(transport as unknown as { state: string }).state = 'started'
    const onMock = transport.on as unknown as { mock: { calls: [string, () => void][] } }
    onMock.mock.calls.find(([event]) => event === 'start')?.[1]()
    expect(playBtn.textContent).toContain('Stop')

    playBtn.click()
    expect(transport.stop).toHaveBeenCalled()
  })

  it('sets the shared transport bpm from the bpm input, clamped to range', async () => {
    const Tone = await import('tone')
    const transport = Tone.getTransport()
    const container = document.createElement('div')
    installGlobalTransport(container)

    const inputs = container.querySelectorAll<HTMLInputElement>('.gt-input')
    const bpmInput = inputs[0]
    bpmInput.value = '1000'
    bpmInput.dispatchEvent(new Event('change'))
    expect(transport.bpm.value).toBe(300)
  })

  it('sets the shared transport time signature and notifies listeners', async () => {
    const Tone = await import('tone')
    const transport = Tone.getTransport()
    const container = document.createElement('div')
    installGlobalTransport(container)

    const cb = vi.fn()
    onGlobalTimeSignatureChange(cb)

    const inputs = container.querySelectorAll<HTMLInputElement>('.gt-input')
    const tsInput = inputs[1]
    tsInput.value = '3'
    tsInput.dispatchEvent(new Event('change'))

    expect(transport.timeSignature).toBe(3)
    expect(cb).toHaveBeenCalled()
  })
})
