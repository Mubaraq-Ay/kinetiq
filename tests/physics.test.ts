import assert from 'node:assert/strict'
import test from 'node:test'
import { makeParticle, type Particle } from '../src/physics/particles.ts'
import { collide, Simulation, STEP } from '../src/physics/simulation.ts'
import { applyForce, applyNeighbourForce } from '../src/physics/forces.ts'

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
