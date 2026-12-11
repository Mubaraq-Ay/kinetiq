import type { Particle } from './particles.ts'

export interface Force {
  x: number
  y: number
  strength: number
  radius: number
  kind: 'attract' | 'repel' | 'gravity' | 'magnetic'
}

export const GRAVITY_SOFTENING = 14

export function applyForce(particle: Particle, force: Force) {
  const dx = force.x - particle.x
  const dy = force.y - particle.y
  const squared = dx * dx + dy * dy
  if (force.kind === 'gravity') {
    const scale = force.strength / (squared + GRAVITY_SOFTENING ** 2) ** 1.5
    particle.ax += dx * scale
    particle.ay += dy * scale
    return
  }
  if (squared >= force.radius ** 2 || squared === 0) return
  const distance = Math.sqrt(squared)
  const scale = force.strength * (1 - distance / force.radius) / distance
  if (force.kind === 'magnetic') {
    // A signed tangential acceleration gives a stylised circulation field.
    particle.ax += dy * scale * particle.charge
    particle.ay -= dx * scale * particle.charge
  } else {
    const direction = force.kind === 'repel' ? -1 : 1
    particle.ax += dx * scale * direction
    particle.ay += dy * scale * direction
  }
}

export function applyNeighbourForce(a: Particle, b: Particle, mode: 'swarm' | 'fluid', strength: number, radius: number) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const squared = dx * dx + dy * dy
  if (squared >= radius * radius) return
  const distance = Math.sqrt(squared)
  const coverage = 1 - distance / radius
  const nx = distance > 0 ? dx / distance : 1
  const ny = distance > 0 ? dy / distance : 0
  const radial = mode === 'swarm'
    ? 0.9 * distance / radius * coverage - 4 * Math.max(0, 1 - distance / 16)
    : -2.6 * coverage ** 2
  const alignment = (mode === 'swarm' ? 0.012 : 0.025) * coverage
  const ax = strength * (nx * radial + (b.vx - a.vx) * alignment)
  const ay = strength * (ny * radial + (b.vy - a.vy) * alignment)
  a.ax += ax / a.mass
  a.ay += ay / a.mass
  b.ax -= ax / b.mass
  b.ay -= ay / b.mass
}
