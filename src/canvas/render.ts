import type { Particle } from '../physics/particles'

export function drawParticles(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  particles: readonly Particle[],
  glow: boolean,
) {
  context.clearRect(0, 0, width, height)
  if (glow) {
    context.globalAlpha = 0.1
    for (const { x, y, radius, color } of particles) {
      context.fillStyle = color
      context.beginPath()
      context.arc(x, y, radius * 2.6, 0, Math.PI * 2)
      context.fill()
    }
    context.globalAlpha = 1
  }
  for (const { x, y, radius, color } of particles) {
    context.fillStyle = color
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.fill()
  }
}
