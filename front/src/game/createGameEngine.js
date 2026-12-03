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
const starCount = 140
const snowTargetDensity = 0.00018
const snowMinCount = 55
const snowMaxCount = 180
const villageSpacing = 360
const villageScrollFactor = 0.22
const avatarCameraScale = 0.35
const farForestScrollFactor = 0.08
const nearGroundScrollFactor = 0.65
const warmLightColor = 'rgba(248, 191, 112, '
const warmLightPulse = 0.82
const warmLightGlow = 18

function seededNoise(index, seed = 0) {
  const value = Math.sin(index * 12.9898 + seed * 78.233) * 43758.5453
  return value - Math.floor(value)
}

function modulo(value, divisor) {
  return ((value % divisor) + divisor) % divisor
}

export function createGameEngine(canvas, onDebugUpdate) {
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('This browser does not support the 2D canvas renderer.')
  }

  const keysDown = new Set()
  const snowParticles = []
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

  function createSnowParticle(spawnAbove = false) {
    const index = snowParticles.length
    return {
      x: seededNoise(index, 101) * state.width,
      y: spawnAbove
        ? seededNoise(index, 127) * -state.height * 0.35
        : seededNoise(index, 151) * state.height,
      radius: 0.7 + seededNoise(index, 173) * 1.55,
      speed: 14 + seededNoise(index, 199) * 30,
      drift: 5 + seededNoise(index, 223) * 12,
      phase: seededNoise(index, 251) * Math.PI * 2,
      opacity: 0.28 + seededNoise(index, 277) * 0.48,
    }
  }

  function syncSnowParticleCount() {
    const targetCount = Math.max(
      snowMinCount,
      Math.min(snowMaxCount, Math.round(state.width * state.height * snowTargetDensity)),
    )

    while (snowParticles.length < targetCount) {
      snowParticles.push(createSnowParticle(false))
    }
    if (snowParticles.length > targetCount) {
      snowParticles.length = targetCount
    }
  }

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
    syncSnowParticleCount()
    render()
  }

  function drawPine(x, baseY, scale, color) {
    const height = 72 * scale
    context.fillStyle = color
    context.beginPath()
    context.moveTo(x, baseY - height)
    context.lineTo(x - 24 * scale, baseY - height * 0.5)
    context.lineTo(x - 12 * scale, baseY - height * 0.5)
    context.lineTo(x - 34 * scale, baseY - 15 * scale)
    context.lineTo(x + 34 * scale, baseY - 15 * scale)
    context.lineTo(x + 12 * scale, baseY - height * 0.5)
    context.lineTo(x + 24 * scale, baseY - height * 0.5)
    context.closePath()
    context.fill()

    context.fillStyle = 'rgba(205, 224, 224, 0.12)'
    context.beginPath()
    context.moveTo(x - 24 * scale, baseY - height * 0.5)
    context.lineTo(x, baseY - height)
    context.lineTo(x + 2 * scale, baseY - height * 0.68)
    context.lineTo(x - 11 * scale, baseY - height * 0.5)
    context.closePath()
    context.fill()
  }

  function drawHouse(x, baseY, width, height, color) {
    context.fillStyle = color
    context.fillRect(x - width / 2, baseY - height, width, height)

    context.beginPath()
    context.moveTo(x - width * 0.62, baseY - height)
    context.lineTo(x - width * 0.36, baseY - height - height * 0.44)
    context.lineTo(x + width * 0.36, baseY - height - height * 0.44)
    context.lineTo(x + width * 0.62, baseY - height)
    context.closePath()
    context.fill()

    context.fillStyle = 'rgba(218, 230, 229, 0.24)'
    context.beginPath()
    context.moveTo(x - width * 0.62, baseY - height)
    context.lineTo(x - width * 0.36, baseY - height - height * 0.44)
    context.lineTo(x + width * 0.24, baseY - height - height * 0.44)
    context.lineTo(x - width * 0.08, baseY - height)
    context.closePath()
    context.fill()

    context.fillStyle = 'rgba(7, 18, 30, 0.58)'
    context.fillRect(x - width * 0.26, baseY - height * 0.5, width * 0.16, height * 0.5)

    const lightPulse = warmLightPulse
      + Math.sin(state.elapsed * 1.35 + x * 0.017) * 0.12
      + Math.sin(state.elapsed * 2.7 + x * 0.031) * 0.06

    for (const windowSide of [-1, 1]) {
      const windowX = x + windowSide * width * 0.29
      const windowY = baseY - height * 0.62
      const windowWidth = width * 0.18
      const windowHeight = height * 0.22

      context.save()
      context.globalCompositeOperation = 'screen'
      const glow = context.createRadialGradient(
        windowX,
        windowY,
        1,
        windowX,
        windowY,
        warmLightGlow,
      )
      glow.addColorStop(0, `${warmLightColor}${0.32 * lightPulse})`)
      glow.addColorStop(1, `${warmLightColor}0)`)
      context.fillStyle = glow
      context.fillRect(
        windowX - warmLightGlow,
        windowY - warmLightGlow,
        warmLightGlow * 2,
        warmLightGlow * 2,
      )
      context.restore()

      context.fillStyle = `rgba(255, 202, 126, ${lightPulse})`
      context.fillRect(
        windowX - windowWidth / 2,
        windowY - windowHeight / 2,
        windowWidth,
        windowHeight,
      )
      context.fillStyle = 'rgba(91, 70, 53, 0.7)'
      context.fillRect(
        windowX - 1,
        windowY - windowHeight / 2,
        2,
        windowHeight,
      )
      context.fillRect(
        windowX - windowWidth / 2,
        windowY - 1,
        windowWidth,
        2,
      )
    }
  }

  function drawVillageSilhouette() {
    const { width, height, camera } = state
    const horizon = height * 0.77
    const scrollOffset = modulo(
      -camera.x * villageScrollFactor - width * 0.5,
      villageSpacing,
    )
    const startX = scrollOffset - villageSpacing

    context.save()

    for (let x = startX; x < width + villageSpacing; x += villageSpacing) {
      const slot = Math.floor((x - startX) / villageSpacing)
      const houseOffset = (slot % 2 === 0 ? -58 : 68)
      const houseX = x + houseOffset
      const houseWidth = slot % 2 === 0 ? 112 : 94
      const houseHeight = slot % 2 === 0 ? 68 : 58

      drawPine(x - 148, horizon + 6, 0.72, '#101d2a')
      drawPine(x + 145, horizon + 8, 0.62, '#102131')
      drawHouse(houseX, horizon + 5, houseWidth, houseHeight, '#172638')

      if (slot % 3 === 1) {
        const lampX = x + 18
        const lampY = horizon - 35
        const lampPulse = warmLightPulse
          + Math.sin(state.elapsed * 1.1 + slot * 1.8) * 0.1

        context.save()
        context.globalCompositeOperation = 'screen'
        const lampGlow = context.createRadialGradient(
          lampX,
          lampY,
          2,
          lampX,
          lampY,
          34,
        )
        lampGlow.addColorStop(0, `rgba(255, 196, 117, ${0.34 * lampPulse})`)
        lampGlow.addColorStop(1, 'rgba(255, 196, 117, 0)')
        context.fillStyle = lampGlow
        context.fillRect(lampX - 34, lampY - 34, 68, 68)
        context.restore()

        context.strokeStyle = '#0b1825'
        context.lineWidth = 3
        context.beginPath()
        context.moveTo(lampX, horizon + 5)
        context.lineTo(lampX, lampY)
        context.stroke()
        context.fillStyle = `rgba(255, 205, 128, ${lampPulse})`
        context.beginPath()
        context.arc(lampX, lampY, 3.4, 0, Math.PI * 2)
        context.fill()
      }
    }

    context.fillStyle = '#132436'
    context.beginPath()
    context.moveTo(0, horizon + 11)
    for (let x = 0; x <= width + 80; x += 80) {
      const farX = x - modulo(camera.x * 0.12, 80)
      context.lineTo(farX, horizon - 10 - seededNoise(x, 419) * 18)
    }
    context.lineTo(width, horizon + 40)
    context.lineTo(0, horizon + 40)
    context.closePath()
    context.fill()

    context.restore()
  }

  function drawFarForest() {
    const { width, height, camera } = state
    const horizon = height * 0.77
    const spacing = 58
    const scrollOffset = modulo(
      -camera.x * farForestScrollFactor - spacing,
      spacing,
    )

    context.save()
    context.fillStyle = '#0d1b29'
    context.beginPath()
    context.moveTo(0, horizon + 18)

    for (let x = scrollOffset - spacing; x < width + spacing; x += spacing) {
      const index = Math.round((x - scrollOffset) / spacing)
      const peakHeight = 24 + seededNoise(index, 503) * 34
      const centerX = x + 29
      context.lineTo(x - 4, horizon - 2)
      context.lineTo(centerX - 20, horizon - peakHeight * 0.42)
      context.lineTo(centerX - 12, horizon - peakHeight * 0.58)
      context.lineTo(centerX, horizon - peakHeight)
      context.lineTo(centerX + 12, horizon - peakHeight * 0.58)
      context.lineTo(centerX + 20, horizon - peakHeight * 0.42)
      context.lineTo(x + spacing + 4, horizon - 2)
    }

    context.lineTo(width, horizon + 34)
    context.lineTo(0, horizon + 34)
    context.closePath()
    context.fill()
    context.restore()
  }

  function drawNearGroundTracks() {
    const { width, height, camera } = state
    const horizon = height * 0.77
    const spacing = 128
    const scrollOffset = modulo(camera.x * nearGroundScrollFactor, spacing)

    context.save()
    context.strokeStyle = 'rgba(213, 230, 231, 0.09)'
    context.lineWidth = 1
    context.beginPath()

    for (let x = scrollOffset - spacing; x < width + spacing; x += spacing) {
      context.moveTo(x, horizon + 14)
      context.quadraticCurveTo(
        x + spacing * 0.5,
        horizon + 38,
        x + spacing,
        horizon + 14,
      )
    }

    context.stroke()
    context.restore()
  }

  function drawBackground() {
    const { width, height, camera } = state
    const sky = context.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, '#091427')
    sky.addColorStop(0.42, '#122440')
    sky.addColorStop(0.78, '#1a354d')
    sky.addColorStop(1, '#1c3a4a')
    context.fillStyle = sky
    context.fillRect(0, 0, width, height)

    const glow = context.createRadialGradient(
      width * 0.68, height * 0.28, 0,
      width * 0.68, height * 0.28, Math.max(width, height) * 0.62,
    )
    glow.addColorStop(0, 'rgba(89, 135, 163, 0.16)')
    glow.addColorStop(0.44, 'rgba(55, 95, 123, 0.08)')
    glow.addColorStop(1, 'rgba(10, 20, 34, 0)')
    context.fillStyle = glow
    context.fillRect(0, 0, width, height)

    const moonX = width * 0.76 - camera.x * 0.018
    const moonY = height * 0.18 - camera.y * 0.012
    if (moonX > -80 && moonX < width + 80) {
      const moonGlow = context.createRadialGradient(moonX, moonY, 4, moonX, moonY, 58)
      moonGlow.addColorStop(0, 'rgba(245, 232, 193, 0.28)')
      moonGlow.addColorStop(0.36, 'rgba(222, 229, 213, 0.11)')
      moonGlow.addColorStop(1, 'rgba(220, 229, 218, 0)')
      context.fillStyle = moonGlow
      context.fillRect(moonX - 58, moonY - 58, 116, 116)

      context.fillStyle = '#efe9ce'
      context.beginPath()
      context.arc(moonX, moonY, 13, 0, Math.PI * 2)
      context.fill()
      context.fillStyle = 'rgba(178, 193, 190, 0.42)'
      context.beginPath()
      context.arc(moonX - 4, moonY - 3, 3.2, 0, Math.PI * 2)
      context.arc(moonX + 5, moonY + 4, 2.2, 0, Math.PI * 2)
      context.fill()
    }

    context.save()
    for (let index = 0; index < starCount; index += 1) {
      const baseX = seededNoise(index, 11) * (width + 160)
      const baseY = seededNoise(index, 29) * height * 0.7
      const parallaxX = modulo(baseX - camera.x * 0.025, width + 160) - 80
      const parallaxY = baseY - camera.y * 0.008
      if (parallaxY < -4 || parallaxY > height) continue

      const twinkle = 0.72 + Math.sin(state.elapsed * (0.7 + seededNoise(index, 7) * 0.9) + index) * 0.28
      const radius = 0.45 + seededNoise(index, 41) * 0.75
      context.globalAlpha = (0.28 + seededNoise(index, 53) * 0.62) * twinkle
      context.fillStyle = seededNoise(index, 67) > 0.86 ? '#eadcaa' : '#dceaf0'
      context.beginPath()
      context.arc(parallaxX, parallaxY, radius, 0, Math.PI * 2)
      context.fill()
    }
    context.restore()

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
    drawFarForest()
    drawVillageSilhouette()
    drawNearGroundTracks()
  }

  function drawAvatar() {
    const avatarOffsetX = state.avatar.x - state.camera.x
    const avatarOffsetY = state.avatar.y - state.camera.y
    const x = Math.max(
      32,
      Math.min(state.width - 32, state.width / 2 + avatarOffsetX),
    )
    const y = Math.max(
      42,
      Math.min(state.height - 42, state.height / 2 + avatarOffsetY),
    )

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

  function updateSnow(deltaSeconds) {
    for (const particle of snowParticles) {
      particle.y += particle.speed * deltaSeconds
      particle.x += (
        particle.drift
        + Math.sin(state.elapsed * 0.75 + particle.phase) * 7
      ) * deltaSeconds

      if (particle.y > state.height + particle.radius * 3) {
        particle.y = -particle.radius * 3
        particle.x = seededNoise(state.elapsed * 1000 + particle.phase, 301) * state.width
      }
      if (particle.x > state.width + 12) {
        particle.x = -12
      } else if (particle.x < -12) {
        particle.x = state.width + 12
      }
    }
  }

  function drawSnow() {
    context.save()
    for (const particle of snowParticles) {
      context.globalAlpha = particle.opacity
      context.fillStyle = '#eef7f8'
      context.beginPath()
      context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2)
      context.fill()
    }
    context.restore()
  }

  function render() {
    context.clearRect(0, 0, state.width, state.height)
    drawBackground()
    drawAvatar()
    drawSnow()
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
    state.camera.x = state.avatar.x * (1 - avatarCameraScale)
    state.camera.y = state.avatar.y * (1 - avatarCameraScale)
    state.elapsed += deltaSeconds
    updateSnow(deltaSeconds)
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
    for (let index = 0; index < snowParticles.length; index += 1) {
      snowParticles[index] = createSnowParticle(true)
    }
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
