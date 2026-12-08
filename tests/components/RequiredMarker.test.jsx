import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import RequiredMarker, { RequiredLabel } from '../../src/components/RequiredMarker'

describe('RequiredMarker', () => {
  it('renders a red asterisk for assistive tech as (required)', () => {
    render(<RequiredMarker />)
    expect(screen.getByText('*')).toHaveClass('ob-required-marker')
    expect(screen.getByText('(required)')).toHaveClass('sr-only')
  })

  it('RequiredLabel only appends the marker when required', () => {
    const { rerender } = render(<RequiredLabel>City</RequiredLabel>)
    expect(screen.getByText('City')).toBeInTheDocument()
    expect(screen.queryByText('*')).toBeNull()

    rerender(<RequiredLabel required>City</RequiredLabel>)
    expect(screen.getByText('*')).toBeInTheDocument()
    expect(screen.getByText('(required)')).toBeInTheDocument()
  })
})
