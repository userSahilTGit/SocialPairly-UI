import { describe, it, expect } from 'vitest'
import {
  formatNumberAnswer,
  isValidNumberAnswer,
  normalizeAnswerForType,
  validateAnswerForType,
} from '../../src/utils/questionAnswers'

describe('questionAnswers', () => {
  it('strips non-digits from NUMBER answers while typing', () => {
    expect(formatNumberAnswer('12ab3')).toBe('123')
    expect(formatNumberAnswer('abc')).toBe('')
  })

  it('normalizes and validates by type', () => {
    expect(normalizeAnswerForType('NUMBER', ' 42x ')).toBe('42')
    expect(normalizeAnswerForType('TEXT', '  hello ')).toBe('hello')
    expect(validateAnswerForType('NUMBER', '99')).toBeNull()
    expect(validateAnswerForType('TEXT', 'hello')).toBeNull()
    expect(validateAnswerForType('NUMBER', 'abc', { required: true })).toMatch(/required/i)
    expect(isValidNumberAnswer('12')).toBe(true)
    expect(isValidNumberAnswer('1a')).toBe(false)
  })
})
