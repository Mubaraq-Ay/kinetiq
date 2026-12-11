export class Camera {
  zoom = 1
  x = 0
  y = 0

  world(x: number, y: number) {
    return { x: (x - this.x) / this.zoom, y: (y - this.y) / this.zoom }
  }

  zoomAt(factor: number, x: number, y: number) {
    const anchor = this.world(x, y)
    this.zoom = Math.max(0.5, Math.min(4, this.zoom * factor))
    this.x = x - anchor.x * this.zoom
    this.y = y - anchor.y * this.zoom
  }

  reset() {
    this.zoom = 1
    this.x = 0
    this.y = 0
  }
}
