import { sampleSpline, arcLengths, pointAtFraction } from './Spline'
import type { Point } from './Spline'

/**
 * An ordered set of 2D control points, smoothed into a spline, that a
 * playhead can be driven along. Point 0 is the "home" position the
 * automation returns to at the start/end of each cycle.
 */
export class AutomationPath {
  private points: Point[]
  private samples: Point[] = []
  private cumLengths: number[] = []
  private closed = false

  constructor(initialPoints: Point[]) {
    this.points = initialPoints.map(p => ({ ...p }))
    this.recompute()
  }

  getPoints(): Point[] {
    return this.points.map(p => ({ ...p }))
  }

  isClosed(): boolean {
    return this.closed
  }

  /** Switches between an open "there and back" path and a closed circuit. */
  setClosed(closed: boolean): void {
    this.closed = closed
    this.recompute()
  }

  getSamples(): Point[] {
    return this.samples
  }

  addPoint(x: number, y: number): number {
    this.points.push({ x, y })
    this.recompute()
    return this.points.length - 1
  }

  movePoint(index: number, x: number, y: number): void {
    if (index < 0 || index >= this.points.length) return
    this.points[index] = { x, y }
    this.recompute()
  }

  /** Removes a point. Refuses to drop the last remaining point. */
  removePoint(index: number): void {
    if (this.points.length <= 1) return
    if (index < 0 || index >= this.points.length) return
    this.points.splice(index, 1)
    this.recompute()
  }

  /**
   * Inserts a new point at (x, y), at the correct position in the sequence
   * for a spot that close to the existing curve. Returns the new point's
   * index, or -1 if (x, y) is farther than `maxDistance` from the path.
   */
  insertOnPath(x: number, y: number, maxDistance: number): number {
    if (this.points.length < 2) {
      return this.addPoint(x, y)
    }

    let bestDist = Infinity
    let bestSampleIndex = -1
    for (let i = 0; i < this.samples.length; i++) {
      const d = Math.hypot(this.samples[i].x - x, this.samples[i].y - y)
      if (d < bestDist) {
        bestDist = d
        bestSampleIndex = i
      }
    }
    if (bestSampleIndex === -1 || bestDist > maxDistance) return -1

    // A closed path has one segment per point (the last wraps back to the
    // first); an open path has one fewer segment than points.
    const segCount = this.closed ? this.points.length : this.points.length - 1
    const samplesPerSeg = this.closed
      ? this.samples.length / segCount
      : (this.samples.length - 1) / segCount
    const segIndex = Math.min(segCount - 1, Math.floor(bestSampleIndex / samplesPerSeg))
    const insertIndex = segIndex + 1

    this.points.splice(insertIndex, 0, { x, y })
    this.recompute()
    return insertIndex
  }

  positionAtFraction(fraction: number): Point {
    if (this.points.length === 0) return { x: 0.5, y: 0.5 }
    if (this.points.length === 1) return { ...this.points[0] }
    return pointAtFraction(this.samples, this.cumLengths, fraction)
  }

  /**
   * Position along the cycle at the given phase. `phase` (0–1, wraps) offsets
   * the start of the cycle; `reverse` flips the direction of travel.
   *
   * An open path has a start and an end, so it ping-pongs: forward from
   * point 0 to the last point, then back again. A closed path has no end to
   * bounce off of — it just cycles around the circuit continuously.
   */
  positionAtPhase(phase: number, reverse: boolean): Point {
    const wrapped = ((phase % 1) + 1) % 1
    const effective = reverse ? 1 - wrapped : wrapped
    if (this.closed) return this.positionAtFraction(effective)
    const triangle = effective < 0.5 ? effective * 2 : 2 - effective * 2
    return this.positionAtFraction(triangle)
  }

  private recompute(): void {
    this.samples = sampleSpline(this.points, undefined, this.closed)
    this.cumLengths = arcLengths(this.samples)
  }
}
