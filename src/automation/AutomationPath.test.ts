import { describe, it, expect } from 'vitest'
import { AutomationPath } from './AutomationPath'

describe('AutomationPath', () => {
  it('stores initial points without aliasing the input array', () => {
    const input = [{ x: 0, y: 0 }, { x: 1, y: 1 }]
    const path = new AutomationPath(input)
    input[0].x = 99
    expect(path.getPoints()[0].x).toBe(0)
  })

  describe('addPoint', () => {
    it('appends to the end and returns its index', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }])
      const index = path.addPoint(0.5, 0.5)
      expect(index).toBe(1)
      expect(path.getPoints()).toEqual([{ x: 0, y: 0 }, { x: 0.5, y: 0.5 }])
    })
  })

  describe('movePoint', () => {
    it('updates the point at the given index', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 1 }])
      path.movePoint(1, 0.3, 0.4)
      expect(path.getPoints()[1]).toEqual({ x: 0.3, y: 0.4 })
    })

    it('ignores out-of-range indices', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }])
      path.movePoint(5, 0.3, 0.4)
      expect(path.getPoints()).toEqual([{ x: 0, y: 0 }])
    })
  })

  describe('removePoint', () => {
    it('removes the point at the given index', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 0.5, y: 0.5 }, { x: 1, y: 1 }])
      path.removePoint(1)
      expect(path.getPoints()).toEqual([{ x: 0, y: 0 }, { x: 1, y: 1 }])
    })

    it('refuses to remove the last remaining point', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }])
      path.removePoint(0)
      expect(path.getPoints()).toEqual([{ x: 0, y: 0 }])
    })
  })

  describe('insertOnPath', () => {
    it('inserts between the two points of the nearest segment', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 0 }])
      const index = path.insertOnPath(0.5, 0, 0.1)
      expect(index).toBe(1)
      expect(path.getPoints()).toEqual([{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 1, y: 0 }])
    })

    it('rejects a click far from the path', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 0 }])
      const index = path.insertOnPath(0.5, 0.9, 0.1)
      expect(index).toBe(-1)
      expect(path.getPoints()).toHaveLength(2)
    })

    it('adds a point directly when fewer than 2 points exist', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }])
      const index = path.insertOnPath(0.5, 0.5, 0.1)
      expect(index).toBe(1)
    })
  })

  describe('positionAtPhase', () => {
    it('is at the start point at phase 0 and 1 (round trip)', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 1 }])
      const start = path.positionAtPhase(0, false)
      expect(start.x).toBeCloseTo(0)
      expect(start.y).toBeCloseTo(0)
    })

    it('reaches the far point at the midpoint of the cycle', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 1 }])
      const mid = path.positionAtPhase(0.5, false)
      expect(mid.x).toBeCloseTo(1)
      expect(mid.y).toBeCloseTo(1)
    })

    it('returns home by the end of the cycle', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 1 }])
      const end = path.positionAtPhase(0.999, false)
      expect(end.x).toBeCloseTo(0, 1)
      expect(end.y).toBeCloseTo(0, 1)
    })

    it('reverse flips which half of the cycle goes outward first', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 1 }])
      const forward = path.positionAtPhase(0.25, false)
      const reversed = path.positionAtPhase(0.25, true)
      expect(forward.x).toBeCloseTo(0.5)
      expect(reversed.x).toBeCloseTo(0.5)
      // At the same phase, reverse should be on the opposite leg of the trip.
      const forwardLater = path.positionAtPhase(0.75, false)
      expect(reversed.x).toBeCloseTo(forwardLater.x)
    })

    it('wraps phase values outside [0, 1]', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 1 }])
      const a = path.positionAtPhase(0.25, false)
      const b = path.positionAtPhase(1.25, false)
      expect(b.x).toBeCloseTo(a.x)
    })
  })

  describe('closed (loop) mode', () => {
    it('defaults to open', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 1 }])
      expect(path.isClosed()).toBe(false)
    })

    it('setClosed toggles isClosed and reports it', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }])
      path.setClosed(true)
      expect(path.isClosed()).toBe(true)
    })

    it('cycles continuously forward instead of ping-ponging', () => {
      const points = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]
      const openPath = new AutomationPath(points)
      const closedPath = new AutomationPath(points)
      closedPath.setClosed(true)

      // At phase 0.75, an open (ping-pong) path is on its way back toward
      // the start, while a closed loop keeps advancing around the circuit —
      // so the two should land in different places.
      const openPos = openPath.positionAtPhase(0.75, false)
      const closedPos = closedPath.positionAtPhase(0.75, false)
      expect(Math.hypot(openPos.x - closedPos.x, openPos.y - closedPos.y)).toBeGreaterThan(0.1)

      // And the closed loop's phase maps directly onto its arc-length fraction.
      const atFraction = closedPath.positionAtFraction(0.75)
      expect(closedPos.x).toBeCloseTo(atFraction.x)
      expect(closedPos.y).toBeCloseTo(atFraction.y)
    })

    it('reverse runs the loop backward', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }])
      path.setClosed(true)
      const forward = path.positionAtPhase(0.25, false)
      const reversed = path.positionAtPhase(0.25, true)
      const atThreeQuarter = path.positionAtFraction(0.75)
      expect(reversed.x).toBeCloseTo(atThreeQuarter.x)
      expect(reversed.y).toBeCloseTo(atThreeQuarter.y)
      expect(reversed.x).not.toBeCloseTo(forward.x, 0)
    })

    it('insertOnPath can target the closing segment, back to the first point', () => {
      const path = new AutomationPath([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }])
      path.setClosed(true)
      // Midpoint of the closing segment from (1,1) back to (0,0).
      const index = path.insertOnPath(0.5, 0.5, 0.2)
      expect(index).toBe(3) // appended after the last point, before the implicit wrap
      expect(path.getPoints()).toHaveLength(4)
    })
  })
})
