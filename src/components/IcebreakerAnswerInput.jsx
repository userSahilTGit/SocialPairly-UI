import {
  formatNumberAnswer,
  normalizeAnswerForType,
} from '../utils/questionAnswers'

/**
 * Type-aware answer control for Profile Icebreaker prompts (Admin Questions bank).
 */
export default function IcebreakerAnswerInput({ question, value, onChange }) {
  const type = String(question?.type || 'TEXT').toUpperCase()
  const options = Array.isArray(question?.options) ? question.options : []
  const current = value ?? ''

  if ((type === 'SINGLE_CHOICE' || type === 'MULTI_CHOICE') && options.length > 0) {
    return (
      <select
        value={current}
        onChange={(e) => onChange(e.target.value)}
        aria-label={question.questionText}
      >
        <option value="">Select an answer</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    )
  }

  if (type === 'NUMBER') {
    return (
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={20}
        value={current}
        onChange={(e) => onChange(formatNumberAnswer(e.target.value))}
        onBlur={() => onChange(normalizeAnswerForType('NUMBER', current))}
        placeholder="Numbers only"
        aria-label={question.questionText}
      />
    )
  }

  if (type === 'DATE') {
    return (
      <input
        type="date"
        value={current}
        onChange={(e) => onChange(e.target.value)}
        aria-label={question.questionText}
      />
    )
  }

  // TEXT (default)
  return (
    <textarea
      rows={3}
      maxLength={280}
      value={current}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Write a short answer"
      aria-label={question.questionText}
    />
  )
}
