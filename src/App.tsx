import { useEffect, useRef, useState } from 'react'
import { createSession, type Stats } from './canvas/session'
import { defaultSpawnSettings, type SpawnSettings, type Tool } from './canvas/input'
import { presets, type Mode } from './physics/presets'
import { defaultEffects, MAX_TRAIL_LENGTH, type EffectSettings } from './canvas/effects'
import { qualityProfiles, type Quality } from './canvas/quality'

const initialStats: Stats = { fps: 0, count: 0, limit: 0, elapsed: 0, zoom: 1, quality: 'balanced' }
const mobileLayout = '(max-width: 750px), (pointer: coarse) and (max-height: 540px)'
const toolHelp: Record<Tool, string> = {
  spawn: 'Tap to spawn particles, or drag in the direction you want to launch them.',
  attract: 'Press and hold to pull particles toward the pointer.',
  repel: 'Press and hold to push particles away from the pointer.',
  gravity: 'Click or tap to place a gravity source. Reset to remove added sources.',
  magnetic: 'Click or tap to place a stylised magnetic source. Reset to remove added sources.',
  explosion: 'Click or tap to scatter nearby particles and release a burst.',
  select: 'Click or tap a particle to inspect it.',
  pan: 'Drag or use the arrow keys to move the view.',
}
const toolLabels: Record<Tool, string> = {
  spawn: 'Spawn', attract: 'Attract', repel: 'Repel', gravity: 'Gravity source',
  magnetic: 'Magnetic source', explosion: 'Explosion', select: 'Select particle', pan: 'Pan',
}
const effectLabels: Record<Exclude<keyof EffectSettings, 'trailLength'>, string> = {
  glow: 'Particle glow',
  trails: 'Motion trails',
  connections: 'Particle connections',
  vectors: 'Velocity vectors',
  speedShading: 'Shade by speed',
  impacts: 'Collision feedback',
  grid: 'Grid',
  fields: 'Field patterns',
}
const toolOptions = Object.entries(toolLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)

const spawnControls: { key: keyof SpawnSettings; label: string; min: number; max: number; step: number }[] = [
  { key: 'count', label: 'Particles per burst', min: 1, max: 100, step: 1 },
  { key: 'size', label: 'Particle size', min: 1, max: 8, step: 0.5 },
  { key: 'mass', label: 'Mass multiplier', min: 0.25, max: 4, step: 0.25 },
  { key: 'velocity', label: 'Launch speed', min: 10, max: 200, step: 5 },
]

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const session = useRef<ReturnType<typeof createSession>>(undefined)
  const dialog = useRef<HTMLDialogElement>(null)
  const [stats, setStats] = useState(initialStats)
  const [paused, setPaused] = useState(false)
  const [gravity, setGravity] = useState(0)
  const [restitution, setRestitution] = useState(0.86)
  const [collisions, setCollisions] = useState(true)
  const [effects, setEffects] = useState(defaultEffects)
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<Mode>('chamber')
  const [tool, setTool] = useState<Tool>('spawn')
  const [strength, setStrength] = useState(100)
  const [neighbourStrength, setNeighbourStrength] = useState(100)
  const [radius, setRadius] = useState(140)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mobile, setMobile] = useState(() => matchMedia(mobileLayout).matches)
  const [speed, setSpeed] = useState(1)
  const [quality, setQuality] = useState<Quality>('auto')
  const [drag, setDrag] = useState(0)
  const [spawnSettings, setSpawnSettings] = useState(defaultSpawnSettings)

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
    current.simulation.drag = drag
    current.setPaused(paused)
  }, [gravity, restitution, collisions, drag, paused])

  useEffect(() => {
    session.current?.setEffects(effects)
  }, [effects])

  useEffect(() => {
    const media = matchMedia(mobileLayout)
    const sync = () => {
      setMobile(media.matches)
      if (!media.matches) setSettingsOpen(false)
    }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const sheet = dialog.current
    if (settingsOpen && sheet && !sheet.open) sheet.showModal()
    if (!settingsOpen && sheet?.open) sheet.close()
  }, [mobile, settingsOpen])

  function chooseTool(next: Tool) {
    setTool(next)
    session.current?.setTool(next)
  }

  function loadExperiment(next: Mode) {
    const current = session.current
    if (!current) return
    const { gravity, restitution, collisions, drag } = presets[next]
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
    setDrag(drag)
    setStrength(100)
    setNeighbourStrength(100)
    setRadius(140)
    current.reset()
  }

  const SettingsPanel = mobile ? 'dialog' : 'aside'

  return (
    <div className="shell">
      <header className="top flex items-center justify-between">
        <div className="brand">KINETIQ</div>
        <div className="telemetry flex items-center gap-5" aria-label="Simulation telemetry">
          <span className="status"><i data-paused={paused} />{ready ? (paused ? 'Paused' : 'Running') : 'Unavailable'}</span>
          <span><b>{stats.fps || '—'}</b> FPS</span>
          <span><b>{stats.count}</b> particles</span>
          <span className="telemetry-quality" title="Active simulation quality">{qualityProfiles[stats.quality].label}</span>
        </div>
      </header>

      <main className="workspace">
        <section className="experiment flex items-end justify-between gap-4" aria-labelledby="experiment-title">
          <div>
            <h1 id="experiment-title">{presets[mode].name}</h1>
          </div>
          <div className="actions flex gap-2">
            <button disabled={!ready || !stats.count} onClick={() => session.current?.clear()} title="Remove all particles">Clear</button>
            <button disabled={!ready} onClick={() => loadExperiment(mode)} title="Restore the starting particles and physics settings">Reset</button>
            <button className="primary desktop-pause" disabled={!ready} onClick={() => setPaused(!paused)}>
              {paused ? 'Resume' : 'Pause'}
            </button>
          </div>
        </section>

        <div className="lab">
          <section className="stage" aria-label="Simulation">
            <canvas ref={canvas} tabIndex={0} aria-label="Particle chamber" aria-describedby="spawn-help" />
            <div className="view-controls" role="group" aria-label="Canvas view">
              <button disabled={!ready || stats.zoom <= 0.5} onClick={() => session.current?.zoom(0.8)} aria-label="Zoom out">−</button>
              <button disabled={!ready} onClick={() => session.current?.resetView()} title="Reset pan and zoom" aria-label="Reset view">
                {Math.round(stats.zoom * 100)}%
              </button>
              <button disabled={!ready || stats.zoom >= 4} onClick={() => session.current?.zoom(1.25)} aria-label="Zoom in">+</button>
            </div>
            {stats.selection && <div className="particle-details">
              Radius {stats.selection.radius.toFixed(1)} px · Mass {stats.selection.mass.toFixed(2)} · Speed {stats.selection.speed.toFixed(0)} px/s
            </div>}
            <span className="stage-time" aria-label="Elapsed simulation time">{stats.elapsed.toFixed(1)} s</span>
            {!ready && <p className="canvas-error">Canvas 2D is unavailable in this browser.</p>}
            {mobile && <div className="mobile-toolbar" role="group" aria-label="Simulation tools">
              <select aria-label="Canvas tool" disabled={!ready} value={tool} onChange={(event) => chooseTool(event.target.value as Tool)}>
                {toolOptions}
              </select>
              <button disabled={!ready} onClick={() => setPaused(!paused)}>{paused ? 'Resume' : 'Pause'}</button>
              <button type="button" aria-haspopup="dialog" aria-expanded={settingsOpen} aria-controls="chamber-controls"
                onClick={() => setSettingsOpen(true)}>Settings</button>
            </div>}
          </section>

          <SettingsPanel id="chamber-controls" className="controls" aria-label={mobile ? 'Settings' : 'Chamber controls'}
            ref={(node) => { dialog.current = node instanceof HTMLDialogElement ? node : null }}
            onClose={() => setSettingsOpen(false)}
            onClick={mobile ? (event) => {
              if (event.target !== event.currentTarget) return
              const bounds = event.currentTarget.getBoundingClientRect()
              if (event.clientY < bounds.top || event.clientY > bounds.bottom
                || event.clientX < bounds.left || event.clientX > bounds.right) setSettingsOpen(false)
            } : undefined}>
            {mobile && <div className="sheet-heading">
              <h2>Settings</h2>
              <button type="button" onClick={() => setSettingsOpen(false)}>Done</button>
            </div>}
            <div className="panel-section">
              <label className="select-label">Experiment
                <select disabled={!ready} value={mode} onChange={(event) => loadExperiment(event.target.value as Mode)}>
                  {Object.entries(presets).map(([value, preset]) => <option key={value} value={value}>{preset.name}</option>)}
                </select>
              </label>
              {!mobile && <label className="select-label">Canvas tool
                <select disabled={!ready} value={tool} onChange={(event) => chooseTool(event.target.value as Tool)}>
                  {toolOptions}
                </select>
              </label>}
              <p id="spawn-help">
                {toolHelp[tool]} {mobile ? 'Pinch to zoom or drag with two fingers to pan.'
                  : tool !== 'pan' && 'With the canvas focused, use Space or Enter at its center.'}
              </p>
              {tool === 'spawn' && <button className="spawn" disabled={!ready || stats.count >= stats.limit} onClick={() => session.current?.spawn()}>
                Spawn particles
              </button>}
              {tool !== 'spawn' && tool !== 'select' && tool !== 'pan' && <label className="range">
                <span>Force strength <span className="readout" aria-hidden="true">{strength}</span></span>
                <input type="range" min="10" max="250" value={strength} onChange={(event) => {
                  const value = event.target.valueAsNumber
                  setStrength(value)
                  if (session.current) session.current.simulation.strength = value
                }} />
              </label>}
              {(tool === 'attract' || tool === 'repel' || tool === 'magnetic' || tool === 'explosion') && <label className="range">
                <span>Force radius <span className="readout" aria-hidden="true">{radius} px</span></span>
                <input type="range" min="30" max="350" value={radius} onChange={(event) => {
                  const value = event.target.valueAsNumber
                  setRadius(value)
                  if (session.current) session.current.simulation.forceRadius = value
                }} />
              </label>}
              {(tool === 'spawn' || tool === 'explosion') && spawnControls.filter(({ key }) => tool === 'spawn' || key !== 'velocity').map(({ key, label, min, max, step }) => (
                <label className="range" key={key}>
                  <span>{label} <span className="readout" aria-hidden="true">{spawnSettings[key]}</span></span>
                  <input type="range" min={min} max={max} step={step} value={spawnSettings[key]} onChange={(event) => {
                    const value = event.target.valueAsNumber
                    setSpawnSettings((settings) => ({ ...settings, [key]: value }))
                    if (session.current) session.current.spawnSettings[key] = value
                  }} />
                </label>
              ))}
            </div>
            <fieldset className="panel-section" disabled={!ready}>
              <legend>Physics</legend>
              <div className="panel-fields">
                <label className="range">
                  <span>Simulation speed <span className="readout" aria-hidden="true">{speed.toFixed(2)}×</span></span>
                  <input type="range" min="0.25" max="2" step="0.25" value={speed} onChange={(event) => {
                    const value = event.target.valueAsNumber
                    setSpeed(value)
                    session.current?.setSpeed(value)
                  }} />
                </label>
                <label className="range">
                  <span>Drag <span className="readout" aria-hidden="true">{drag.toFixed(2)} /s</span></span>
                  <input type="range" min="0" max="2" step="0.05" value={drag}
                    onChange={(event) => setDrag(event.target.valueAsNumber)} />
                </label>
                <label className="range">
                  <span>Gravity <span className="readout" aria-hidden="true">{gravity} px/s²</span></span>
                  <input type="range" min="-200" max="500" step="5" value={gravity}
                    onChange={(event) => setGravity(event.target.valueAsNumber)} />
                </label>
                <label className="range">
                  <span>Restitution <span className="readout" aria-hidden="true">{restitution.toFixed(2)}</span></span>
                  <input type="range" min="0" max="1" step="0.01" value={restitution}
                    onChange={(event) => setRestitution(event.target.valueAsNumber)}
                    title="How much normal speed is retained after a bounce" />
                </label>
                <label className="toggle">
                  <span>Particle collisions</span>
                  <input type="checkbox" checked={collisions} onChange={(event) => setCollisions(event.target.checked)} />
                </label>
                {(mode === 'swarm' || mode === 'fluid') && <label className="range">
                  <span>{mode === 'swarm' ? 'Flocking' : 'Fluid'} strength <span className="readout" aria-hidden="true">{neighbourStrength}</span></span>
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
                <label className="select-label">Quality
                  <select value={quality} onChange={(event) => {
                    const next = event.target.value as Quality
                    setQuality(next)
                    session.current?.setQuality(next)
                  }}>
                    <option value="auto">Auto</option>
                    {Object.entries(qualityProfiles).map(([value, profile]) => <option value={value} key={value}>{profile.label}</option>)}
                  </select>
                </label>
                {quality === 'auto' && <p>Active quality <span className="readout">{qualityProfiles[stats.quality].label}</span></p>}
                {Object.entries(effectLabels).map(([key, label]) => {
                  const effect = key as keyof typeof effectLabels
                  return <label className="toggle" key={key}>
                    <span>{label}</span>
                    <input type="checkbox" checked={effects[effect]} onChange={(event) => {
                      const enabled = event.target.checked
                      setEffects((current) => ({ ...current, [effect]: enabled }))
                    }} />
                  </label>
                })}
                {effects.trails && <label className="range">
                  <span>Trail length <span className="readout" aria-hidden="true">{effects.trailLength}</span></span>
                  <input type="range" min="4" max={MAX_TRAIL_LENGTH} value={effects.trailLength} onChange={(event) => {
                    const trailLength = event.target.valueAsNumber
                    setEffects((current) => ({ ...current, trailLength }))
                  }} />
                </label>}
                <p className="capacity-row"><span>Particles / spawn limit</span> <span className="capacity">{stats.count} / {stats.limit}</span></p>
                {stats.count > stats.limit && <p>Existing particles stay active. Clear or reset to spawn again.</p>}
              </div>
            </fieldset>
          </SettingsPanel>
        </div>
      </main>
    </div>
  )
}
