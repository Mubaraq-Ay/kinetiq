import { presets, seedExperiment, type Mode } from './presets.ts'
import { type Particle } from './particles.ts'
import { applyForce, applyNeighbourForce, type Force } from './forces.ts'

export const STEP = 1 / 120
const SPEED_LIMIT = 900

export function collide(a: Particle, b: Particle, restitution: number) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const distanceSquared = dx * dx + dy * dy
  const radii = a.radius + b.radius
  if (distanceSquared >= radii * radii) return
  const distance = Math.sqrt(distanceSquared)
  const nx = distance > 0 ? dx / distance : 1
  const ny = distance > 0 ? dy / distance : 0
  const invA = 1 / a.mass
  const invB = 1 / b.mass
  const correction = (radii - distance) / (invA + invB)
  a.x -= correction * invA * nx
  a.y -= correction * invA * ny
  b.x += correction * invB * nx
  b.y += correction * invB * ny

  const speed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
  if (speed >= 0) return
  const impulse = -(1 + restitution) * speed / (invA + invB)
  a.vx -= impulse * invA * nx
  a.vy -= impulse * invA * ny
  b.vx += impulse * invB * nx
  b.vy += impulse * invB * ny
  return -speed
}

export class Simulation {
  readonly particles: Particle[] = []
  readonly sources: Force[] = []
  pointerForce: Force | undefined
  mode: Mode = 'chamber'
  strength = 100
  neighbourStrength = 100
  forceRadius = 140
  readonly capacity: number
  private particleLimit: number
  drag = 0
  gravity = 0
  restitution = 0.86
  collisions = true
  trackCollisions = false
  elapsed = 0
  width = 1
  height = 1
  private heads = new Int32Array(0)
  private occupied = new Uint32Array(0)
  private next: Int32Array
  private columns = 0
  private rows = 0

  constructor(capacity: number) {
    this.capacity = capacity
    this.particleLimit = capacity
    this.next = new Int32Array(capacity)
  }

  get limit() {
    return this.particleLimit
  }

  setLimit(limit: number) {
    this.particleLimit = Math.max(0, Math.min(this.capacity, Math.floor(limit)))
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    for (const particle of this.particles) this.contain(particle)
    for (const source of this.sources) {
      source.x = Math.min(source.x, this.width)
      source.y = Math.min(source.y, this.height)
    }
  }

  add(particle: Particle) {
    if (this.particles.length >= this.limit) return
    this.contain(particle)
    this.particles.push(particle)
  }

  reset() {
    this.particles.length = 0
    this.sources.length = 0
    this.pointerForce = undefined
    this.elapsed = 0
    const preset = presets[this.mode]
    this.gravity = preset.gravity
    this.restitution = preset.restitution
    this.collisions = preset.collisions
    this.drag = preset.drag
    seedExperiment(this)
  }

  step(dt: number) {
    this.elapsed += dt
    let active = 0
    let maxRadius = 0
    for (const particle of this.particles) {
      particle.lifetime -= dt
      if (particle.lifetime <= 0) continue
      particle.ax = 0
      particle.ay = this.gravity
      for (const source of this.sources) applyForce(particle, source)
      if (this.pointerForce) applyForce(particle, this.pointerForce)
      this.particles[active++] = particle
      maxRadius = Math.max(maxRadius, particle.radius)
    }
    this.particles.length = active
    const mode = this.mode
    if (active > 1 && (mode === 'swarm' || mode === 'fluid')) {
      const radius = mode === 'swarm' ? 48 : 15
      this.visitNeighbours(radius, (a, b) => applyNeighbourForce(a, b, mode, this.neighbourStrength, radius))
    }
    const damping = Math.exp(-this.drag * dt)
    for (const particle of this.particles) {
      particle.vx = (particle.vx + particle.ax * dt) * damping
      particle.vy = (particle.vy + particle.ay * dt) * damping
      const speedSquared = particle.vx ** 2 + particle.vy ** 2
      if (speedSquared > SPEED_LIMIT ** 2) {
        const scale = SPEED_LIMIT / Math.sqrt(speedSquared)
        particle.vx *= scale
        particle.vy *= scale
      }
      particle.x += particle.vx * dt
      particle.y += particle.vy * dt
      this.contain(particle)
    }
    if (this.collisions && active > 1) {
      this.visitNeighbours(Math.max(12, maxRadius * 2), (a, b) => {
        const impact = collide(a, b, this.restitution)
        if (this.trackCollisions && impact && impact >= 35) {
          a.lastCollision = this.elapsed
          b.lastCollision = this.elapsed
        }
      })
      for (const particle of this.particles) this.contain(particle)
    }
  }

  private contain(particle: Particle) {
    const rx = Math.min(particle.radius, this.width / 2)
    const ry = Math.min(particle.radius, this.height / 2)
    if (particle.x <= rx || particle.x >= this.width - rx) {
      particle.x = Math.max(rx, Math.min(this.width - rx, particle.x))
      if ((particle.x === rx && particle.vx < 0) || (particle.x === this.width - rx && particle.vx > 0)) {
        if (this.trackCollisions && Math.abs(particle.vx) >= 35) particle.lastCollision = this.elapsed
        particle.vx *= -this.restitution
      }
    }
    if (particle.y <= ry || particle.y >= this.height - ry) {
      particle.y = Math.max(ry, Math.min(this.height - ry, particle.y))
      if ((particle.y === ry && particle.vy < 0) || (particle.y === this.height - ry && particle.vy > 0)) {
        if (this.trackCollisions && Math.abs(particle.vy) >= 35) particle.lastCollision = this.elapsed
        particle.vy *= -this.restitution
      }
    }
  }

  private visitNeighbours(cellSize: number, visit: (a: Particle, b: Particle) => void) {
    this.columns = Math.ceil(this.width / cellSize)
    this.rows = Math.ceil(this.height / cellSize)
    const cells = this.columns * this.rows
    if (this.heads.length < cells) this.heads = new Int32Array(cells)
    // Occupancy masks let us clear and skip empty cells without scanning every head.
    const words = Math.ceil(cells / 32)
    if (this.occupied.length < words) this.occupied = new Uint32Array(words)
    this.occupied.fill(0, 0, words)
    for (let index = 0; index < this.particles.length; index++) {
      const particle = this.particles[index]
      const column = Math.min(this.columns - 1, Math.floor(particle.x / cellSize))
      const row = Math.min(this.rows - 1, Math.floor(particle.y / cellSize))
      const cell = row * this.columns + column
      const word = cell >>> 5
      const mask = 1 << (cell & 31)
      this.next[index] = this.occupied[word] & mask ? this.heads[cell] : -1
      this.heads[cell] = index
      this.occupied[word] |= mask
    }

    // Visit nearby cells once per pair in ascending cell order.
    for (let word = 0; word < words; word++) {
      for (let bits = this.occupied[word]; bits; bits &= bits - 1) {
        const cell = word * 32 + 31 - Math.clz32(bits & -bits)
        const first = this.heads[cell]
        const row = Math.floor(cell / this.columns)
        const column = cell % this.columns
        for (let y = row; y <= Math.min(this.rows - 1, row + 1); y++) {
          const from = y === row ? column : Math.max(0, column - 1)
          for (let x = from; x <= Math.min(this.columns - 1, column + 1); x++) {
            const neighbour = y * this.columns + x
            if (!(this.occupied[neighbour >>> 5] & (1 << (neighbour & 31)))) continue
            for (let a = first; a !== -1; a = this.next[a]) {
              const start = neighbour === cell ? this.next[a] : this.heads[neighbour]
              for (let b = start; b !== -1; b = this.next[b]) {
                visit(this.particles[a], this.particles[b])
              }
            }
          }
        }
      }
    }
  }
}
