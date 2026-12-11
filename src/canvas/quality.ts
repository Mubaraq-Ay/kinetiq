export const qualityProfiles = {
  eco: { label: 'Eco', desktopLimit: 700, compactLimit: 420, maxDpr: 1, maxPixels: 1_200_000, renderFps: 30 },
  balanced: { label: 'Balanced', desktopLimit: 1400, compactLimit: 650, maxDpr: 1.5, maxPixels: 2_400_000, renderFps: 60 },
  high: { label: 'High', desktopLimit: 1800, compactLimit: 900, maxDpr: 2, maxPixels: 4_000_000, renderFps: 120 },
} as const

export type QualityLevel = keyof typeof qualityProfiles
export type Quality = 'auto' | QualityLevel

const levels: readonly QualityLevel[] = ['eco', 'balanced', 'high']

export class AutoQuality {
  level: QualityLevel
  private slowSamples = 0
  private fastSamples = 0
  private ceiling: number

  constructor(compact: boolean) {
    this.level = compact ? 'eco' : 'balanced'
    this.ceiling = compact ? 1 : 2
  }

  resetSamples() {
    this.slowSamples = 0
    this.fastSamples = 0
  }

  sample(frameRate: number, workMs: number, renderPressure = false) {
    const index = levels.indexOf(this.level)
    const slow = workMs > 10 || (frameRate < 43 && workMs > 6) || (frameRate < 24 && renderPressure)
    const fast = frameRate >= 50 && workMs < 4
    this.slowSamples = slow ? this.slowSamples + 1 : 0
    this.fastSamples = fast ? this.fastSamples + 1 : 0
    if (this.slowSamples >= 3 && index > 0) {
      this.level = levels[index - 1]
      this.resetSamples()
    } else if (this.fastSamples >= 8 && index < this.ceiling) {
      this.level = levels[index + 1]
      this.resetSamples()
    }
    return this.level
  }
}

export function backingRatio(width: number, height: number, deviceRatio: number, level: QualityLevel) {
  const { maxDpr, maxPixels } = qualityProfiles[level]
  return Math.min(deviceRatio, maxDpr, Math.sqrt(maxPixels / Math.max(1, width * height)))
}
