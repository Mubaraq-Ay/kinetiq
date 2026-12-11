import assert from 'node:assert/strict'
import test from 'node:test'
import { makeParticle, type Particle } from '../src/physics/particles.ts'
import { collide, Simulation, STEP } from '../src/physics/simulation.ts'
import { applyForce, applyNeighbourForce } from '../src/physics/forces.ts'
import { presets, type Mode } from '../src/physics/presets.ts'
import { Camera } from '../src/canvas/camera.ts'
import { AutoQuality, backingRatio, qualityProfiles } from '../src/canvas/quality.ts'
import { defaultSpawnSettings, explode, spawnBurst } from '../src/canvas/input.ts'

function particle(overrides: Partial<Particle> = {}) {
  return { ...makeParticle(25, 25), radius: 2, mass: 1, ...overrides }
}

function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `Expected ${actual} to equal ${expected}`)
}

test('gravity integrates velocity and position at the fixed timestep', () => {
  const simulation = new Simulation(10)
  simulation.resize(800, 800)
  simulation.gravity = 120
  const body = particle({ vx: 10 })
  simulation.add(body)
  for (let i = 0; i < 120; i++) simulation.step(STEP)
  close(body.ay, 120)
  close(body.vy, 120)
  close(body.x, 35)
  close(body.y, 85.5)
  close(simulation.elapsed, 1)
})

test('elastic impacts conserve momentum and kinetic energy for unequal masses', () => {
  const a = particle({ x: 20, vx: 8, vy: 2, mass: 3 })
  const b = particle({ x: 23, vx: -4, vy: -1 })
  const momentum = () => a.mass * a.vx + b.mass * b.vx
  const kineticEnergy = () =>
    (a.mass * (a.vx ** 2 + a.vy ** 2) + b.mass * (b.vx ** 2 + b.vy ** 2)) / 2
  const initialMomentum = momentum()
  const initialEnergy = kineticEnergy()
  collide(a, b, 1)
  close(momentum(), initialMomentum)
  close(kineticEnergy(), initialEnergy)
  close(a.vy, 2)
  close(b.vy, -1)
  close(b.x - a.x, a.radius + b.radius)
})

test('inelastic collisions dissipate normal kinetic energy while conserving momentum', () => {
  const a = particle({ x: 20, vx: 8 })
  const b = particle({ x: 23, vx: -4 })
  collide(a, b, 0.5)
  close(a.vx + b.vx, 4)
  close(b.vx - a.vx, 6)
  assert.ok(a.vx ** 2 + b.vx ** 2 < 8 ** 2 + 4 ** 2)
})

test('separating particles are corrected without a second impulse', () => {
  const a = particle({ x: 20, vx: -2 })
  const b = particle({ x: 23, vx: 3 })
  collide(a, b, 1)
  close(a.vx, -2)
  close(b.vx, 3)
  close(b.x - a.x, 4)
})

test('the spatial grid resolves cell-boundary collisions and honours the collision toggle', () => {
  const simulation = new Simulation(10)
  simulation.resize(100, 100)
  simulation.restitution = 1
  const a = particle({ x: 11, vx: 10 })
  const b = particle({ x: 14, vx: -5 })
  simulation.add(a)
  simulation.add(b)
  simulation.collisions = false
  simulation.step(STEP)
  close(a.vx, 10)
  close(b.vx, -5)
  simulation.collisions = true
  simulation.step(STEP)
  close(a.vx, -5)
  close(b.vx, 10)
})

test('walls apply restitution and resizing keeps particles in bounds', () => {
  const simulation = new Simulation(10)
  simulation.resize(40, 40)
  simulation.restitution = 0.5
  const body = particle({ x: 37.9, vx: 50 })
  simulation.add(body)
  simulation.step(STEP)
  close(body.x, 38)
  close(body.vx, -25)
  simulation.resize(12, 15)
  close(body.x, 10)
  close(body.y, 13)
})

test('lifetime expires, capacity is enforced, and reset reproduces the initial state', () => {
  const simulation = new Simulation(5)
  simulation.resize(100, 100)
  simulation.reset()
  const initial = structuredClone(simulation.particles)
  simulation.add(particle())
  assert.equal(simulation.particles.length, 5)
  simulation.particles[0].lifetime = STEP
  simulation.step(STEP)
  assert.equal(simulation.particles.length, 4)
  simulation.reset()
  assert.deepEqual(simulation.particles, initial)
  assert.equal(simulation.elapsed, 0)
})

test('attraction and repulsion are opposite and limited by radius', () => {
  const body = particle({ x: 0, y: 0 })
  const source = { x: 20, y: 0, strength: 100, radius: 40 }
  applyForce(body, { ...source, kind: 'attract' })
  close(body.ax, 50)
  applyForce(body, { ...source, kind: 'repel' })
  close(body.ax, 0)
  applyForce(body, { ...source, radius: 20, kind: 'attract' })
  close(body.ax, 0)
})

test('the softened gravity preset holds a near-circular orbit', () => {
  const simulation = new Simulation(1)
  simulation.resize(600, 600)
  simulation.mode = 'orbit'
  simulation.reset()
  const [body] = simulation.particles
  const [source] = simulation.sources
  const radius = () => Math.hypot(body.x - source.x, body.y - source.y)
  const initial = radius()
  for (let step = 0; step < 4000; step++) {
    simulation.step(STEP)
    assert.ok(Math.abs(radius() - initial) < 1)
  }
})

test('a magnetic-style source deflects opposite charges in opposite directions', () => {
  const positive = particle({ x: 20, y: 0, charge: 1 })
  const negative = particle({ x: 20, y: 0, charge: -1 })
  const source = { x: 0, y: 0, strength: 60, radius: 40, kind: 'magnetic' } as const
  applyForce(positive, source)
  applyForce(negative, source)
  close(positive.ax, 0)
  close(positive.ay, 30)
  close(negative.ay, -30)
})

test('flocking separates near neighbours, attracts distant ones, and aligns velocities', () => {
  const a = particle({ x: 0, y: 0 })
  const near = particle({ x: 7, y: 0 })
  applyNeighbourForce(a, near, 'swarm', 100, 48)
  assert.ok(a.ax < 0 && near.ax > 0)
  a.ax = 0
  const far = particle({ x: 32, y: 0, vy: 25 })
  applyNeighbourForce(a, far, 'swarm', 100, 48)
  assert.ok(a.ax > 0 && a.ay > 0 && far.ay < 0)
})

test('fluid pressure and viscosity separate and smooth neighbours without adding momentum', () => {
  const a = particle({ x: 0, y: 0, mass: 2, vy: 30 })
  const b = particle({ x: 7, y: 0 })
  applyNeighbourForce(a, b, 'fluid', 100, 15)
  assert.ok(a.ax < 0 && b.ax > 0 && a.ay < 0 && b.ay > 0)
  close(a.ax * a.mass + b.ax * b.mass, 0)
  close(a.ay * a.mass + b.ay * b.mass, 0)
})

test('each experiment resets physics and seeds the configured particle count', () => {
  const simulation = new Simulation(350)
  simulation.resize(800, 600)
  for (const [mode, preset] of Object.entries(presets)) {
    simulation.mode = mode as Mode
    simulation.gravity = -123
    simulation.reset()
    assert.equal(simulation.gravity, preset.gravity)
    assert.equal(simulation.drag, preset.drag)
    assert.equal(simulation.particles.length, preset.count)
    assert.ok(simulation.particles.every(({ x, y }) => x > 0 && x < 800 && y > 0 && y < 600))
  }
})

test('chaos reproduces the same evolution for the same world and timestep', () => {
  const simulation = new Simulation(300)
  simulation.resize(700, 550)
  simulation.mode = 'chaos'
  const run = () => {
    simulation.reset()
    assert.equal(simulation.sources.length, 4)
    for (let i = 0; i < 120; i++) simulation.step(STEP)
    return structuredClone(simulation.particles)
  }
  assert.deepEqual(run(), run())
})

test('drag launch follows the drawn path and adds directional velocity', () => {
  const simulation = new Simulation(2)
  simulation.resize(500, 500)
  const origin = { x: 50, y: 100 }
  const path = [origin, { x: 100, y: 100 }]
  spawnBurst(simulation, origin, { ...defaultSpawnSettings, count: 2 }, { x: 50, y: 0 }, false, path)
  const [first, second] = simulation.particles
  assert.ok(first.x < 63 && second.x > 87)
  assert.ok(first.vx > 180 && second.vx > 180)
})

test('explosion pushes only nearby bodies and respects the spawn count', () => {
  const simulation = new Simulation(20)
  simulation.resize(800, 600)
  const a = particle({ x: 120, y: 100 })
  const b = particle({ x: 350, y: 100 })
  simulation.add(a)
  simulation.add(b)
  explode(simulation, { x: 100, y: 100 }, { ...defaultSpawnSettings, count: 5 })
  assert.ok(a.vx > 0)
  close(a.vy, 0)
  close(b.vx, 0)
  assert.equal(simulation.particles.length, 7)
})

test('zoom keeps the world point under the cursor fixed after panning', () => {
  const camera = new Camera()
  camera.x = 20
  camera.y = -30
  const original = camera.world(70, 100)
  camera.zoomAt(2, 70, 100)
  assert.deepEqual(camera.world(70, 100), original)
  camera.zoomAt(100, 70, 100)
  assert.equal(camera.zoom, 4)
  assert.deepEqual(camera.world(70, 100), original)
  camera.reset()
  assert.deepEqual(camera.world(70, 100), { x: 70, y: 100 })
})

test('a pinch moves the anchored world point with the midpoint', () => {
  const camera = new Camera()
  camera.zoomAt(1.5, 70, 100)
  const original = camera.world(170, 150)
  camera.transformAt(1.25, 170, 150, 190, 168)
  const anchored = camera.world(190, 168)
  close(anchored.x, original.x)
  close(anchored.y, original.y)
})

test('collision feedback records impacts when enabled without changing physics', () => {
  const run = (trackCollisions: boolean) => {
    const simulation = new Simulation(5)
    simulation.resize(240, 200)
    simulation.trackCollisions = trackCollisions
    simulation.add(particle({ x: 41, vx: 70 }))
    simulation.add(particle({ x: 45, vx: -70 }))
    simulation.step(STEP)
    return simulation.particles
  }
  const baseline = run(false)
  const tracked = run(true)
  assert.ok(baseline.every(({ lastCollision }) => lastCollision === undefined))
  for (const [index, body] of tracked.entries()) {
    close(body.lastCollision!, STEP)
    close(body.vx, baseline[index].vx)
    close(body.x, baseline[index].x)
  }
})

test('adaptive limits block new particles while preserving existing bodies', () => {
  const simulation = new Simulation(6)
  simulation.resize(240, 200)
  for (let i = 0; i < 4; i++) simulation.add(particle({ x: 20 + i * 20 }))
  const original = [...simulation.particles]
  simulation.setLimit(2)
  simulation.add(particle())
  assert.deepEqual(simulation.particles, original)
  simulation.setLimit(999)
  assert.equal(simulation.limit, 6)
  simulation.add(particle())
  assert.equal(simulation.particles.length, 5)
})

test('automatic quality responds to sustained work and recovers gradually', () => {
  const quality = new AutoQuality(false)
  for (let i = 0; i < 8; i++) assert.equal(quality.sample(30, 2), 'balanced')
  assert.equal(quality.sample(30, 12), 'balanced')
  assert.equal(quality.sample(30, 12), 'balanced')
  assert.equal(quality.sample(30, 12), 'eco')
  for (let i = 0; i < 7; i++) assert.equal(quality.sample(60, 2), 'eco')
  assert.equal(quality.sample(60, 2), 'balanced')
  const compact = new AutoQuality(true)
  for (let i = 0; i < 32; i++) compact.sample(60, 2)
  assert.equal(compact.level, 'balanced')
  for (let i = 0; i < 3; i++) compact.sample(15, 2, true)
  assert.equal(compact.level, 'eco')
})

test('canvas backing resolution respects device, profile, and total pixel limits', () => {
  close(backingRatio(390, 840, 3, 'eco'), 1)
  close(backingRatio(640, 480, 3, 'high'), 2)
  close(backingRatio(640, 480, 1, 'high'), 1)
  const ratio = backingRatio(3840, 2160, 3, 'balanced')
  close(ratio ** 2 * 3840 * 2160, qualityProfiles.balanced.maxPixels)
})

test('collision search crosses occupancy words without missing an adjacent cell', () => {
  const simulation = new Simulation(5)
  simulation.resize(500, 150)
  simulation.restitution = 1
  const a = particle({ x: 383, y: 5, vx: 10 })
  const b = particle({ x: 385, y: 5, vx: -5 })
  simulation.add(a)
  simulation.add(b)
  simulation.step(STEP)
  close(a.vx, -5)
  close(b.vx, 10)
})
