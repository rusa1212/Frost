const movementKeys = {
  ArrowUp: 'UP',
  KeyW: 'UP',
  ArrowDown: 'DOWN',
  KeyS: 'DOWN',
  ArrowLeft: 'LEFT',
  KeyA: 'LEFT',
  ArrowRight: 'RIGHT',
  KeyD: 'RIGHT',
}

const movementCodes = new Set(Object.keys(movementKeys))
const worldBounds = { x: 2400, y: 1600 }
const avatarSpeed = 220
const gridSpacing = 96

function modulo(value, divisor) {
  return ((value % divisor) + divisor) % divisor
}

export function createGameEngine(canvas, onDebugUpdate) {
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('This browser does not support the 2D canvas renderer.')
  }

  const keysDown = new Set()
  const state = {
    width: 1,
    height: 1,
    avatar: { x: 0, y: 0 },
    camera: { x: 0, y: 0 },
    elapsed: 0,
    fps: 0,
    frameTime: 0,
    frameCount: 0,
    fpsElapsed: 0,
  }

  let animationFrame = 0
  let previousFrameTime = null
  let lastDebugUpdate = 0
  let destroyed = false

  function publishDebug() {
    const directions = [...new Set([...keysDown].map((code) => movementKeys[code]))]
    onDebugUpdate({
      fps: state.fps,
      frameTime: state.frameTime,
      elapsed: state.elapsed,
      avatar: { ...state.avatar },
      camera: { ...state.camera },
      directions,
    })
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect()
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)

    state.width = Math.max(bounds.width, 1)
    state.height = Math.max(bounds.height, 1)
    canvas.width = Math.round(state.width * pixelRatio)
    canvas.height = Math.round(state.height * pixelRatio)
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    render()
  }

  function drawBackground() {
    const { width, height, camera } = state
    const sky = context.createLinearGradient(0, 0, width * 0.85, height)
    sky.addColorStop(0, '#111e33')
    sky.addColorStop(0.52, '#17283d')
    sky.addColorStop(1, '#1a3043')
    context.fillStyle = sky
    context.fillRect(0, 0, width, height)

    const glow = context.createRadialGradient(
      width * 0.52, height * 0.43, 0,
      width * 0.52, height * 0.43, Math.max(width, height) * 0.66,
    )
    glow.addColorStop(0, 'rgba(89, 128, 151, 0.12)')
    glow.addColorStop(1, 'rgba(10, 20, 34, 0)')
    context.fillStyle = glow
    context.fillRect(0, 0, width, height)

    const offsetX = modulo(width / 2 - camera.x, gridSpacing)
    const offsetY = modulo(height / 2 - camera.y, gridSpacing)
    context.lineWidth = 1
    context.strokeStyle = 'rgba(211, 228, 235, 0.055)'
    context.beginPath()
    for (let x = offsetX; x <= width; x += gridSpacing) {
      context.moveTo(x, 0)
      context.lineTo(x, height)
    }
    for (let y = offsetY; y <= height; y += gridSpacing) {
      context.moveTo(0, y)
      context.lineTo(width, y)
    }
    context.stroke()

    const horizon = height * 0.77
    const ground = context.createLinearGradient(0, horizon, 0, height)
    ground.addColorStop(0, 'rgba(193, 214, 219, 0.025)')
    ground.addColorStop(1, 'rgba(193, 214, 219, 0.085)')
    context.fillStyle = ground
    context.fillRect(0, horizon, width, height - horizon)
    context.strokeStyle = 'rgba(225, 238, 239, 0.13)'
    context.beginPath()
    context.moveTo(0, horizon)
    context.lineTo(width, horizon)
    context.stroke()
  }

  function drawAvatar() {
    const x = state.width / 2
    const y = state.height / 2

    context.save()
    context.translate(x, y)

    context.fillStyle = 'rgba(5, 14, 25, 0.36)'
    context.beginPath()
    context.ellipse(0, 25, 20, 6, 0, 0, Math.PI * 2)
    context.fill()

    context.lineCap = 'round'
    context.strokeStyle = '#d5a77e'
    context.lineWidth = 6
    context.beginPath()
    context.moveTo(-8, 8)
    context.lineTo(-11, 20)
    context.moveTo(8, 8)
    context.lineTo(11, 20)
    context.stroke()

    context.strokeStyle = '#33485c'
    context.lineWidth = 7
    context.beginPath()
    context.moveTo(-11, 20)
    context.lineTo(-15, 21)
    context.moveTo(11, 20)
    context.lineTo(15, 21)
    context.stroke()

    context.fillStyle = '#b96657'
    context.beginPath()
    context.roundRect(-13, -7, 26, 22, 8)
    context.fill()

    context.strokeStyle = '#d5a77e'
    context.lineWidth = 5
    context.beginPath()
    context.moveTo(-12, -1)
    context.lineTo(-17, 7)
    context.moveTo(12, -1)
    context.lineTo(17, 7)
    context.stroke()

    context.fillStyle = '#edc59d'
    context.beginPath()
    context.arc(0, -16, 9, 0, Math.PI * 2)
    context.fill()

    context.fillStyle = '#f1eee5'
    context.beginPath()
    context.moveTo(-10, -20)
    context.lineTo(-7, -30)
    context.lineTo(4, -30)
    context.lineTo(10, -20)
    context.closePath()
    context.fill()
    context.fillStyle = '#c76d5c'
    context.fillRect(-10, -21, 20, 3)
    context.beginPath()
    context.arc(4, -30, 3, 0, Math.PI * 2)
    context.fill()

    context.restore()
  }

  function render() {
    context.clearRect(0, 0, state.width, state.height)
    drawBackground()
    drawAvatar()
  }

  function update(deltaSeconds) {
    const horizontal = Number(keysDown.has('ArrowRight') || keysDown.has('KeyD'))
      - Number(keysDown.has('ArrowLeft') || keysDown.has('KeyA'))
    const vertical = Number(keysDown.has('ArrowDown') || keysDown.has('KeyS'))
      - Number(keysDown.has('ArrowUp') || keysDown.has('KeyW'))
    const magnitude = Math.hypot(horizontal, vertical) || 1

    state.avatar.x = Math.max(
      -worldBounds.x,
      Math.min(worldBounds.x, state.avatar.x + (horizontal / magnitude) * avatarSpeed * deltaSeconds),
    )
    state.avatar.y = Math.max(
      -worldBounds.y,
      Math.min(worldBounds.y, state.avatar.y + (vertical / magnitude) * avatarSpeed * deltaSeconds),
    )
    state.camera.x = state.avatar.x
    state.camera.y = state.avatar.y
    state.elapsed += deltaSeconds
  }

  function frame(timestamp) {
    if (destroyed) return

    const deltaSeconds = previousFrameTime === null
      ? 0
      : Math.min((timestamp - previousFrameTime) / 1000, 0.05)
    previousFrameTime = timestamp
    state.frameTime = deltaSeconds * 1000
    state.frameCount += 1
    state.fpsElapsed += deltaSeconds

    if (state.fpsElapsed >= 0.25) {
      state.fps = Math.round(state.frameCount / state.fpsElapsed)
      state.frameCount = 0
      state.fpsElapsed = 0
    }

    update(deltaSeconds)
    render()

    if (timestamp - lastDebugUpdate >= 100) {
      publishDebug()
      lastDebugUpdate = timestamp
    }
    animationFrame = window.requestAnimationFrame(frame)
  }

  function onKeyDown(event) {
    if (!movementCodes.has(event.code)) return
    event.preventDefault()
    keysDown.add(event.code)
  }

  function onKeyUp(event) {
    if (movementCodes.has(event.code)) keysDown.delete(event.code)
  }

  function onWindowBlur() {
    keysDown.clear()
  }

  function onResetKey(event) {
    if (event.code !== 'KeyR' || event.repeat) return
    const target = event.target
    if (target instanceof HTMLElement && target.closest('button, input, textarea, select')) return
    reset()
  }

  function reset() {
    keysDown.clear()
    state.avatar.x = 0
    state.avatar.y = 0
    state.camera.x = 0
    state.camera.y = 0
    state.elapsed = 0
    state.fps = 0
    state.frameTime = 0
    state.frameCount = 0
    state.fpsElapsed = 0
    previousFrameTime = null
    render()
    publishDebug()
  }

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('keydown', onResetKey)
  window.addEventListener('blur', onWindowBlur)
  resize()
  publishDebug()
  animationFrame = window.requestAnimationFrame(frame)

  return {
    reset,
    destroy() {
      destroyed = true
      window.cancelAnimationFrame(animationFrame)
      resizeObserver.disconnect()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('keydown', onResetKey)
      window.removeEventListener('blur', onWindowBlur)
    },
  }
}
