import { describe, it, expect, vi, beforeEach } from 'vitest'
import { isUploadProcessingPhase, uploadMediaFile } from '../../src/utils/mediaUpload'

vi.mock('../../src/api/axios', () => ({
  default: {
    post: vi.fn(),
  },
}))

import api from '../../src/api/axios'

describe('mediaUpload', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('marks 90–99 as the processing phase', () => {
    expect(isUploadProcessingPhase(89)).toBe(false)
    expect(isUploadProcessingPhase(90)).toBe(true)
    expect(isUploadProcessingPhase(99)).toBe(true)
    expect(isUploadProcessingPhase(100)).toBe(false)
  })

  it('posts FormData without a manual Content-Type so the browser can set the boundary', async () => {
    api.post.mockImplementation(async (_url, _body, config) => {
      config.onUploadProgress({ loaded: 50, total: 100 })
      config.onUploadProgress({ loaded: 100, total: 100 })
      return { data: { id: 1 } }
    })
    const file = new File(['hello'], 'photo.jpg', { type: 'image/jpeg' })
    const onProgress = vi.fn()

    await uploadMediaFile('/media/upload', file, { onProgress })

    expect(api.post).toHaveBeenCalledTimes(1)
    const [url, body, config] = api.post.mock.calls[0]
    expect(url).toBe('/media/upload')
    expect(body).toBeInstanceOf(FormData)
    expect(body.get('file')).toBeInstanceOf(File)
    expect(config.headers?.['Content-Type']).toBeUndefined()
    expect(typeof config.onUploadProgress).toBe('function')

    // Progress is capped until the request resolves, then forced to 100.
    expect(onProgress).toHaveBeenCalledWith(50)
    expect(onProgress).toHaveBeenCalledWith(99)
    expect(onProgress).toHaveBeenLastCalledWith(100)
  })
})
