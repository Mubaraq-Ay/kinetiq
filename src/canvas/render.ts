import type { Particle } from '../physics/particles'
import type { Force } from '../physics/forces'

const speedShades = ['#888', '#aaa', '#c6c6c6', '#e2e2e2', '#fff']
const PARTICLES_PER_PATH = 48

export function drawForce(context: CanvasRenderingContext2D, force: Force, showField: boolean) {
  context.strokeStyle = '#777'
  context.fillStyle = '#fff'
  context.beginPath()
  context.arc(force.x, force.y, force.kind === 'gravity' ? 7 : 3, 0, Math.PI * 2)
  context.fill()
  if (!showField || force.kind === 'gravity') return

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

export class ParticleRenderer {
  private groups = new Map<string, Particle[]>()

  draw(
    context: CanvasRenderingContext2D,
    particles: readonly Particle[],
    glow: boolean,
    speedShading: boolean,
  ) {
    for (const group of this.groups.values()) group.length = 0
    for (const particle of particles) {
      const shade = speedShading
        ? speedShades[Math.min(speedShades.length - 1, Math.floor(Math.hypot(particle.vx, particle.vy) / 55))]
        : particle.color
      let group = this.groups.get(shade)
      if (!group) {
        group = []
        this.groups.set(shade, group)
      }
      group.push(particle)
    }
    if (glow) {
      context.globalAlpha = 0.1
      this.fillGroups(context, 2.6)
      context.globalAlpha = 1
    }
    this.fillGroups(context, 1)
  }

  private fillGroups(context: CanvasRenderingContext2D, scale: number) {
    for (const [shade, group] of this.groups) {
      if (!group.length) continue
      context.fillStyle = shade
      for (let start = 0; start < group.length; start += PARTICLES_PER_PATH) {
        const end = Math.min(group.length, start + PARTICLES_PER_PATH)
        context.beginPath()
        for (let index = start; index < end; index++) {
          const { x, y, radius } = group[index]
          const size = radius * scale
          context.moveTo(x + size, y)
          context.arc(x, y, size, 0, Math.PI * 2)
        }
        context.fill()
      }
    }
  }
}
