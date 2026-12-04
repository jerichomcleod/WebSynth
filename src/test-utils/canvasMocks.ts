import { vi } from 'vitest'

/** Minimal CanvasRenderingContext2D stand-in for testing onDrawForeground — jsdom has no real 2D canvas backend. */
export interface FakeCtx {
  fillStyle: string
  strokeStyle: string
  lineWidth: number
  fillRect: ReturnType<typeof vi.fn>
  beginPath: ReturnType<typeof vi.fn>
  moveTo: ReturnType<typeof vi.fn>
  lineTo: ReturnType<typeof vi.fn>
  stroke: ReturnType<typeof vi.fn>
}

export function createFakeCtx(): FakeCtx {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
  }
}
