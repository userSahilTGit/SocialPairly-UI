import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import RateUsPrompt from '@/components/RateUsPrompt'

const useAuth = vi.fn()
const apiGet = vi.fn()

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => useAuth(),
}))

vi.mock('@/api/axios', () => ({
  default: {
    get: (...args) => apiGet(...args),
  },
}))

describe('RateUsPrompt', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    sessionStorage.clear()
    apiGet.mockResolvedValue({ status: 204, data: null })
    useAuth.mockReturnValue({
      user: { id: 6, role: 'USER', email: 'member@example.com' },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens the star rating form directly on a returning login', async () => {
    localStorage.setItem('sp_rate_login_count', '1')
    localStorage.setItem('sp_rate_first_engaged_at', String(Date.now() - 1000))

    render(<RateUsPrompt />)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500)
    })

    expect(screen.queryByRole('heading', { name: /enjoying socialpairly/i })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^rate us$/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /maybe later/i })).toBeInTheDocument()
  })
})
