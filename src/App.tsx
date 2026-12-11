import { useEffect, useRef, useState } from 'react'
import { createSession, type Stats } from './canvas/session'

const initialStats: Stats = { fps: 0, count: 0, limit: 0, elapsed: 0 }

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const session = useRef<ReturnType<typeof createSession>>(undefined)
  const [stats, setStats] = useState(initialStats)
  const [paused, setPaused] = useState(false)
  const [gravity, setGravity] = useState(0)
  const [restitution, setRestitution] = useState(0.86)
  const [collisions, setCollisions] = useState(true)
  const [glow, setGlow] = useState(true)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const current = createSession(canvas.current!, setStats)
    session.current = current
    setReady(Boolean(current))
    return () => current?.dispose()
  }, [])

  useEffect(() => {
    const current = session.current
    if (!current) return
    current.simulation.gravity = gravity
    current.simulation.restitution = restitution
    current.simulation.collisions = collisions
    current.setPaused(paused)
    current.setGlow(glow)
  }, [gravity, restitution, collisions, paused, glow])

  function reset() {
    const current = session.current
    if (!current) return
    current.simulation.gravity = 0
    current.simulation.restitution = 0.86
    current.simulation.collisions = true
    setGravity(0)
    setRestitution(0.86)
    setCollisions(true)
    current.reset()
  }

  return (
    <div className="shell">
      <header className="top flex items-center justify-between">
        <div className="brand flex items-center gap-3">
          <span className="brand-mark" aria-hidden="true">✳</span>
          <span>KINETIQ</span>
        </div>
        <div className="telemetry flex items-center gap-5" aria-label="Simulation telemetry">
          <span className="status"><i data-paused={paused} />{ready ? (paused ? 'Paused' : 'Running') : 'Unavailable'}</span>
          <span><b>{stats.fps || '—'}</b> FPS</span>
          <span><b>{stats.count}</b> particles</span>
        </div>
      </header>

      <main className="workspace">
        <section className="experiment flex items-end justify-between gap-4" aria-labelledby="experiment-title">
          <div>
            <p className="technical">Particle playground</p>
            <h1 id="experiment-title">Particle Chamber</h1>
          </div>
          <div className="actions flex gap-2">
            <button disabled={!ready} onClick={reset} title="Restore the starting particles and physics settings">Reset</button>
            <button className="primary" disabled={!ready} onClick={() => setPaused(!paused)}>
              <span aria-hidden="true">{paused ? '▶' : 'Ⅱ'}</span> {paused ? 'Resume' : 'Pause'}
            </button>
          </div>
        </section>

        <div className="lab">
          <section className="stage" aria-label="Simulation">
            <canvas ref={canvas} tabIndex={0} aria-label="Particle chamber" aria-describedby="spawn-help" />
            <span className="stage-label technical" aria-hidden="true">XY plane</span>
            <span className="stage-time technical" aria-label="Elapsed simulation time">{stats.elapsed.toFixed(1)} s</span>
            <span className="reticle" aria-hidden="true">+</span>
            {!ready && <p className="canvas-error">Canvas 2D is unavailable in this browser.</p>}
          </section>

          <aside className="controls" aria-label="Chamber controls">
            <div className="panel-section">
              <h2>Interaction</h2>
              <button className="spawn" disabled={!ready || stats.count >= stats.limit} onClick={() => session.current?.spawn()}>
                <span aria-hidden="true">⊕</span> Spawn particles
              </button>
              <p id="spawn-help">Click or tap the chamber to spawn a burst. With the canvas focused, press Space or Enter.</p>
            </div>
            <fieldset className="panel-section" disabled={!ready}>
              <legend>Physics</legend>
              <label className="range">
                <span>Gravity <output>{gravity} px/s²</output></span>
                <input type="range" min="-200" max="500" step="5" value={gravity}
                  onChange={(event) => setGravity(event.target.valueAsNumber)} />
              </label>
              <label className="range">
                <span>Restitution <output>{restitution.toFixed(2)}</output></span>
                <input type="range" min="0" max="1" step="0.01" value={restitution}
                  onChange={(event) => setRestitution(event.target.valueAsNumber)}
                  title="How much normal speed is retained after a bounce" />
              </label>
              <label className="toggle">
                Particle collisions <input type="checkbox" checked={collisions} onChange={(event) => setCollisions(event.target.checked)} />
              </label>
            </fieldset>
            <fieldset className="panel-section" disabled={!ready}>
              <legend>Rendering</legend>
              <label className="toggle">
                Particle glow <input type="checkbox" checked={glow} onChange={(event) => setGlow(event.target.checked)} />
              </label>
              <p>Particle capacity <span className="capacity">{stats.count} / {stats.limit}</span></p>
            </fieldset>
          </aside>
        </div>
      </main>
    </div>
  )
}
