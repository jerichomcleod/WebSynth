import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { LGraphNode } from '@comfyorg/litegraph'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { RecorderNode } = await import('./RecorderNode')

function widget(node: LGraphNode, name: string) {
  return node.widgets!.find(w => w.name === name)!
}

describe('RecorderNode', () => {
  let createObjectURL: ReturnType<typeof vi.fn>
  let revokeObjectURL: ReturnType<typeof vi.fn>

  beforeEach(() => {
    createObjectURL = vi.fn().mockReturnValue('blob:mock')
    revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts recording via the start-recording button', async () => {
    const node = new RecorderNode()
    const recorder = node.getAudioInput() as unknown as { start: ReturnType<typeof vi.fn> }
    await widget(node, 'start recording').callback!(undefined)
    expect(recorder.start).toHaveBeenCalled()
  })

  it('stops and downloads the recording via the stop button', async () => {
    const node = new RecorderNode()
    const recorder = node.getAudioInput() as unknown as {
      start: ReturnType<typeof vi.fn>
      stop: ReturnType<typeof vi.fn>
    }
    await widget(node, 'start recording').callback!(undefined)
    await widget(node, 'stop + download').callback!(undefined)
    expect(recorder.stop).toHaveBeenCalled()
    expect(createObjectURL).toHaveBeenCalled()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock')
  })
})
