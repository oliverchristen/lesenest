/**
 * Decides when the cover mode takes its photo by itself: once something has moved in the frame (a book being
 * held up) and the picture has then stayed still for a moment. A frame that never changed, such as a face in
 * front of a webcam, is never taken; nor is an even surface without any contrast.
 */
export class SteadyWatcher {
  private previous: Float32Array | null = null
  private moved = false
  private stillFor = 0

  /** Calm samples in a row before the photo is taken (4 at 250 ms is about one second). */
  private readonly stillNeeded: number
  /** Mean change per pixel (0–255) that counts as movement. */
  private readonly moveThreshold = 14
  /** Mean change per pixel below which the picture counts as still. */
  private readonly stillThreshold = 5
  /** Spread of brightness a cover has at least; a bare wall or table has less. */
  private readonly minContrast = 22

  constructor(stillNeeded = 4) {
    this.stillNeeded = stillNeeded
  }

  /** Takes the brightness of one small sample of the frame and returns true when the photo should be taken. */
  push(grey: ArrayLike<number>): boolean {
    const current = Float32Array.from(grey)
    const previous = this.previous
    this.previous = current
    if (!previous || previous.length !== current.length || current.length === 0) return false
    let change = 0
    let sum = 0
    for (let i = 0; i < current.length; i++) {
      change += Math.abs(current[i] - previous[i])
      sum += current[i]
    }
    change /= current.length
    if (change >= this.moveThreshold) {
      this.moved = true
      this.stillFor = 0
      return false
    }
    this.stillFor = change < this.stillThreshold ? this.stillFor + 1 : 0
    if (!this.moved || this.stillFor < this.stillNeeded) return false
    const mean = sum / current.length
    let spread = 0
    for (const value of current) spread += (value - mean) ** 2
    return Math.sqrt(spread / current.length) >= this.minContrast
  }
}
