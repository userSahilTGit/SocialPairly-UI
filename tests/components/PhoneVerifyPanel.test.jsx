import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { apiGetMock, apiPostMock, apiPutMock, persistMock, refreshUserMock, useAuthMock } = vi.hoisted(() => ({
  apiGetMock: vi.fn(),
  apiPostMock: vi.fn(),
  apiPutMock: vi.fn(),
  persistMock: vi.fn(),
  refreshUserMock: vi.fn(),
  useAuthMock: vi.fn(),
}))

vi.mock('@/api/axios', () => ({
  default: {
    get: (...args) => apiGetMock(...args),
    post: (...args) => apiPostMock(...args),
    put: (...args) => apiPutMock(...args),
  },
}))

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => useAuthMock(),
}))

import PhoneVerifyPanel from '@/components/PhoneVerifyPanel'

const member = {
  id: 6,
  email: 'member@example.com',
  phoneNumber: '5612386732',
  phoneVerified: false,
}

describe('PhoneVerifyPanel', () => {
  beforeEach(() => {
    apiGetMock.mockReset()
    apiGetMock.mockResolvedValue({ data: [] })
    apiPostMock.mockReset()
    apiPutMock.mockReset()
    persistMock.mockReset()
    refreshUserMock.mockReset()
    useAuthMock.mockReturnValue({
      user: member,
      persist: persistMock,
      refreshUser: refreshUserMock,
    })
  })

  it('approves the email OTP first, then asks for SMS verification as a separate step', async () => {
    const user = userEvent.setup()
    apiPostMock.mockResolvedValueOnce({
      data: { message: 'Verification code sent to your email. It is valid for 10 minutes.' },
    })
    apiPutMock.mockResolvedValueOnce({
      data: {
        message: 'Phone number saved. Complete SMS verification to confirm it.',
        user: { ...member, phoneNumber: '+91-7428730894' },
      },
    })

    render(<PhoneVerifyPanel compact />)

    const phoneInput = screen.getByPlaceholderText('9876543210')
    await user.clear(phoneInput)
    await user.type(phoneInput, '7428730894')
    await user.click(screen.getByRole('button', { name: /request change approval/i }))

    expect(await screen.findByPlaceholderText('0000')).toBeInTheDocument()
    expect(apiPutMock).not.toHaveBeenCalled()
    expect(apiPostMock).toHaveBeenCalledWith('/users/me/phone/send-otp')
    expect(apiPostMock).not.toHaveBeenCalledWith('/auth/phone-verification/send')

    await user.type(screen.getByPlaceholderText('0000'), '1234')
    await user.click(screen.getByRole('button', { name: /approve change/i }))

    expect(await screen.findByText(/number change approved/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /send verification code/i })).toBeInTheDocument()
    expect(apiPutMock).toHaveBeenCalledWith('/users/me/phone', {
      phoneNumber: '+91-7428730894',
      otp: '1234',
    })
    expect(apiPostMock).not.toHaveBeenCalledWith('/auth/phone-verification/send')
    expect(screen.queryByText(/sms code could not be sent/i)).not.toBeInTheDocument()
  })

  it('shows the Twilio send error only on the SMS verification step', async () => {
    const user = userEvent.setup()
    apiPostMock
      .mockResolvedValueOnce({
        data: { message: 'Verification code sent to your email. It is valid for 10 minutes.' },
      })
      .mockRejectedValueOnce({
        response: {
          data: {
            message: 'Twilio is connected, but this trial account can only send SMS to verified destination numbers. Add this mobile number in the Twilio console, then request the code again.',
          },
        },
      })
    apiPutMock.mockResolvedValueOnce({
      data: {
        user: { ...member, phoneNumber: '+91-7428730894' },
      },
    })

    render(<PhoneVerifyPanel compact />)

    const phoneInput = screen.getByPlaceholderText('9876543210')
    await user.clear(phoneInput)
    await user.type(phoneInput, '7428730894')
    await user.click(screen.getByRole('button', { name: /request change approval/i }))
    await user.type(await screen.findByPlaceholderText('0000'), '1234')
    await user.click(screen.getByRole('button', { name: /approve change/i }))
    await user.click(await screen.findByRole('button', { name: /send verification code/i }))

    expect(await screen.findByText(/trial account can only send SMS/i)).toBeInTheDocument()
    expect(screen.queryByText(/number change approved/i)).not.toBeInTheDocument()
    expect(apiPostMock).toHaveBeenCalledWith('/auth/phone-verification/send')
  })
})
