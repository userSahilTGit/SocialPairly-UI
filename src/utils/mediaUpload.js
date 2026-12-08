import api from '../api/axios'

/**
 * POST a single file as multipart FormData.
 *
 * Do not set Content-Type yourself. Firefox (and the multipart parser) need the browser to add the
 * boundary. A bare `multipart/form-data` header often stalls progress near the end and then fails.
 *
 * Upload progress in Firefox frequently never hits 100% until the server answers, so callers should
 * treat high percentages as "bytes sent, waiting on server" until this promise settles.
 *
 * @param {string} url API path under the axios baseURL (e.g. '/media/upload')
 * @param {File|Blob} file
 * @param {{ fieldName?: string, onProgress?: (percent: number) => void, signal?: AbortSignal }} [options]
 */
export async function uploadMediaFile(url, file, options = {}) {
  const { fieldName = 'file', onProgress, signal } = options
  const formData = new FormData()
  formData.append(fieldName, file)

  const response = await api.post(url, formData, {
    // Let the XHR set multipart/form-data; boundary=...
    signal,
    onUploadProgress: (event) => {
      if (!onProgress || !event.total) return
      const pct = Math.round((event.loaded / event.total) * 100)
      // Cap at 99 until the response arrives — Firefox often never emits a final 100% progress event.
      onProgress(Math.min(99, Math.max(0, pct)))
    },
  })

  onProgress?.(100)
  return response
}

/** True once most bytes are out and the UI should say "Processing…" instead of "Uploading…". */
export function isUploadProcessingPhase(percent) {
  return Number(percent) >= 90 && Number(percent) < 100
}
