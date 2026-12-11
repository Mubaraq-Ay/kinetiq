import { GRAVITY_SOFTENING } from './forces.ts'
import { makeParticle, seededRandom } from './particles.ts'
import type { Simulation } from './simulation.ts'

export const presets = {
  chamber: { name: 'Particle Chamber', count: 240, gravity: 0, restitution: 0.86, collisions: true, drag: 0 },
  orbit: { name: 'Gravity Well', count: 240, gravity: 0, restitution: 0.86, collisions: false, drag: 0 },
  explosion: { name: 'Particle Explosion', count: 200, gravity: 95, restitution: 0.66, collisions: true, drag: 0.35 },
  solar: { name: 'Solar System', count: 7, gravity: 0, restitution: 1, collisions: false, drag: 0 },
  magnetic: { name: 'Magnetic Field', count: 240, gravity: 0, restitution: 0.86, collisions: true, drag: 0 },
  swarm: { name: 'Swarm Behaviour', count: 240, gravity: 0, restitution: 0.86, collisions: false, drag: 0.16 },
  zero: { name: 'Zero Gravity', count: 160, gravity: 0, restitution: 0.97, collisions: true, drag: 0.05 },
  fluid: { name: 'Fluid-like Behaviour', count: 240, gravity: 170, restitution: 0.2, collisions: true, drag: 0.15 },
  chaos: { name: 'Chaos', count: 280, gravity: 22, restitution: 0.92, collisions: true, drag: 0 },
} as const

export type Mode = keyof typeof presets

export function seedExperiment(simulation: Simulation) {
  const { mode, width, height, limit, sources } = simulation
  const random = seededRandom(241)
  const extent = Math.min(width, height)
  const centerX = width / 2
  const centerY = height / 2
  const orbitalStrength = 1200 * extent
  if (mode === 'orbit' || mode === 'solar') {
    sources.push({ x: centerX, y: centerY, strength: orbitalStrength, radius: 0, kind: 'gravity' })
  }
  if (mode === 'magnetic' || mode === 'chaos') {
    sources.push(
      { x: centerX * 0.66, y: centerY, strength: 280, radius: extent * 0.44, kind: 'magnetic' },
      { x: centerX * 1.34, y: centerY, strength: -280, radius: extent * 0.44, kind: 'magnetic' },
    )
  }
  if (mode === 'chaos') {
    sources.push(
      { x: centerX * 0.75, y: centerY * 0.7, strength: orbitalStrength * 0.55, radius: 0, kind: 'gravity' },
      { x: centerX * 1.25, y: centerY * 1.3, strength: 650, radius: extent * 0.36, kind: 'repel' },
    )
  }
  const count = Math.min(limit, presets[mode].count)
  for (let i = 0; i < count; i++) {
    const angle = random() * 2 * Math.PI
    const x = Math.cos(angle)
    const y = Math.sin(angle)
    const radius = extent * (mode === 'solar' ? 0.12 + i * 0.055 : 0.35 * (0.45 + random() * 0.55))
    const orbital = mode === 'orbit' || mode === 'solar'
    const particle = makeParticle(centerX + x * radius, centerY + y * radius * (orbital ? 1 : 0.74), random)
    const speed = orbital
      ? Math.sqrt(orbitalStrength * radius ** 2 / (radius ** 2 + GRAVITY_SOFTENING ** 2) ** 1.5)
      : 20 + random() * 48
    particle.vx = -y * speed
    particle.vy = x * speed
    particle.charge = i % 2 === 0 ? 1 : -1
    if (mode === 'solar') {
      particle.radius = 2.5 + i * 0.6
      particle.mass = particle.radius ** 2 / 4
    } else if (mode === 'zero') {
      particle.x = width * (0.1 + random() * 0.8)
      particle.y = height * (0.1 + random() * 0.8)
    } else if (mode === 'explosion') {
      const spread = extent * (0.012 + random() * 0.04)
      const outward = 110 + random() * 310
      particle.x = centerX + x * spread
      particle.y = centerY + y * spread
      particle.vx = x * outward
      particle.vy = y * outward
    } else if (mode === 'fluid') {
      particle.x = centerX + (i % 24 - 11.5) * 7
      particle.y = height * 0.24 + Math.floor(i / 24) * 7
      particle.vx = 0
      particle.vy = 0
    }
    simulation.add(particle)
  }
}
