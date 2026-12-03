import { describe, it, expect } from 'vitest'
import { sampleSpline, arcLengths, pointAtFraction } from './Spline'
import type { Point } from './Spline'

describe('sampleSpline', () => {
  it('returns empty for no points', () => {
    expect(sampleSpline([])).toEqual([])
  })

  it('returns the single point unchanged', () => {
    expect(sampleSpline([{ x: 0.3, y: 0.7 }])).toEqual([{ x: 0.3, y: 0.7 }])
  })

  it('starts and ends exactly at the given points', () => {
    const points: Point[] = [{ x: 0.1, y: 0.2 }, { x: 0.5, y: 0.9 }, { x: 0.8, y: 0.1 }]
    const samples = sampleSpline(points)
    expect(samples[0].x).toBeCloseTo(points[0].x)
    expect(samples[0].y).toBeCloseTo(points[0].y)
    expect(samples[samples.length - 1].x).toBeCloseTo(points[2].x)
    expect(samples[samples.length - 1].y).toBeCloseTo(points[2].y)
  })

  it('passes through intermediate control points', () => {
    const points: Point[] = [{ x: 0, y: 0 }, { x: 0.5, y: 1 }, { x: 1, y: 0 }]
    const samples = sampleSpline(points, 10)
    // The sample at t=0 of the second segment should equal the middle point.
    const midIndex = samples.findIndex(p => Math.abs(p.x - 0.5) < 1e-6 && Math.abs(p.y - 1) < 1e-6)
    expect(midIndex).toBeGreaterThanOrEqual(0)
  })

  it('two points produces a straight line', () => {
    const samples = sampleSpline([{ x: 0, y: 0 }, { x: 1, y: 1 }], 4)
    for (const p of samples) {
      expect(p.x).toBeCloseTo(p.y)
    }
  })

  describe('closed', () => {
    it('adds a wraparound segment connecting the last point back to the first', () => {
      const points: Point[] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]
      const open = sampleSpline(points, 10, false)
      const closed = sampleSpline(points, 10, true)
      // Closed has one more segment (n) than open (n-1), at the same density.
      expect(closed.length).toBe(open.length + 10 - 1)
    })

    it('has no seam — the sample just before wrap and the first sample are close', () => {
      const points: Point[] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.5, y: 1 }]
      const samples = sampleSpline(points, 20, true)
      // The loop never actually lands back on points[0] exactly (Catmull-Rom
      // interpolates strictly between points), but it approaches closely.
      const last = samples[samples.length - 1]
      const first = samples[0]
      expect(Math.hypot(last.x - first.x, last.y - first.y)).toBeLessThan(0.5)
    })

    it('still passes through every control point', () => {
      const points: Point[] = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.5, y: 0.9 }]
      const samples = sampleSpline(points, 20, true)
      for (const cp of points) {
        const found = samples.some(p => Math.hypot(p.x - cp.x, p.y - cp.y) < 1e-6)
        expect(found).toBe(true)
      }
    })
  })
})

describe('arcLengths', () => {
  it('starts at zero', () => {
    expect(arcLengths([{ x: 0, y: 0 }, { x: 1, y: 0 }])[0]).toBe(0)
  })

  it('accumulates straight-line distance', () => {
    const cum = arcLengths([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }])
    expect(cum).toEqual([0, 3, 7])
  })
})

describe('pointAtFraction', () => {
  const samples: Point[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }]
  const cum = arcLengths(samples)

  it('returns the start at fraction 0', () => {
    expect(pointAtFraction(samples, cum, 0)).toEqual({ x: 0, y: 0 })
  })

  it('returns the end at fraction 1', () => {
    expect(pointAtFraction(samples, cum, 1)).toEqual({ x: 10, y: 0 })
  })

  it('interpolates at the midpoint', () => {
    const p = pointAtFraction(samples, cum, 0.5)
    expect(p.x).toBeCloseTo(5)
  })

  it('clamps fractions outside [0, 1]', () => {
    expect(pointAtFraction(samples, cum, -1)).toEqual({ x: 0, y: 0 })
    expect(pointAtFraction(samples, cum, 2)).toEqual({ x: 10, y: 0 })
  })

  it('handles a single sample', () => {
    expect(pointAtFraction([{ x: 0.4, y: 0.6 }], [0], 0.5)).toEqual({ x: 0.4, y: 0.6 })
  })

  it('handles zero-length paths (coincident points)', () => {
    const coincident: Point[] = [{ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }]
    expect(pointAtFraction(coincident, arcLengths(coincident), 0.7)).toEqual({ x: 0.5, y: 0.5 })
  })
})
