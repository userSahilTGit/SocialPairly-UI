/** Helpers for Admin Questions → Profile Icebreaker answer inputs. */

export const QUESTION_TYPE_HINTS = {
  TEXT: 'Free-text answer (letters, numbers, punctuation)',
  NUMBER: 'Numeric answer only (digits)',
  DATE: 'Date picker',
  SINGLE_CHOICE: 'One option from a list',
  MULTI_CHOICE: 'One or more options from a list',
}

/** Strip non-digits while typing a NUMBER answer. */
export function formatNumberAnswer(value) {
  return String(value ?? '').replace(/[^\d]/g, '')
}

/** True when a saved/submitted NUMBER answer is valid (empty allowed). */
export function isValidNumberAnswer(value) {
  const v = String(value ?? '').trim()
  if (!v) return true
  return /^\d+$/.test(v)
}

/**
 * Normalize a draft answer for the question type before save.
 * NUMBER keeps digits only; others trim.
 */
export function normalizeAnswerForType(type, value) {
  const raw = String(value ?? '')
  const t = String(type || '').toUpperCase()
  if (t === 'NUMBER') return formatNumberAnswer(raw).trim()
  return raw.trim()
}

export function validateAnswerForType(type, value, { required = false } = {}) {
  const t = String(type || '').toUpperCase()
  const normalized = normalizeAnswerForType(t, value)
  if (!normalized) {
    return required ? 'This question is required' : null
  }
  if (t === 'NUMBER' && !isValidNumberAnswer(normalized)) {
    return 'Enter numbers only'
  }
  if (t === 'DATE' && Number.isNaN(Date.parse(normalized))) {
    return 'Enter a valid date'
  }
  return null
}
