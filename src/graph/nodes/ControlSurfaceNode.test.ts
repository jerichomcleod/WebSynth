import { describe, it, expect, vi } from 'vitest'

vi.mock('tone', async () => {
  const { createToneModuleMock } = await import('../../test-utils/toneMocks')
  return createToneModuleMock()
})

const { ControlSurfaceNode } = await import('./ControlSurfaceNode')

function signalValue(node: InstanceType<typeof ControlSurfaceNode>, slot: number): number {
  return (node.getAudioOutput(slot) as unknown as { value: number }).value
}

describe('ControlSurfaceNode', () => {
  it('starts with 2 independently-wireable outputs', () => {
    const node = new ControlSurfaceNode()
    expect(node.outputs).toHaveLength(2)
    expect(node.outputs[0].type).toBe('cv')
    expect(node.outputs[1].type).toBe('cv')
  })

  it('grows and shrinks its outputs/widgets when the count widget changes', () => {
    const node = new ControlSurfaceNode()
    const countWidget = node.widgets!.find(w => w.name === 'count')!

    countWidget.callback!(5)
    expect(node.outputs).toHaveLength(5)
    expect(node.widgets!.filter(w => w.name.startsWith('value')).length).toBe(5)

    countWidget.callback!(1)
    expect(node.outputs).toHaveLength(1)
    expect(node.widgets!.filter(w => w.name.startsWith('value')).length).toBe(1)
  })

  it('keeps each control independent, driving its own output signal', () => {
    const node = new ControlSurfaceNode()
    node.size = [200, 300]
    node.widgets!.find(w => w.name === 'style')!.callback!('slider')
    const valueWidgets = node.widgets!.filter(w => w.name.startsWith('value')) as unknown as {
      mouse(e: { type: string }, pos: [number, number], n: unknown): boolean
    }[]

    valueWidgets[0].mouse({ type: 'pointerdown' }, [196, 0], node)
    valueWidgets[1].mouse({ type: 'pointerdown' }, [4, 0], node)

    expect(signalValue(node, 0)).toBeCloseTo(1, 1)
    expect(signalValue(node, 1)).toBeCloseTo(0, 1)
  })

  it('preserves an existing control\'s signal identity (and value) across a style change', () => {
    const node = new ControlSurfaceNode()
    const signalBefore = node.getAudioOutput(0)
    const styleWidget = node.widgets!.find(w => w.name === 'style')!

    styleWidget.callback!('slider')

    expect(node.getAudioOutput(0)).toBe(signalBefore)
  })

  it('disposes a removed control\'s signal', () => {
    const node = new ControlSurfaceNode()
    const removedSignal = node.getAudioOutput(1) as unknown as { dispose: ReturnType<typeof vi.fn> }
    const countWidget = node.widgets!.find(w => w.name === 'count')!

    countWidget.callback!(1)

    expect(removedSignal.dispose).toHaveBeenCalled()
  })
})
