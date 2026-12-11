import type { Particle } from '../physics/particles'
import type { Simulation } from '../physics/simulation'

export const MAX_TRAIL_LENGTH = 48
const LINK_RADIUS = 42
const PARTICLES_PER_STROKE = 48

export const defaultEffects = {
  glow: false,
  trails: false,
  connections: false,
  vectors: false,
  speedShading: false,
  impacts: false,
  grid: false,
  fields: true,
  trailLength: 20,
}

export type EffectSettings = typeof defaultEffects

interface Trail {
  coordinates: Float32Array
  cursor: number
  count: number
}

export class Effects {
  settings = { ...defaultEffects }
  private trails = new WeakMap<Particle, Trail>()
  private lastSample = -Infinity
  private heads = new Int32Array(0)
  private next = new Int32Array(0)

  resetTrails() {
    this.trails = new WeakMap()
    this.lastSample = -Infinity
  }

  sample(simulation: Simulation) {
    if (!this.settings.trails || simulation.elapsed - this.lastSample < 1 / 30) return
    this.lastSample = simulation.elapsed
    for (const particle of simulation.particles) {
      let trail = this.trails.get(particle)
      if (!trail) {
        trail = { coordinates: new Float32Array(MAX_TRAIL_LENGTH * 2), cursor: 0, count: 0 }
        this.trails.set(particle, trail)
      }
      trail.coordinates[trail.cursor * 2] = particle.x
      trail.coordinates[trail.cursor * 2 + 1] = particle.y
      trail.cursor = (trail.cursor + 1) % MAX_TRAIL_LENGTH
      trail.count = Math.min(MAX_TRAIL_LENGTH, trail.count + 1)
    }
  }

  drawUnderlay(ctx: CanvasRenderingContext2D, simulation: Simulation, zoom: number) {
    ctx.lineWidth = 1 / zoom
    if (this.settings.grid) {
      ctx.strokeStyle = '#242424'
      ctx.beginPath()
      for (let x = 40; x < simulation.width; x += 40) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, simulation.height)
      }
      for (let y = 40; y < simulation.height; y += 40) {
        ctx.moveTo(0, y)
        ctx.lineTo(simulation.width, y)
      }
      ctx.stroke()
    }
    if (this.settings.connections) this.drawConnections(ctx, simulation)
    if (this.settings.trails) {
      ctx.strokeStyle = '#646464'
      ctx.beginPath()
      const stride = simulation.particles.length > 800 ? 2 : 1
      let paths = 0
      for (const particle of simulation.particles) {
        const trail = this.trails.get(particle)
        if (!trail) continue
        const count = Math.min(trail.count, this.settings.trailLength)
        const start = (trail.cursor - count + MAX_TRAIL_LENGTH) % MAX_TRAIL_LENGTH
        ctx.moveTo(trail.coordinates[start * 2], trail.coordinates[start * 2 + 1])
        for (let i = stride; i < count; i += stride) {
          const offset = (start + i) % MAX_TRAIL_LENGTH * 2
          ctx.lineTo(trail.coordinates[offset], trail.coordinates[offset + 1])
        }
        ctx.lineTo(particle.x, particle.y)
        if (++paths % PARTICLES_PER_STROKE === 0) {
          ctx.stroke()
          ctx.beginPath()
        }
      }
      ctx.stroke()
    }
  }

  drawOverlay(ctx: CanvasRenderingContext2D, simulation: Simulation, zoom: number) {
    ctx.lineWidth = 1 / zoom
    if (this.settings.vectors) {
      ctx.strokeStyle = '#acacac'
      ctx.beginPath()
      let paths = 0
      for (const particle of simulation.particles) {
        const speed = Math.hypot(particle.vx, particle.vy)
        const length = Math.min(38, speed * 0.19)
        if (length < 4) continue
        const ux = particle.vx / speed
        const uy = particle.vy / speed
        const x = particle.x + ux * length
        const y = particle.y + uy * length
        ctx.moveTo(particle.x, particle.y)
        ctx.lineTo(x, y)
        ctx.moveTo(x - ux * 4 + uy * 2, y - uy * 4 - ux * 2)
        ctx.lineTo(x, y)
        ctx.lineTo(x - ux * 4 - uy * 2, y - uy * 4 + ux * 2)
        if (++paths % PARTICLES_PER_STROKE === 0) {
          ctx.stroke()
          ctx.beginPath()
        }
      }
      ctx.stroke()
    }
    if (this.settings.impacts) {
      ctx.strokeStyle = '#fff'
      for (const particle of simulation.particles) {
        const age = simulation.elapsed - (particle.lastCollision ?? -Infinity)
        const progress = age / 0.2
        if (progress >= 1) continue
        ctx.globalAlpha = 0.7 * (1 - progress)
        ctx.beginPath()
        ctx.arc(particle.x, particle.y, particle.radius + 3 + 9 * progress, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }
  }

  private drawConnections(ctx: CanvasRenderingContext2D, simulation: Simulation) {
    const { width, height, particles } = simulation
    const columns = Math.ceil(width / LINK_RADIUS)
    const rows = Math.ceil(height / LINK_RADIUS)
    const cells = columns * rows
    if (this.heads.length < cells) this.heads = new Int32Array(cells)
    if (this.next.length < particles.length) this.next = new Int32Array(simulation.capacity)
    this.heads.fill(-1, 0, cells)
    ctx.strokeStyle = '#373737'
    ctx.beginPath()
    for (let i = 0; i < particles.length; i++) {
      if (i && i % PARTICLES_PER_STROKE === 0) {
        ctx.stroke()
        ctx.beginPath()
      }
      const particle = particles[i]
      const column = Math.min(columns - 1, Math.floor(particle.x / LINK_RADIUS))
      const row = Math.min(rows - 1, Math.floor(particle.y / LINK_RADIUS))
      let links = 0
      for (let y = Math.max(0, row - 1); y <= Math.min(rows - 1, row + 1) && links < 3; y++) {
        for (let x = Math.max(0, column - 1); x <= Math.min(columns - 1, column + 1) && links < 3; x++) {
          let checked = 0
          for (let j = this.heads[y * columns + x]; j >= 0 && links < 3 && checked < 12; j = this.next[j]) {
            checked++
            const other = particles[j]
            if ((particle.x - other.x) ** 2 + (particle.y - other.y) ** 2 > LINK_RADIUS ** 2) continue
            ctx.moveTo(particle.x, particle.y)
            ctx.lineTo(other.x, other.y)
            links++
          }
        }
      }
      const cell = row * columns + column
      this.next[i] = this.heads[cell]
      this.heads[cell] = i
    }
    ctx.stroke()
  }
}
