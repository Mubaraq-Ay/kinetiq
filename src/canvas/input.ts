import { makeParticle, type Particle } from '../physics/particles.ts'
import type { Simulation } from '../physics/simulation'
import type { Force } from '../physics/forces'
import type { Camera } from './camera'

export type Tool = 'spawn' | 'explosion' | 'select' | 'pan' | Force['kind']

interface Point { x: number; y: number }
const arrowPan: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [36, 0], ArrowRight: [-36, 0], ArrowUp: [0, 36], ArrowDown: [0, -36],
}

export interface SpawnSettings {
  count: number
  size: number
  mass: number
  velocity: number
}

export const defaultSpawnSettings: SpawnSettings = { count: 18, size: 2.5, mass: 1, velocity: 100 }

export function spawnBurst(
  simulation: Simulation,
  origin: Point,
  settings: SpawnSettings,
  launch?: Point,
  explosion = false,
  path?: readonly Point[],
) {
  const count = settings.count
  for (let i = 0; i < count && simulation.particles.length < simulation.limit; i++) {
    const angle = Math.random() * Math.PI * 2
    const spread = explosion ? Math.min(60, simulation.forceRadius / 3) : 12
    const distance = Math.random() * spread
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const position = path?.[Math.floor(i * path.length / count)] ?? origin
    const particle = makeParticle(position.x + dx * distance, position.y + dy * distance)
    const speed = explosion
      ? simulation.strength * (1.4 + Math.random() * 2.3)
      : settings.velocity * (launch ? 0.12 : 0.3 + Math.random() * 0.9)
    const launchScale = settings.velocity / 25
    particle.vx = dx * speed + (launch?.x ?? 0) * launchScale
    particle.vy = dy * speed + (launch?.y ?? 0) * launchScale
    particle.radius *= settings.size / 2.5
    particle.mass *= settings.mass
    particle.charge = i % 2 === 0 ? 1 : -1
    simulation.add(particle)
  }
}

export function explode(simulation: Simulation, point: Point, settings: SpawnSettings) {
  for (const particle of simulation.particles) {
    const dx = particle.x - point.x
    const dy = particle.y - point.y
    const distance = Math.hypot(dx, dy)
    if (distance === 0 || distance >= simulation.forceRadius) continue
    const impulse = simulation.strength * 3 * (1 - distance / simulation.forceRadius) / distance
    particle.vx += dx * impulse
    particle.vy += dy * impulse
  }
  spawnBurst(simulation, point, settings, undefined, true)
}

export function bindInput(
  canvas: HTMLCanvasElement,
  simulation: Simulation,
  camera: Camera,
  getTool: () => Tool,
  getSpawnSettings: () => SpawnSettings,
  onSelect: (particle: Particle | undefined) => void,
  onChange: () => void,
  onMove: () => void,
) {
  let gesture: { id: number; tool: Tool; start: Point; current: Point; path: Point[] } | undefined
  const touches = new Map<number, Point>()
  let pinching = false
  let previousPinch: { x: number; y: number; distance: number } | undefined
  const point = (event: MouseEvent) => {
    const bounds = canvas.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  function pinchFrame() {
    const positions = touches.values()
    const first = positions.next().value
    const second = positions.next().value
    if (!first || !second) return
    return {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
      distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
    }
  }

  function useTool(tool: Tool, position: Point, launch?: Point, path?: readonly Point[]) {
    const { x, y } = position
    switch (tool) {
      case 'spawn':
        spawnBurst(simulation, position, getSpawnSettings(), launch, false, path)
        break
      case 'explosion':
        explode(simulation, position, getSpawnSettings())
        break
      case 'select': {
        let closest: Particle | undefined
        let best = Infinity
        for (const particle of simulation.particles) {
          const distance = (particle.x - x) ** 2 + (particle.y - y) ** 2
          if (distance <= (particle.radius + 16 / camera.zoom) ** 2 && distance < best) {
            closest = particle
            best = distance
          }
        }
        onSelect(closest)
        break
      }
      case 'gravity':
      case 'magnetic':
        if (simulation.sources.length < 12) {
          simulation.sources.push({
            x, y, kind: tool,
            strength: tool === 'gravity' ? simulation.strength * 6500 : simulation.strength * 3,
            radius: simulation.forceRadius,
          })
        }
        break
      case 'attract':
      case 'repel':
        simulation.pointerForce = { x, y, kind: tool, strength: simulation.strength * 4, radius: simulation.forceRadius }
        break
    }
    onChange()
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return
    const start = point(event)
    if (event.pointerType === 'touch') {
      touches.set(event.pointerId, start)
      canvas.setPointerCapture(event.pointerId)
      if (touches.size >= 2) {
        gesture = undefined
        simulation.pointerForce = undefined
        pinching = true
        previousPinch = pinchFrame()
        onChange()
      }
      if (pinching) return
    } else if (!event.isPrimary || gesture || touches.size > 0) {
      return
    }
    const tool = getTool()
    const heldForce = tool === 'attract' || tool === 'repel'
    const touch = event.pointerType === 'touch'
    if (heldForce || (!touch && tool !== 'spawn' && tool !== 'pan')) useTool(tool, camera.world(start.x, start.y))
    if (touch || tool === 'spawn' || tool === 'pan' || heldForce) {
      gesture = { id: event.pointerId, tool, start, current: start, path: [start] }
      if (!touch) canvas.setPointerCapture(event.pointerId)
    }
  }

  function onPointerMove(event: PointerEvent) {
    if (touches.has(event.pointerId)) {
      touches.set(event.pointerId, point(event))
      if (pinching) {
        const next = pinchFrame()
        if (next && previousPinch) {
          camera.transformAt(next.distance / previousPinch.distance, previousPinch.x, previousPinch.y, next.x, next.y)
          onMove()
        }
        previousPinch = next
        return
      }
    }
    if (event.pointerId !== gesture?.id) return
    const current = point(event)
    if (gesture.tool === 'spawn' && gesture.path.length < 64) {
      const last = gesture.path[gesture.path.length - 1]
      if (Math.hypot(current.x - last.x, current.y - last.y) >= 8) gesture.path.push(current)
    }
    if (gesture.tool === 'pan') {
      panBetween(gesture.current, current)
    }
    if (simulation.pointerForce) {
      const world = camera.world(current.x, current.y)
      simulation.pointerForce.x = world.x
      simulation.pointerForce.y = world.y
    }
    gesture.current = current
    onMove()
  }

  function panBetween(previous: Point, current: Point) {
    camera.x += current.x - previous.x
    camera.y += current.y - previous.y
  }

  function cancel() {
    const id = gesture?.id
    gesture = undefined
    if (id !== undefined && !touches.has(id) && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    for (const touchId of touches.keys()) {
      if (canvas.hasPointerCapture(touchId)) canvas.releasePointerCapture(touchId)
    }
    touches.clear()
    pinching = false
    previousPinch = undefined
    simulation.pointerForce = undefined
  }

  function onPointerEnd(event: PointerEvent) {
    if (touches.delete(event.pointerId) && pinching) {
      previousPinch = pinchFrame()
      pinching = touches.size > 0
      onChange()
      return
    }
    if (event.pointerId !== gesture?.id) return
    const finished = gesture
    cancel()
    if (event.type === 'pointerup' && finished.tool === 'pan') {
      panBetween(finished.current, point(event))
      onChange()
    } else if (event.type === 'pointerup' && finished.tool === 'spawn') {
      const end = point(event)
      const delta = { x: end.x - finished.start.x, y: end.y - finished.start.y }
      const launch = Math.hypot(delta.x, delta.y) > 5
        ? { x: delta.x / camera.zoom, y: delta.y / camera.zoom }
        : undefined
      const path = launch ? finished.path.map(({ x, y }) => camera.world(x, y)) : undefined
      useTool('spawn', camera.world(finished.start.x, finished.start.y), launch, path)
    } else if (event.type === 'pointerup' && event.pointerType === 'touch'
      && finished.tool !== 'attract' && finished.tool !== 'repel') {
      const position = point(event)
      useTool(finished.tool, camera.world(position.x, position.y))
    } else {
      onChange()
    }
  }

  function onWheel(event: WheelEvent) {
    event.preventDefault()
    const { x, y } = point(event)
    camera.zoomAt(Math.exp(-Math.max(-100, Math.min(100, event.deltaY)) * 0.004), x, y)
    onChange()
  }

  function onKeyDown(event: KeyboardEvent) {
    const pan = arrowPan[event.key]
    if (pan) {
      event.preventDefault()
      camera.x += pan[0]
      camera.y += pan[1]
      onChange()
      return
    }
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    if (!event.repeat) useTool(getTool(), camera.world(simulation.width / 2, simulation.height / 2))
  }

  function releaseKeyboardForce() {
    if (gesture || !simulation.pointerForce) return
    simulation.pointerForce = undefined
    onChange()
  }

  function onKeyUp(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') releaseKeyboardForce()
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerEnd)
  canvas.addEventListener('pointercancel', onPointerEnd)
  canvas.addEventListener('lostpointercapture', onPointerEnd)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('keydown', onKeyDown)
  canvas.addEventListener('keyup', onKeyUp)
  canvas.addEventListener('blur', releaseKeyboardForce)
  return {
    cancel,
    get preview() { return gesture?.tool === 'spawn' ? gesture : undefined },
    dispose() {
      cancel()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerEnd)
      canvas.removeEventListener('pointercancel', onPointerEnd)
      canvas.removeEventListener('lostpointercapture', onPointerEnd)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('keydown', onKeyDown)
      canvas.removeEventListener('keyup', onKeyUp)
      canvas.removeEventListener('blur', releaseKeyboardForce)
    },
  }
}
