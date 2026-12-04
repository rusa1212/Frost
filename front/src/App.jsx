import { useEffect, useRef, useState } from 'react'
import { createGameEngine } from './game/createGameEngine.js'
import './App.css'

const initialDebug = {
  fps: 0,
  frameTime: 0,
  elapsed: 0,
  avatar: { x: 0, y: 0 },
  camera: { x: 0, y: 0 },
  directions: [],
}

function formatCoordinate(value) {
  return Math.round(value).toString().padStart(4, '0')
}

function App() {
  const canvasRef = useRef(null)
  const engineRef = useRef(null)
  const [debug, setDebug] = useState(initialDebug)

  useEffect(() => {
    const engine = createGameEngine(canvasRef.current, setDebug)
    engineRef.current = engine

    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [])

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Frost home">
          <span className="brand-mark" aria-hidden="true">✳</span>
          <span className="brand-name">FROST</span>
          <span className="brand-divider" />
          <span className="brand-caption">WINTER PLAYGROUND</span>
        </a>
        <div className="build-status">
          <span className="status-dot" />
          <span>PROTOTYPE 01</span>
        </div>
      </header>

      <section className="workspace" aria-label="Game prototype">
        <div className="scene-panel">
          <div className="scene-heading">
            <div>
              <p className="eyebrow">CANVAS SANDBOX</p>
              <h1>A little Christmas village.</h1>
            </div>
            <div className="live-indicator">
              <span className="status-dot" />
              LIVE
            </div>
          </div>

          <div className="canvas-frame">
            <canvas
              ref={canvasRef}
              className="game-canvas"
              aria-label="Use WASD or the arrow keys to move the avatar"
              tabIndex={0}
            />
            <div className="canvas-label">
              <span className="label-crosshair" aria-hidden="true">+</span>
              CHRISTMAS VILLAGE
            </div>
            <div className="canvas-help">
              <span className="keycap">W</span>
              <span className="keycap">A</span>
              <span className="keycap">S</span>
              <span className="keycap">D</span>
              <span className="help-or">or</span>
              <span className="keycap keycap-wide">←</span>
              <span className="keycap keycap-wide">↑</span>
              <span className="keycap keycap-wide">↓</span>
              <span className="keycap keycap-wide">→</span>
              <span className="help-caption">TO MOVE</span>
            </div>
            <div className="canvas-coordinate">
              X {formatCoordinate(debug.avatar.x)} <span>·</span> Y {formatCoordinate(debug.avatar.y)}
            </div>
          </div>
          <div className="scene-footer">
            <span>2D WORLD SPACE</span>
            <span>DELTA {debug.frameTime.toFixed(1)} MS</span>
          </div>
        </div>

        <aside className="debug-panel" aria-label="Development controls">
          <div className="panel-title-row">
            <div>
              <p className="eyebrow">DEVELOPER TOOLS</p>
              <h2>Scene telemetry</h2>
            </div>
            <span className="telemetry-icon" aria-hidden="true">⌁</span>
          </div>

          <div className="metric-card">
            <span className="metric-label">FRAME RATE</span>
            <div className="metric-value">{debug.fps}<span> FPS</span></div>
            <div className="meter-track" aria-hidden="true">
              <span style={{ width: `${Math.min(debug.fps / 60, 1) * 100}%` }} />
            </div>
          </div>

          <div className="telemetry-section">
            <h3>AVATAR POSITION</h3>
            <dl className="data-list">
              <div><dt>WORLD X</dt><dd>{debug.avatar.x.toFixed(1)}</dd></div>
              <div><dt>WORLD Y</dt><dd>{debug.avatar.y.toFixed(1)}</dd></div>
            </dl>
          </div>

          <div className="telemetry-section">
            <h3>CAMERA OFFSET</h3>
            <dl className="data-list">
              <div><dt>OFFSET X</dt><dd>{debug.camera.x.toFixed(1)}</dd></div>
              <div><dt>OFFSET Y</dt><dd>{debug.camera.y.toFixed(1)}</dd></div>
            </dl>
          </div>

          <div className="telemetry-section simulation-section">
            <h3>SIMULATION</h3>
            <dl className="data-list">
              <div><dt>ELAPSED</dt><dd>{debug.elapsed.toFixed(1)} s</dd></div>
              <div><dt>INPUT</dt><dd>{debug.directions.length ? debug.directions.join(' · ') : 'IDLE'}</dd></div>
            </dl>
          </div>

          <button
            className="reset-button"
            type="button"
            onClick={() => engineRef.current?.reset()}
          >
            <span aria-hidden="true">↻</span>
            Reset world
            <kbd>R</kbd>
          </button>
        </aside>
      </section>

      <footer className="bottom-bar">
        <span>FROST <span className="footer-muted">/ FOUNDATIONS</span></span>
        <span>MOVE TO EXPLORE <span className="footer-separator">·</span> PRESS R TO RESET</span>
      </footer>
    </main>
  )
}

export default App
