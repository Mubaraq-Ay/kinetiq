import { useEffect, useRef, useState } from 'react'
import { createSession, type Stats } from './canvas/session'
import type { Tool } from './canvas/input'
import type { Mode } from './physics/simulation'

const initialStats: Stats = { fps: 0, count: 0, limit: 0, elapsed: 0 }
const modes: Record<Mode, string> = {
  chamber: 'Particle Chamber',
  orbit: 'Orbit',
  magnetic: 'Magnetic Field',
  swarm: 'Swarm',
  fluid: 'Fluid',
}
const toolHelp: Record<Tool, string> = {
  spawn: 'Click or tap to spawn particles.',
  attract: 'Press and hold to pull particles toward the pointer.',
  repel: 'Press and hold to push particles away from the pointer.',
  gravity: 'Click or tap to place a gravity source. Reset to remove added sources.',
  magnetic: 'Click or tap to place a stylised magnetic source. Reset to remove added sources.',
}

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const session = useRef<ReturnType<typeof createSession>>(undefined)
  const [stats, setStats] = useState(initialStats)
  const [paused, setPaused] = useState(false)
  const [gravity, setGravity] = useState(0)
  const [restitution, setRestitution] = useState(0.86)
  const [collisions, setCollisions] = useState(true)
  const [glow, setGlow] = useState(false)
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<Mode>('chamber')
  const [tool, setTool] = useState<Tool>('spawn')
  const [strength, setStrength] = useState(100)
  const [neighbourStrength, setNeighbourStrength] = useState(100)
  const [radius, setRadius] = useState(140)
  const [settingsOpen, setSettingsOpen] = useState(false)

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

  function loadExperiment(next: Mode) {
    const current = session.current
    if (!current) return
    const gravity = next === 'fluid' ? 170 : 0
    const restitution = next === 'fluid' ? 0.2 : 0.86
    const collisions = next !== 'orbit' && next !== 'swarm'
    current.simulation.mode = next
    current.simulation.gravity = gravity
    current.simulation.restitution = restitution
    current.simulation.collisions = collisions
    current.simulation.strength = 100
    current.simulation.neighbourStrength = 100
    current.simulation.forceRadius = 140
    setMode(next)
    setGravity(gravity)
    setRestitution(restitution)
    setCollisions(collisions)
    setStrength(100)
    setNeighbourStrength(100)
    setRadius(140)
    current.reset()
  }

  return (
    <div className="shell">
      <header className="top flex items-center justify-between">
        <div className="brand">KINETIQ</div>
        <div className="telemetry flex items-center gap-5" aria-label="Simulation telemetry">
          <span className="status"><i data-paused={paused} />{ready ? (paused ? 'Paused' : 'Running') : 'Unavailable'}</span>
          <span><b>{stats.fps || '—'}</b> FPS</span>
          <span><b>{stats.count}</b> particles</span>
        </div>
      </header>

      <main className="workspace">
        <section className="experiment flex items-end justify-between gap-4" aria-labelledby="experiment-title">
          <div>
            <h1 id="experiment-title">{modes[mode]}</h1>
          </div>
          <div className="actions flex gap-2">
            <button disabled={!ready} onClick={() => loadExperiment(mode)} title="Restore the starting particles and physics settings">Reset</button>
            <button className="primary" disabled={!ready} onClick={() => setPaused(!paused)}>
              {paused ? 'Resume' : 'Pause'}
            </button>
          </div>
        </section>

        <div className="lab">
          <section className="stage" aria-label="Simulation">
            <canvas ref={canvas} tabIndex={0} aria-label="Particle chamber" aria-describedby="spawn-help" />
            <span className="stage-time" aria-label="Elapsed simulation time">{stats.elapsed.toFixed(1)} s</span>
            {!ready && <p className="canvas-error">Canvas 2D is unavailable in this browser.</p>}
          </section>

          <button type="button" className="mobile-settings" aria-expanded={settingsOpen}
            aria-controls="chamber-controls" onClick={() => setSettingsOpen(!settingsOpen)}>
            {settingsOpen ? 'Hide settings' : 'Settings'}
          </button>
          <aside id="chamber-controls" className="controls" data-mobile-open={settingsOpen} aria-label="Chamber controls">
            <div className="panel-section">
              <label className="select-label">Experiment
                <select disabled={!ready} value={mode} onChange={(event) => loadExperiment(event.target.value as Mode)}>
                  {Object.entries(modes).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                </select>
              </label>
              <label className="select-label">Canvas tool
                <select disabled={!ready} value={tool} onChange={(event) => {
                  const next = event.target.value as Tool
                  setTool(next)
                  session.current?.setTool(next)
                }}>
                  <option value="spawn">Spawn</option>
                  <option value="attract">Attract</option>
                  <option value="repel">Repel</option>
                  <option value="gravity">Gravity source</option>
                  <option value="magnetic">Magnetic source</option>
                </select>
              </label>
              <p id="spawn-help">{toolHelp[tool]} With the canvas focused, use Space or Enter at its center.</p>
              {tool === 'spawn' && <button className="spawn" disabled={!ready || stats.count >= stats.limit} onClick={() => session.current?.spawn()}>
                Spawn particles
              </button>}
              {tool !== 'spawn' && <label className="range">
                <span>Force strength <output>{strength}</output></span>
                <input type="range" min="10" max="250" value={strength} onChange={(event) => {
                  const value = event.target.valueAsNumber
                  setStrength(value)
                  if (session.current) session.current.simulation.strength = value
                }} />
              </label>}
              {(tool === 'attract' || tool === 'repel' || tool === 'magnetic') && <label className="range">
                <span>Force radius <output>{radius} px</output></span>
                <input type="range" min="30" max="350" value={radius} onChange={(event) => {
                  const value = event.target.valueAsNumber
                  setRadius(value)
                  if (session.current) session.current.simulation.forceRadius = value
                }} />
              </label>}
            </div>
            <fieldset className="panel-section" disabled={!ready}>
              <legend>Physics</legend>
              <div className="panel-fields">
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
                  <span>Particle collisions</span>
                  <input type="checkbox" checked={collisions} onChange={(event) => setCollisions(event.target.checked)} />
                </label>
                {(mode === 'swarm' || mode === 'fluid') && <label className="range">
                  <span>{mode === 'swarm' ? 'Flocking' : 'Fluid'} strength <output>{neighbourStrength}</output></span>
                  <input type="range" min="10" max="250" value={neighbourStrength} onChange={(event) => {
                    const value = event.target.valueAsNumber
                    setNeighbourStrength(value)
                    if (session.current) session.current.simulation.neighbourStrength = value
                  }} />
                </label>}
                {mode === 'magnetic' && <p>Charged particles circulate in opposite directions in this stylised field.</p>}
                {mode === 'fluid' && <p>Short-range pressure and velocity smoothing approximate fluid motion.</p>}
              </div>
            </fieldset>
            <fieldset className="panel-section" disabled={!ready}>
              <legend>Rendering</legend>
              <div className="panel-fields">
                <label className="toggle">
                  <span>Particle glow</span>
                  <input type="checkbox" checked={glow} onChange={(event) => setGlow(event.target.checked)} />
                </label>
                <p className="capacity-row"><span>Particle capacity</span> <span className="capacity">{stats.count} / {stats.limit}</span></p>
              </div>
            </fieldset>
          </aside>
        </div>
      </main>
    </div>
  )
}
