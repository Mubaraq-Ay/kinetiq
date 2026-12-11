import { Simulation, STEP } from '../physics/simulation'
import { bindInput, spawnBurst, type Tool } from './input'
import { drawForce, drawParticles } from './render'

export interface Stats {
  fps: number
  count: number
  limit: number
  elapsed: number
}

export function createSession(canvas: HTMLCanvasElement, report: (stats: Stats) => void) {
  const context = canvas.getContext('2d')
  if (!context) return

  const constrained = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4
  const simulation = new Simulation(constrained ? 650 : 1400)
  let glow = false
  let paused = false
  let tool: Tool = 'spawn'
  let frame = 0
  let previous: number | undefined
  let accumulator = 0
  let frames = 0
  let sampleTime = 0
  let fps = 0

  function publish() {
    report({ fps, count: simulation.particles.length, limit: simulation.limit, elapsed: simulation.elapsed })
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect()
    const ratio = Math.min(devicePixelRatio || 1, constrained ? 1.5 : 2)
    canvas.width = Math.max(1, Math.round(bounds.width * ratio))
    canvas.height = Math.max(1, Math.round(bounds.height * ratio))
    simulation.resize(bounds.width, bounds.height)
    context!.setTransform(canvas.width / simulation.width, 0, 0, canvas.height / simulation.height, 0, 0)
    paint()
  }

  function paint() {
    drawParticles(context!, simulation.width, simulation.height, simulation.particles, glow)
    for (const source of simulation.sources) drawForce(context!, source)
    if (simulation.pointerForce) drawForce(context!, simulation.pointerForce)
  }

  function tick(now: number) {
    const delta = previous === undefined ? 0 : (now - previous) / 1000
    previous = now
    if (!paused) {
      accumulator += Math.min(delta, STEP * 6)
      while (accumulator >= STEP) {
        simulation.step(STEP)
        accumulator -= STEP
      }
      paint()
    }
    if (delta > 0) {
      frames++
      sampleTime += delta
      if (sampleTime >= 0.4) {
        fps = Math.round(frames / sampleTime)
        frames = 0
        sampleTime = 0
        publish()
      }
    }
    frame = requestAnimationFrame(tick)
  }

  function syncVisibility() {
    cancelAnimationFrame(frame)
    previous = undefined
    accumulator = 0
    frames = 0
    sampleTime = 0
    if (!document.hidden) frame = requestAnimationFrame(tick)
  }

  const afterSpawn = () => { paint(); publish() }
  const unbind = bindInput(canvas, simulation, () => tool, afterSpawn, () => {
    if (paused) paint()
  })
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', syncVisibility)
  resize()
  simulation.reset()
  paint()
  publish()
  syncVisibility()

  return {
    simulation,
    setTool(value: Tool) {
      tool = value
      simulation.pointerForce = undefined
      paint()
    },
    setGlow(value: boolean) { glow = value; paint() },
    setPaused(value: boolean) {
      if (paused === value) return
      paused = value
      accumulator = 0
      publish()
    },
    reset() { simulation.reset(); accumulator = 0; afterSpawn() },
    spawn() { spawnBurst(simulation, simulation.width / 2, simulation.height / 2); afterSpawn() },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', syncVisibility)
      unbind()
    },
  }
}
