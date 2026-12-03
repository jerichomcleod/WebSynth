/**
 * Catmull-Rom spline helpers: turn an ordered list of control points into a
 * smooth path, and sample positions along it at constant arc-length speed.
 */

export interface Point {
  x: number
  y: number
}

const SAMPLES_PER_SEGMENT = 20

function catmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  )
}

function catmullRomPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  return {
    x: catmullRom1D(p0.x, p1.x, p2.x, p3.x, t),
    y: catmullRom1D(p0.y, p1.y, p2.y, p3.y, t),
  }
}

/**
 * Densely samples a smooth curve through `points`, in order.
 *
 * With `closed` false (default), endpoints are clamped (not looped) — the
 * curve starts at points[0] and ends at the last point, for a "there and
 * back" path. With `closed` true, the curve wraps around through an extra
 * segment connecting the last point back to the first, with no seam, for a
 * continuous circuit.
 */
export function sampleSpline(
  points: Point[],
  samplesPerSegment = SAMPLES_PER_SEGMENT,
  closed = false,
): Point[] {
  const n = points.length
  if (n === 0) return []
  if (n === 1) return [{ ...points[0] }]

  const segCount = closed ? n : n - 1
  const at = (i: number): Point =>
    closed ? points[((i % n) + n) % n] : points[Math.max(0, Math.min(n - 1, i))]

  const out: Point[] = []
  for (let seg = 0; seg < segCount; seg++) {
    const p0 = at(seg - 1)
    const p1 = at(seg)
    const p2 = at(seg + 1)
    const p3 = at(seg + 2)
    // Open paths need one extra sample on the final segment to land exactly
    // on the last point; closed paths have no final segment — they wrap.
    const isLastSeg = seg === segCount - 1
    const stepsInSeg = (!closed && isLastSeg) ? samplesPerSegment + 1 : samplesPerSegment
    for (let i = 0; i < stepsInSeg; i++) {
      out.push(catmullRomPoint(p0, p1, p2, p3, i / samplesPerSegment))
    }
  }
  return out
}

/** Cumulative Euclidean arc length at each sample, starting at 0. */
export function arcLengths(samples: Point[]): number[] {
  const cum = [0]
  for (let i = 1; i < samples.length; i++) {
    const dx = samples[i].x - samples[i - 1].x
    const dy = samples[i].y - samples[i - 1].y
    cum.push(cum[i - 1] + Math.hypot(dx, dy))
  }
  return cum
}

/** Interpolates the position at `fraction` (0–1) of the total arc length. */
export function pointAtFraction(samples: Point[], cumLengths: number[], fraction: number): Point {
  if (samples.length === 0) return { x: 0.5, y: 0.5 }
  if (samples.length === 1) return { ...samples[0] }

  const total = cumLengths[cumLengths.length - 1]
  if (total === 0) return { ...samples[0] }

  const target = Math.max(0, Math.min(1, fraction)) * total

  let lo = 0
  let hi = cumLengths.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (cumLengths[mid] < target) lo = mid + 1
    else hi = mid
  }
  const i = Math.max(1, lo)
  const segLen = cumLengths[i] - cumLengths[i - 1]
  const localT = segLen === 0 ? 0 : (target - cumLengths[i - 1]) / segLen
  const a = samples[i - 1]
  const b = samples[i]
  return { x: a.x + (b.x - a.x) * localT, y: a.y + (b.y - a.y) * localT }
}
