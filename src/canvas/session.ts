import { Simulation, STEP } from '../physics/simulation'
import { bindInput, defaultSpawnSettings, spawnBurst, type Tool } from './input'
import { drawForce, ParticleRenderer } from './render'
import { Camera } from './camera'
import type { Particle } from '../physics/particles'
import { Effects, type EffectSettings } from './effects'
import { AutoQuality, backingRatio, qualityProfiles, type Quality, type QualityLevel } from './quality'

export interface Stats {
  fps: number
  count: number
  limit: number
  elapsed: number
  zoom: number
  quality: QualityLevel
  selection?: { mass: number; speed: number; radius: number }
}

export function createSession(canvas: HTMLCanvasElement, report: (stats: Stats) => void) {
  const context = canvas.getContext('2d')
  if (!context) return

  const constrained = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4
  const simulation = new Simulation(constrained ? qualityProfiles.high.compactLimit : qualityProfiles.high.desktopLimit)
  const camera = new Camera()
  const spawnSettings = { ...defaultSpawnSettings }
  const effects = new Effects()
  const renderer = new ParticleRenderer()
  const autoQuality = new AutoQuality(constrained)
  let qualityMode: Quality = 'auto'
  let quality = autoQuality.level
  let selected: Particle | undefined
  let speed = 1
  let paused = false
  let tool: Tool = 'spawn'
  let frame = 0
  let previous: number | undefined
  let accumulator = 0
  let frames = 0
  let paintedFrames = 0
  let sampleTime = 0
  let workTime = 0
  let fps = 0
  let nextPaint: number | undefined
  simulation.setLimit(constrained ? qualityProfiles[quality].compactLimit : qualityProfiles[quality].desktopLimit)

  function publish() {
    report({
      fps, count: simulation.particles.length, limit: simulation.limit,
      elapsed: simulation.elapsed, zoom: camera.zoom, quality,
      selection: selected && { mass: selected.mass, radius: selected.radius, speed: Math.hypot(selected.vx, selected.vy) },
    })
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect()
    const ratio = backingRatio(bounds.width, bounds.height, devicePixelRatio || 1, quality)
    const width = Math.max(1, Math.floor(bounds.width * ratio))
    const height = Math.max(1, Math.floor(bounds.height * ratio))
    const worldChanged = simulation.width !== bounds.width || simulation.height !== bounds.height
    if (canvas.width === width && canvas.height === height && !worldChanged) return
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    if (worldChanged) simulation.resize(bounds.width, bounds.height)
    context!.setTransform(canvas.width / simulation.width, 0, 0, canvas.height / simulation.height, 0, 0)
    paint()
  }

  function paint() {
    const ctx = context!
    ctx.clearRect(0, 0, simulation.width, simulation.height)
    ctx.save()
    ctx.translate(camera.x, camera.y)
    ctx.scale(camera.zoom, camera.zoom)
    if (camera.zoom !== 1 || camera.x !== 0 || camera.y !== 0) {
      ctx.strokeStyle = '#555'
      ctx.lineWidth = 1 / camera.zoom
      ctx.strokeRect(0, 0, simulation.width, simulation.height)
    }
    effects.drawUnderlay(ctx, simulation, camera.zoom)
    renderer.draw(ctx, simulation.particles, effects.settings.glow, effects.settings.speedShading)
    effects.drawOverlay(ctx, simulation, camera.zoom)
    for (const source of simulation.sources) drawForce(ctx, source, effects.settings.fields)
    if (simulation.pointerForce) drawForce(ctx, simulation.pointerForce, effects.settings.fields)
    if (selected) {
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1 / camera.zoom
      ctx.beginPath()
      ctx.arc(selected.x, selected.y, selected.radius + 5 / camera.zoom, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
    const preview = input.preview
    if (preview) {
      ctx.strokeStyle = '#fff'
      ctx.beginPath()
      ctx.moveTo(preview.start.x, preview.start.y)
      for (const point of preview.path) ctx.lineTo(point.x, point.y)
      ctx.lineTo(preview.current.x, preview.current.y)
      ctx.stroke()
    }
  }

  function tick(now: number) {
    const delta = previous === undefined ? 0 : (now - previous) / 1000
    const began = performance.now()
    previous = now
    if (!paused) {
      accumulator += Math.min(delta, STEP * 6) * speed
      while (accumulator >= STEP) {
        simulation.step(STEP)
        effects.sample(simulation)
        accumulator -= STEP
      }
      if (selected && selected.lifetime <= 0) selected = undefined
      if (nextPaint === undefined || now >= nextPaint - 1) {
        paint()
        const interval = 1000 / qualityProfiles[quality].renderFps
        const deadline = (nextPaint ?? now) + interval
        nextPaint = deadline > now ? deadline : now + interval
        if (delta > 0) paintedFrames++
      }
    }
    if (delta > 0) {
      frames++
      sampleTime += delta
      workTime += performance.now() - began
      if (sampleTime >= 0.4) {
        fps = paused ? 0 : Math.round(paintedFrames / sampleTime)
        if (!paused && qualityMode === 'auto') {
          const { glow, trails, connections, vectors, impacts } = effects.settings
          const renderPressure = simulation.particles.length >= 400 && (glow || trails || connections || vectors || impacts)
          applyQuality(autoQuality.sample(frames / sampleTime, workTime / frames, renderPressure))
        }
        resetSample()
        publish()
      }
    }
    frame = requestAnimationFrame(tick)
  }

  function applyQuality(next: QualityLevel) {
    if (quality === next) return
    quality = next
    nextPaint = undefined
    const profile = qualityProfiles[quality]
    simulation.setLimit(constrained ? profile.compactLimit : profile.desktopLimit)
    resize()
  }

  function resetSample() {
    frames = 0
    paintedFrames = 0
    sampleTime = 0
    workTime = 0
  }

  function syncVisibility() {
    cancelAnimationFrame(frame)
    previous = undefined
    accumulator = 0
    nextPaint = undefined
    resetSample()
    autoQuality.resetSamples()
    if (!document.hidden && !paused) frame = requestAnimationFrame(tick)
  }

  const afterSpawn = () => { paint(); publish() }
  const input = bindInput(
    canvas, simulation, camera, () => tool, () => spawnSettings,
    (particle) => { selected = particle }, afterSpawn,
    () => { if (paused) paint() },
  )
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
    spawnSettings,
    setTool(value: Tool) {
      input.cancel()
      tool = value
      selected = undefined
      afterSpawn()
    },
    setEffects(settings: EffectSettings) {
      if (!settings.trails && effects.settings.trails) effects.resetTrails()
      if (!settings.impacts && simulation.trackCollisions) {
        for (const particle of simulation.particles) particle.lastCollision = undefined
      }
      simulation.trackCollisions = settings.impacts
      effects.settings = settings
      effects.sample(simulation)
      paint()
    },
    setPaused(value: boolean) {
      if (paused === value) return
      paused = value
      if (paused) fps = 0
      syncVisibility()
      publish()
    },
    setQuality(value: Quality) {
      qualityMode = value
      autoQuality.resetSamples()
      resetSample()
      applyQuality(value === 'auto' ? autoQuality.level : value)
      publish()
    },
    setSpeed(value: number) { speed = value; accumulator = 0 },
    clear() {
      input.cancel()
      simulation.particles.length = 0
      effects.resetTrails()
      selected = undefined
      afterSpawn()
    },
    reset() {
      input.cancel()
      simulation.reset()
      effects.resetTrails()
      camera.reset()
      selected = undefined
      accumulator = 0
      afterSpawn()
    },
    zoom(factor: number) { camera.zoomAt(factor, simulation.width / 2, simulation.height / 2); afterSpawn() },
    resetView() { input.cancel(); camera.reset(); afterSpawn() },
    spawn() { spawnBurst(simulation, camera.world(simulation.width / 2, simulation.height / 2), spawnSettings); afterSpawn() },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', syncVisibility)
      input.dispose()
    },
  }
}
