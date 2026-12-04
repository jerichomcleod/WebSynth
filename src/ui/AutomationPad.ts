import type { Point } from '../automation/Spline'
import { AutomationPath } from '../automation/AutomationPath'
import { AUTOMATION_TARGETS } from '../automation/AutomationParams'
import type { AutomationTarget } from '../automation/AutomationParams'

const DEFAULT_POINTS: Point[] = [{ x: 0.2, y: 0.8 }, { x: 0.8, y: 0.2 }]
const DEFAULT_DURATION_SEC = 4
const POINT_HIT_RADIUS_PX = 16
const MOVE_THRESHOLD_PX = 3
/** Used to normalize pointer coordinates when the pad hasn't been laid out (e.g. in tests). */
const PAD_FALLBACK_SIZE_PX = 300

export type ValuesChangeCallback = (
  paramXId: string,
  xValue: number,
  paramYId: string,
  yValue: number,
) => void

export interface AutomationPadState {
  points: Point[]
  closed: boolean
  durationSec: number
  phase: number
  reverse: boolean
  paramXId: string
  paramYId: string
}

type DragState = {
  index: number
  moved: boolean
  startClientX: number
  startClientY: number
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

/**
 * XY automation pad: pick two parameters, draw a smoothed path between
 * cartesian points, and sweep a playhead back and forth along it, reading
 * off each axis's parameter value as it goes.
 */
export class AutomationPad {
  private container: HTMLElement
  private targets: AutomationTarget[]
  private path: AutomationPath

  private paramXId: string
  private paramYId: string
  private durationSec = DEFAULT_DURATION_SEC
  private phase = 0
  private reverse = false
  private enabled = false

  private rafId: number | null = null
  private cycleStartMs = 0
  private dragState: DragState | null = null
  private onValuesChange?: ValuesChangeCallback

  private padEl: HTMLElement | null = null
  private pathEl: SVGPathElement | null = null
  private pointsEl: HTMLElement | null = null
  private playheadEl: HTMLElement | null = null
  private readoutEl: HTMLElement | null = null
  private axisXEl: HTMLElement | null = null
  private axisYEl: HTMLElement | null = null

  constructor(container: HTMLElement, targets: AutomationTarget[] = AUTOMATION_TARGETS) {
    this.container = container
    this.targets = targets
    this.path = new AutomationPath(DEFAULT_POINTS)
    this.paramXId = targets[0]?.id ?? ''
    this.paramYId = targets[1]?.id ?? targets[0]?.id ?? ''
  }

  setOnValuesChange(cb: ValuesChangeCallback): void {
    this.onValuesChange = cb
  }

  mount(): void {
    this.container.innerHTML = this.buildHTML()

    this.padEl = this.container.querySelector('[data-region="pad"]')
    this.pathEl = this.container.querySelector<SVGPathElement>('[data-region="path"]')
    this.pointsEl = this.container.querySelector('[data-region="points"]')
    this.playheadEl = this.container.querySelector('[data-region="playhead"]')
    this.readoutEl = this.container.querySelector('[data-region="readout"]')
    this.axisXEl = this.container.querySelector('[data-region="axis-x"]')
    this.axisYEl = this.container.querySelector('[data-region="axis-y"]')

    this.container.addEventListener('change', this.handleChange)
    this.container.addEventListener('input', this.handleInput)
    this.container.addEventListener('click', this.handleClick)
    this.padEl?.addEventListener('pointerdown', this.handlePadPointerDown)

    this.renderPath()
    this.renderPoints()
    this.updateAxisLabels()
    this.refreshRestState()
  }

  /** Re-emits the current resting-state position — e.g. after a caller changes target ranges externally. */
  refresh(): void {
    this.refreshRestState()
  }

  getState(): AutomationPadState {
    return {
      points: this.path.getPoints(),
      closed: this.path.isClosed(),
      durationSec: this.durationSec,
      phase: this.phase,
      reverse: this.reverse,
      paramXId: this.paramXId,
      paramYId: this.paramYId,
    }
  }

  /** Restores a saved path/playback state and rebuilds the DOM to match (same as a fresh `mount()`). */
  setState(state: AutomationPadState): void {
    this.path = new AutomationPath(state.points)
    this.path.setClosed(state.closed)
    this.durationSec = state.durationSec
    this.phase = state.phase
    this.reverse = state.reverse
    this.paramXId = state.paramXId
    this.paramYId = state.paramYId
    this.mount()
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    const btn = this.container.querySelector<HTMLButtonElement>('[data-action="enable"]')
    if (btn) {
      btn.textContent = enabled ? '■ Stop' : '▶ Enable'
      btn.classList.toggle('am-enable-btn-active', enabled)
    }
    if (enabled) {
      this.cycleStartMs = this.now()
      this.rafId = requestAnimationFrame(this.tick)
    } else if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
  }

  // ─── Rendering ──────────────────────────────────────────────────────────────

  private buildOptions(selectedId: string): string {
    return this.targets
      .map(t => `<option value="${t.id}" ${t.id === selectedId ? 'selected' : ''}>${t.label}</option>`)
      .join('')
  }

  private buildHTML(): string {
    return `
      <div class="am-controls">
        <label class="sd-knob-label am-select-label">
          <span>X</span>
          <select data-action="param-x">${this.buildOptions(this.paramXId)}</select>
        </label>
        <label class="sd-knob-label am-select-label">
          <span>Y</span>
          <select data-action="param-y">${this.buildOptions(this.paramYId)}</select>
        </label>
        <label class="sd-knob-label">
          <span>Time</span>
          <input type="number" min="0.1" max="60" step="0.1"
            value="${this.durationSec}" data-action="duration" class="am-number" />
          <span class="am-unit">s</span>
        </label>
        <label class="sd-knob-label">
          <span>Phase</span>
          <input type="range" min="0" max="1" step="0.01"
            value="${this.phase}" data-action="phase" />
          <output data-for="phase">${Math.round(this.phase * 100)}%</output>
        </label>
        <label class="sd-inline-label">
          <input type="checkbox" data-action="reverse" ${this.reverse ? 'checked' : ''} />
          Reverse
        </label>
        <label class="sd-inline-label">
          <input type="checkbox" data-action="loop" ${this.path.isClosed() ? 'checked' : ''} />
          Loop
        </label>
        <button class="am-enable-btn" type="button" data-action="enable">&#9654; Enable</button>
      </div>
      <div class="am-pad-row">
        <div class="am-axis-label am-axis-y" data-region="axis-y"></div>
        <div class="am-pad" data-region="pad">
          <svg class="am-pad-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
            <path class="am-pad-path" data-region="path"></path>
          </svg>
          <div class="am-points-layer" data-region="points"></div>
          <div class="am-playhead" data-region="playhead"></div>
        </div>
      </div>
      <div class="am-axis-label am-axis-x" data-region="axis-x"></div>
      <div class="am-readout" data-region="readout"></div>
    `
  }

  private renderPath(): void {
    if (!this.pathEl) return
    const samples = this.path.getSamples()
    if (samples.length < 2) {
      this.pathEl.removeAttribute('d')
      return
    }
    const d = samples
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(p.x * 100).toFixed(2)} ${(p.y * 100).toFixed(2)}`)
      .join(' ') + (this.path.isClosed() ? ' Z' : '')
    this.pathEl.setAttribute('d', d)
  }

  private renderPoints(): void {
    if (!this.pointsEl) return
    this.pointsEl.innerHTML = this.path
      .getPoints()
      .map((p, i) => `
        <div class="am-point${i === 0 ? ' am-point-home' : ''}" data-index="${i}"
          style="left:${p.x * 100}%; top:${p.y * 100}%"
          title="${i === 0 ? 'Start (drag to move, click to delete)' : `Point ${i + 1}`}"></div>
      `)
      .join('')
  }

  private renderPlayheadAt(p: Point): void {
    if (!this.playheadEl) return
    this.playheadEl.style.left = `${p.x * 100}%`
    this.playheadEl.style.top = `${p.y * 100}%`
  }

  private updateAxisLabels(): void {
    const tx = this.findTarget(this.paramXId)
    const ty = this.findTarget(this.paramYId)
    if (this.axisXEl) this.axisXEl.textContent = tx ? `← ${tx.label} →` : ''
    if (this.axisYEl) this.axisYEl.textContent = ty ? `← ${ty.label} →` : ''
  }

  private updateReadout(targetX: AutomationTarget, xVal: number, targetY: AutomationTarget, yVal: number): void {
    if (!this.readoutEl) return
    this.readoutEl.textContent = `${targetX.label}: ${targetX.format(xVal)}   ${targetY.label}: ${targetY.format(yVal)}`
  }

  /** Recomputes the resting (non-animating) playhead position and readout. */
  private refreshRestState(): void {
    if (this.enabled) return
    const pos = this.path.positionAtPhase(this.phase, this.reverse)
    this.applyPosition(pos)
  }

  private applyPosition(pos: Point): void {
    const targetX = this.findTarget(this.paramXId)
    const targetY = this.findTarget(this.paramYId)
    if (!targetX || !targetY) return
    const xVal = targetX.min + pos.x * (targetX.max - targetX.min)
    const yVal = targetY.max - pos.y * (targetY.max - targetY.min)
    this.renderPlayheadAt(pos)
    this.updateReadout(targetX, xVal, targetY, yVal)
    this.onValuesChange?.(targetX.id, xVal, targetY.id, yVal)
  }

  // ─── Animation ──────────────────────────────────────────────────────────────

  private computeFrame(elapsedSec: number): void {
    const duration = Math.max(0.05, this.durationSec)
    const rawPhase = elapsedSec / duration + this.phase
    const pos = this.path.positionAtPhase(rawPhase, this.reverse)
    this.applyPosition(pos)
  }

  private tick = (): void => {
    if (!this.enabled) return
    const elapsedSec = (this.now() - this.cycleStartMs) / 1000
    this.computeFrame(elapsedSec)
    this.rafId = requestAnimationFrame(this.tick)
  }

  private now(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now()
  }

  // ─── Event handlers ──────────────────────────────────────────────────────────

  private handleChange = (e: Event): void => {
    const target = e.target as HTMLInputElement | HTMLSelectElement
    const action = target.dataset['action']
    if (action === 'param-x') {
      this.paramXId = target.value
      this.updateAxisLabels()
      this.refreshRestState()
    } else if (action === 'param-y') {
      this.paramYId = target.value
      this.updateAxisLabels()
      this.refreshRestState()
    } else if (action === 'reverse') {
      this.reverse = (target as HTMLInputElement).checked
      this.refreshRestState()
    } else if (action === 'loop') {
      this.path.setClosed((target as HTMLInputElement).checked)
      this.renderPath()
      this.renderPoints()
      this.refreshRestState()
    }
  }

  private handleInput = (e: Event): void => {
    const target = e.target as HTMLInputElement
    const action = target.dataset['action']
    if (action === 'duration') {
      const v = parseFloat(target.value)
      if (!isNaN(v) && v > 0) this.durationSec = v
    } else if (action === 'phase') {
      const v = parseFloat(target.value)
      if (!isNaN(v)) {
        this.phase = v
        this.setOutput('phase', `${Math.round(v * 100)}%`)
        this.refreshRestState()
      }
    }
  }

  private handleClick = (e: Event): void => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action="enable"]')
    if (!target) return
    this.setEnabled(!this.enabled)
  }

  private handlePadPointerDown = (e: PointerEvent): void => {
    if (!this.padEl) return
    const pointEl = (e.target as HTMLElement).closest<HTMLElement>('.am-point')

    if (pointEl) {
      const index = parseInt(pointEl.dataset['index'] ?? '0', 10)
      this.dragState = { index, moved: false, startClientX: e.clientX, startClientY: e.clientY }
      try { this.padEl.setPointerCapture(e.pointerId) } catch { /* jsdom has no pointer capture */ }
      this.padEl.addEventListener('pointermove', this.handlePointPointerMove)
      this.padEl.addEventListener('pointerup', this.handlePointPointerUp)
      return
    }

    const { x, y } = this.toNormalized(e.clientX, e.clientY)
    const threshold = POINT_HIT_RADIUS_PX / this.padSize()
    const index = this.path.insertOnPath(x, y, threshold)
    if (index !== -1) {
      this.renderPath()
      this.renderPoints()
      this.refreshRestState()
    }
  }

  private handlePointPointerMove = (e: PointerEvent): void => {
    if (!this.dragState) return
    const dx = e.clientX - this.dragState.startClientX
    const dy = e.clientY - this.dragState.startClientY
    if (Math.hypot(dx, dy) > MOVE_THRESHOLD_PX) this.dragState.moved = true

    const { x, y } = this.toNormalized(e.clientX, e.clientY)
    this.path.movePoint(this.dragState.index, x, y)
    this.renderPath()
    this.renderPoints()
    this.refreshRestState()
  }

  private handlePointPointerUp = (e: PointerEvent): void => {
    if (!this.dragState || !this.padEl) return
    this.padEl.removeEventListener('pointermove', this.handlePointPointerMove)
    this.padEl.removeEventListener('pointerup', this.handlePointPointerUp)
    try { this.padEl.releasePointerCapture(e.pointerId) } catch { /* jsdom */ }

    if (!this.dragState.moved) {
      this.path.removePoint(this.dragState.index)
      this.renderPath()
      this.renderPoints()
      this.refreshRestState()
    }
    this.dragState = null
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private toNormalized(clientX: number, clientY: number): Point {
    if (!this.padEl) return { x: 0.5, y: 0.5 }
    const rect = this.padEl.getBoundingClientRect()
    const w = rect.width || PAD_FALLBACK_SIZE_PX
    const h = rect.height || PAD_FALLBACK_SIZE_PX
    return { x: clamp01((clientX - rect.left) / w), y: clamp01((clientY - rect.top) / h) }
  }

  private padSize(): number {
    if (!this.padEl) return PAD_FALLBACK_SIZE_PX
    const rect = this.padEl.getBoundingClientRect()
    return rect.width || PAD_FALLBACK_SIZE_PX
  }

  private setOutput(key: string, text: string): void {
    const el = this.container.querySelector(`[data-for="${key}"]`)
    if (el) el.textContent = text
  }

  /** Looks a target up by id against this instance's own targets, not the global default list. */
  private findTarget(id: string): AutomationTarget | undefined {
    return this.targets.find(t => t.id === id)
  }
}

export { PAD_FALLBACK_SIZE_PX, POINT_HIT_RADIUS_PX }
