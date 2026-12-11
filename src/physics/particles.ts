export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  ax: number
  ay: number
  mass: number
  radius: number
  charge: number
  color: string
  lifetime: number
  trail?: { x: number; y: number }[]
}

const palette = ['#c9fb81', '#ecffbf', '#76e0b1', '#51a69b', '#f2fdde']

export function makeParticle(x: number, y: number, random = Math.random): Particle {
  const radius = 1.3 + random() * 2.5
  return {
    x, y, vx: 0, vy: 0, ax: 0, ay: 0, radius,
    mass: (radius / 2) ** 2,
    charge: 0,
    color: palette[Math.floor(random() * palette.length)],
    lifetime: Infinity,
  }
}

export function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}
