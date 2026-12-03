import { describe, it, expect } from 'vitest'
import { AUTOMATION_TARGETS, getAutomationTarget } from './AutomationParams'

describe('AUTOMATION_TARGETS', () => {
  it('has unique ids', () => {
    const ids = AUTOMATION_TARGETS.map(t => t.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('has a valid range and formatter for every target', () => {
    for (const t of AUTOMATION_TARGETS) {
      expect(t.min).toBeLessThan(t.max)
      expect(typeof t.format((t.min + t.max) / 2)).toBe('string')
    }
  })
})

describe('getAutomationTarget', () => {
  it('finds a target by id', () => {
    expect(getAutomationTarget('lpf-freq')?.label).toBe('LPF Freq')
  })

  it('returns undefined for an unknown id', () => {
    expect(getAutomationTarget('nope')).toBeUndefined()
  })
})
