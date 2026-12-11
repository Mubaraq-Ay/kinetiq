import { makeParticle } from '../physics/particles'
import type { Simulation } from '../physics/simulation'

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
    simulation.add(particle)
  }
}

export function bindSpawn(canvas: HTMLCanvasElement, simulation: Simulation, onSpawn: () => void) {
  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return
    const bounds = canvas.getBoundingClientRect()
    spawnBurst(simulation, event.clientX - bounds.left, event.clientY - bounds.top)
    onSpawn()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    if (event.repeat) return
    spawnBurst(simulation, simulation.width / 2, simulation.height / 2)
    onSpawn()
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('keydown', onKeyDown)
  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('keydown', onKeyDown)
  }
}
