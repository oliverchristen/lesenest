/**
 * What the scanner shows about the camera:
 * - starting: waiting for permission and the first picture
 * - scanning: the picture is live
 * - denied: the reader or the browser refused the camera
 * - unavailable: this device or browser has no camera
 * - busy: another app or tab holds the camera, or the browser paused it (Safari mutes it then)
 * - stuck: no picture arrived in time, without an error (Safari can leave the request pending)
 */
export type CameraStatus = 'starting' | 'scanning' | 'denied' | 'unavailable' | 'busy' | 'stuck'

/** How long to wait for the first picture before telling the reader what may be wrong. */
export const CAMERA_TIMEOUT_MS = 8000

/** Maps a getUserMedia failure to what the scanner tells the reader. */
export function cameraErrorStatus(error: unknown): CameraStatus {
  const name = (error as { name?: unknown } | null)?.name
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied'
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') return 'busy'
  return 'unavailable'
}

/** The statuses a second try can fix. */
export function canRetry(status: CameraStatus): boolean {
  return status === 'denied' || status === 'busy' || status === 'stuck'
}
