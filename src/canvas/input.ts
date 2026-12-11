import { makeParticle } from '../physics/particles'
import type { Simulation } from '../physics/simulation'
import type { Force } from '../physics/forces'

export type Tool = 'spawn' | Force['kind']

export function spawnBurst(simulation: Simulation, x: number, y: number) {
  for (let i = 0; i < 18 && simulation.particles.length < simulation.limit; i++) {
    const angle = Math.random() * Math.PI * 2
    const distance = Math.random() * 20
    const directionX = Math.cos(angle)
    const directionY = Math.sin(angle)
    const particle = makeParticle(x + directionX * distance, y + directionY * distance)
    const speed = 28 + Math.random() * 100
    particle.vx = directionX * speed
    particle.vy = directionY * speed
    particle.charge = i % 2 === 0 ? 1 : -1
    simulation.add(particle)
  }
}

export function bindInput(
  canvas: HTMLCanvasElement,
  simulation: Simulation,
  getTool: () => Tool,
  onChange: () => void,
  onMove: () => void,
) {
  let pointerId: number | undefined
  const point = (event: PointerEvent) => {
    const bounds = canvas.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }

  function useTool(x: number, y: number) {
    const tool = getTool()
    if (tool === 'spawn') {
      spawnBurst(simulation, x, y)
    } else if (tool === 'gravity' || tool === 'magnetic') {
      if (simulation.sources.length < 12) {
        simulation.sources.push({
          x, y, kind: tool,
          strength: tool === 'gravity' ? simulation.strength * 6500 : simulation.strength * 3,
          radius: simulation.forceRadius,
        })
      }
    } else {
      simulation.pointerForce = { x, y, kind: tool, strength: simulation.strength * 4, radius: simulation.forceRadius }
    }
    onChange()
  }

  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || pointerId !== undefined) return
    const { x, y } = point(event)
    useTool(x, y)
    if (simulation.pointerForce) {
      pointerId = event.pointerId
      canvas.setPointerCapture(pointerId)
    }
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerId !== pointerId || !simulation.pointerForce) return
    const { x, y } = point(event)
    simulation.pointerForce.x = x
    simulation.pointerForce.y = y
    onMove()
  }

  function onPointerEnd(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    simulation.pointerForce = undefined
    pointerId = undefined
    onChange()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    if (!event.repeat) useTool(simulation.width / 2, simulation.height / 2)
  }

  function onKeyUp(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') releaseKeyboardForce()
  }

  function releaseKeyboardForce() {
    if (pointerId !== undefined || !simulation.pointerForce) return
    simulation.pointerForce = undefined
    onChange()
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerEnd)
  canvas.addEventListener('pointercancel', onPointerEnd)
  canvas.addEventListener('lostpointercapture', onPointerEnd)
  canvas.addEventListener('keydown', onKeyDown)
  canvas.addEventListener('keyup', onKeyUp)
  canvas.addEventListener('blur', releaseKeyboardForce)
  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', onPointerEnd)
    canvas.removeEventListener('pointercancel', onPointerEnd)
    canvas.removeEventListener('lostpointercapture', onPointerEnd)
    canvas.removeEventListener('keydown', onKeyDown)
    canvas.removeEventListener('keyup', onKeyUp)
    canvas.removeEventListener('blur', releaseKeyboardForce)
  }
}
