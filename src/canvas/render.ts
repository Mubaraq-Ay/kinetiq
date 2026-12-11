import type { Particle } from '../physics/particles'
import type { Force } from '../physics/forces'

export function drawForce(context: CanvasRenderingContext2D, force: Force) {
  context.strokeStyle = '#777'
  context.fillStyle = '#fff'
  context.beginPath()
  context.arc(force.x, force.y, force.kind === 'gravity' ? 7 : 3, 0, Math.PI * 2)
  context.fill()
  if (force.kind === 'gravity') return

  const rings = force.kind === 'magnetic' ? 4 : 1
  for (let ring = 1; ring <= rings; ring++) {
    context.beginPath()
    const radius = force.radius * ring / rings
    context.arc(force.x, force.y, radius, 0, Math.PI * 2)
    context.stroke()
    if (force.kind === 'magnetic') {
      const direction = Math.sign(force.strength)
      context.beginPath()
      context.moveTo(force.x + radius - 4, force.y - direction * 5)
      context.lineTo(force.x + radius, force.y)
      context.lineTo(force.x + radius + 4, force.y - direction * 5)
      context.stroke()
    }
  }
}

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
