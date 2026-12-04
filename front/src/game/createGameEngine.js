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
const starCount = 140
const snowTargetDensity = 0.00018
const snowMinCount = 55
const snowMaxCount = 180
const avatarCameraScale = 0.35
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
  const villageBuildings = []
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

  function syncVillageLayout() {
    const { width, height } = state

    villageBuildings.splice(
      0,
      villageBuildings.length,
      { x: -width * 0.29, y: -height * 0.17, width: width * 0.2, height: height * 0.24, wall: '#96717b', roof: '#913f55', accent: '#e9b975', roofRise: 0.44, shop: true },
      { x: width * 0.11, y: -height * 0.29, width: width * 0.17, height: height * 0.19, wall: '#728999', roof: '#527083', accent: '#edc785', roofRise: 0.36 },
      { x: width * 0.32, y: -height * 0.11, width: width * 0.22, height: height * 0.29, wall: '#92788d', roof: '#73516f', accent: '#f0bd7d', roofRise: 0.48, shop: true },
      { x: width * 0.37, y: height * 0.17, width: width * 0.19, height: height * 0.23, wall: '#6f8790', roof: '#426c70', accent: '#e8b975', roofRise: 0.34 },
      { x: width * 0.16, y: height * 0.36, width: width * 0.18, height: height * 0.2, wall: '#a27a72', roof: '#a75d55', accent: '#f0c682', roofRise: 0.4, shop: true },
      { x: -width * 0.13, y: height * 0.38, width: width * 0.2, height: height * 0.22, wall: '#748795', roof: '#59617d', accent: '#e9ba7b', roofRise: 0.46 },
      { x: -width * 0.35, y: height * 0.18, width: width * 0.22, height: height * 0.27, wall: '#9b7c7d', roof: '#85556a', accent: '#edc27f', roofRise: 0.38, shop: true },
      { x: -width * 0.38, y: -height * 0.08, width: width * 0.18, height: height * 0.21, wall: '#6f8799', roof: '#465e78', accent: '#edbd77', roofRise: 0.43 },
    )
  }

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
    syncVillageLayout()
    render()
  }

  function drawWindow(x, y, width, height, accent) {
    const lightPulse = warmLightPulse
      + Math.sin(state.elapsed * 1.35 + x * 0.017) * 0.12
      + Math.sin(state.elapsed * 2.7 + x * 0.031) * 0.06

    context.save()
    context.globalCompositeOperation = 'screen'
    const glow = context.createRadialGradient(x, y, 1, x, y, warmLightGlow * 1.7)
    glow.addColorStop(0, `${warmLightColor}${0.3 * lightPulse})`)
    glow.addColorStop(1, `${warmLightColor}0)`)
    context.fillStyle = glow
    context.fillRect(x - warmLightGlow * 1.7, y - warmLightGlow * 1.7, warmLightGlow * 3.4, warmLightGlow * 3.4)
    context.restore()

    context.fillStyle = accent
    context.fillRect(x - width / 2 - 2, y - height / 2 - 2, width + 4, height + 4)
    context.fillStyle = `rgba(255, 199, 123, ${lightPulse})`
    context.fillRect(x - width / 2, y - height / 2, width, height)
    context.fillStyle = 'rgba(105, 75, 58, 0.75)'
    context.fillRect(x - 1, y - height / 2, 2, height)
    context.fillRect(x - width / 2, y - 1, width, 2)
  }

  function drawVillageBuilding(building) {
    const { x, y, width, height, wall, roof, accent, shop, roofRise = 0.4 } = building
    const depth = width * 0.12
    const top = y - height

    context.fillStyle = 'rgba(20, 38, 57, 0.22)'
    context.beginPath()
    context.ellipse(x + depth * 0.2, y + 8, width * 0.62, 18, 0, 0, Math.PI * 2)
    context.fill()

    context.fillStyle = '#344b62'
    context.beginPath()
    context.moveTo(x + width / 2, top)
    context.lineTo(x + width / 2 + depth, top - height * 0.27)
    context.lineTo(x + width / 2 + depth, y)
    context.lineTo(x + width / 2, y)
    context.closePath()
    context.fill()

    context.fillStyle = wall
    context.fillRect(x - width / 2, top, width, height)

    context.fillStyle = roof
    context.beginPath()
    context.moveTo(x - width * 0.61, top + 4)
    context.lineTo(x, top - height * roofRise)
    context.lineTo(x + width * 0.61, top + 4)
    context.lineTo(x + width * 0.43, top + height * 0.08)
    context.lineTo(x, top - height * 0.2)
    context.lineTo(x - width * 0.43, top + height * 0.08)
    context.closePath()
    context.fill()

    context.strokeStyle = '#e5eff0'
    context.lineWidth = Math.max(3, width * 0.018)
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(x - width * 0.62, top + 2)
    context.lineTo(x - width * 0.39, top - height * roofRise * 0.7)
    context.quadraticCurveTo(x, top - height * roofRise * 1.18, x + width * 0.39, top - height * roofRise * 0.7)
    context.lineTo(x + width * 0.62, top + 2)
    context.stroke()

    context.fillStyle = 'rgba(255, 255, 246, 0.28)'
    context.fillRect(x - width / 2, y - 10, width, 10)
    context.fillStyle = '#354a60'
    context.fillRect(x - width * 0.1, y - height * 0.36, width * 0.2, height * 0.36)
    context.fillStyle = '#d7bd91'
    context.beginPath()
    context.arc(x + width * 0.055, y - height * 0.18, 2, 0, Math.PI * 2)
    context.fill()

    const windowY = y - height * 0.57
    const windowWidth = width * 0.15
    const windowHeight = height * 0.19
    for (const side of [-1, 1]) {
      const windowX = x + side * width * 0.29
      drawWindow(windowX, windowY, windowWidth, windowHeight, accent)
      context.fillStyle = '#f2e7d2'
      context.fillRect(windowX - windowWidth * 0.58, windowY + windowHeight * 0.7, windowWidth * 1.16, 3)
    }

    if (shop) {
      const awningY = y - height * 0.37
      const awningWidth = width * 0.77
      const stripeWidth = awningWidth / 8
      context.fillStyle = '#eee5d2'
      context.fillRect(x - awningWidth / 2, awningY, awningWidth, 19)
      for (let stripe = 0; stripe < 8; stripe += 1) {
        if (stripe % 2 === 0) {
          context.fillStyle = accent
          context.fillRect(x - awningWidth / 2 + stripe * stripeWidth, awningY, stripeWidth, 19)
        }
      }
      context.fillStyle = 'rgba(255, 244, 211, 0.85)'
      context.fillRect(x - awningWidth / 2, awningY + 18, awningWidth, 3)
    }

    context.strokeStyle = 'rgba(255, 218, 150, 0.9)'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(x - width * 0.37, top + height * 0.12)
    context.quadraticCurveTo(x, top + height * 0.24, x + width * 0.37, top + height * 0.12)
    context.stroke()
    for (let bulb = 0; bulb < 7; bulb += 1) {
      const bulbX = x - width * 0.34 + bulb * width * 0.113
      const bulbY = top + height * 0.16 + Math.sin((bulb / 6) * Math.PI) * height * 0.055
      context.fillStyle = bulb % 2 ? '#f5cb79' : '#f3a981'
      context.beginPath()
      context.arc(bulbX, bulbY, 3, 0, Math.PI * 2)
      context.fill()
    }

    context.fillStyle = 'rgba(250, 252, 243, 0.85)'
    context.fillRect(x - width * 0.54, top + height * 0.06, width * 0.11, 5)
    context.fillRect(x + width * 0.39, top + height * 0.06, width * 0.11, 5)
  }

  function drawChristmasTree(x, baseY, scale = 1) {
    const height = 250 * scale
    const width = 145 * scale

    context.save()
    context.globalCompositeOperation = 'screen'
    const halo = context.createRadialGradient(x, baseY - height * 0.55, 2, x, baseY - height * 0.55, height * 0.8)
    halo.addColorStop(0, 'rgba(255, 192, 111, 0.2)')
    halo.addColorStop(1, 'rgba(255, 192, 111, 0)')
    context.fillStyle = halo
    context.fillRect(x - height, baseY - height * 1.5, height * 2, height * 1.6)
    context.restore()

    context.fillStyle = '#694b3b'
    context.fillRect(x - 9 * scale, baseY - 32 * scale, 18 * scale, 36 * scale)
    const layers = [
      { top: 0.02, bottom: 0.44, halfWidth: 0.31 },
      { top: 0.2, bottom: 0.66, halfWidth: 0.41 },
      { top: 0.4, bottom: 0.88, halfWidth: 0.49 },
      { top: 0.62, bottom: 1, halfWidth: 0.56 },
    ]

    for (const [index, layer] of layers.entries()) {
      context.fillStyle = ['#17604d', '#155746', '#124d40', '#104438'][index]
      context.beginPath()
      context.moveTo(x, baseY - height * layer.bottom)
      context.lineTo(x - width * layer.halfWidth, baseY - height * layer.top)
      context.lineTo(x + width * layer.halfWidth, baseY - height * layer.top)
      context.closePath()
      context.fill()
      context.strokeStyle = 'rgba(229, 241, 231, 0.88)'
      context.lineWidth = 5 * scale
      context.lineCap = 'round'
      context.beginPath()
      context.moveTo(x - width * layer.halfWidth, baseY - height * layer.top)
      context.quadraticCurveTo(x, baseY - height * (layer.top + 0.09), x + width * layer.halfWidth, baseY - height * layer.top)
      context.stroke()
    }

    context.strokeStyle = '#f2c878'
    context.lineWidth = 2.5 * scale
    context.beginPath()
    context.moveTo(x - width * 0.24, baseY - height * 0.22)
    context.bezierCurveTo(x + width * 0.35, baseY - height * 0.33, x - width * 0.42, baseY - height * 0.51, x + width * 0.3, baseY - height * 0.63)
    context.bezierCurveTo(x - width * 0.26, baseY - height * 0.77, x + width * 0.25, baseY - height * 0.9, x, baseY - height * 0.96)
    context.stroke()

    const lightColors = ['#ffe28a', '#f69c83', '#8dd8d0', '#f3c1dc']
    context.strokeStyle = 'rgba(255, 215, 143, 0.76)'
    context.lineWidth = 1.2 * scale
    context.beginPath()
    for (let point = 0; point <= 40; point += 1) {
      const progress = point / 40
      const ornamentY = 0.18 + progress * 0.72
      const branchWidth = width * (0.54 - ornamentY * 0.43)
      const ornamentX = x + Math.sin(progress * Math.PI * 5) * branchWidth
      const pointY = baseY - ornamentY * height
      if (point === 0) context.moveTo(ornamentX, pointY)
      else context.lineTo(ornamentX, pointY)
    }
    context.stroke()

    for (let bulb = 0; bulb < 25; bulb += 1) {
      const progress = (bulb + 0.5) / 25
      const ornamentY = 0.18 + progress * 0.72
      const branchWidth = width * (0.54 - ornamentY * 0.43)
      const bulbX = x + Math.sin(progress * Math.PI * 5) * branchWidth
      const bulbY = baseY - ornamentY * height
      const pulse = 0.72 + Math.sin(state.elapsed * 3.2 + bulb * 1.7) * 0.28

      context.globalAlpha = pulse
      context.fillStyle = lightColors[bulb % lightColors.length]
      context.beginPath()
      context.arc(bulbX, bulbY, (bulb % 4 === 0 ? 3.1 : 2.2) * scale, 0, Math.PI * 2)
      context.fill()
      context.globalAlpha = 1
    }

    const ornaments = [
      [-0.21, 0.3, '#e78b72', 5], [0.17, 0.35, '#f3cf78', 6], [-0.34, 0.48, '#f2c875', 5],
      [0.31, 0.53, '#de7d70', 6], [-0.12, 0.58, '#e9a1a0', 5], [0.06, 0.69, '#f1c978', 6],
      [-0.4, 0.75, '#de8172', 5], [0.39, 0.79, '#e9c977', 6], [-0.22, 0.86, '#ef9d88', 5],
      [0.19, 0.91, '#dc8272', 5], [-0.02, 0.44, '#e7c977', 6], [0.12, 0.49, '#e88f77', 5],
      [-0.18, 0.73, '#e7c977', 6], [0.02, 0.83, '#e88f77', 5], [0.27, 0.28, '#e9a1a0', 4],
      [-0.28, 0.37, '#8dd8d0', 5], [0.02, 0.23, '#f2c875', 4], [-0.02, 0.64, '#e78b72', 5],
      [-0.31, 0.63, '#e9c977', 4], [0.34, 0.67, '#e9a1a0', 5], [0.27, 0.88, '#8dd8d0', 4],
      [-0.08, 0.96, '#f3cf78', 4],
    ]
    for (const [ornamentX, ornamentY, color, radius] of ornaments) {
      context.fillStyle = color
      context.beginPath()
      context.arc(x + ornamentX * width, baseY - ornamentY * height, radius * scale, 0, Math.PI * 2)
      context.fill()
      context.fillStyle = 'rgba(255, 255, 241, 0.72)'
      context.beginPath()
      context.arc(x + ornamentX * width - radius * 0.3 * scale, baseY - ornamentY * height - radius * 0.34 * scale, 1.3 * scale, 0, Math.PI * 2)
      context.fill()
    }

    const gifts = [
      { offset: -0.58, y: 8, width: 25, height: 19, color: '#b95e61', ribbon: '#f4d18c' },
      { offset: -0.29, y: 1, width: 20, height: 16, color: '#d8a84f', ribbon: '#f5e4bd' },
      { offset: 0.28, y: 4, width: 24, height: 18, color: '#507e86', ribbon: '#f5d894' },
      { offset: 0.58, y: 10, width: 27, height: 20, color: '#c76e68', ribbon: '#f4e3c2' },
    ]
    for (const gift of gifts) {
      const giftX = x + gift.offset * width
      const giftY = baseY + gift.y * scale
      const giftWidth = gift.width * scale
      const giftHeight = gift.height * scale
      context.fillStyle = 'rgba(27, 43, 51, 0.22)'
      context.beginPath()
      context.ellipse(giftX, giftY + giftHeight * 0.62, giftWidth * 0.72, 4 * scale, 0, 0, Math.PI * 2)
      context.fill()
      context.fillStyle = gift.color
      context.fillRect(giftX - giftWidth / 2, giftY - giftHeight, giftWidth, giftHeight)
      context.fillStyle = gift.ribbon
      context.fillRect(giftX - 2 * scale, giftY - giftHeight, 4 * scale, giftHeight)
      context.fillRect(giftX - giftWidth / 2, giftY - giftHeight * 0.62, giftWidth, 3 * scale)
      context.strokeStyle = gift.ribbon
      context.lineWidth = 1.5 * scale
      context.beginPath()
      context.ellipse(giftX - 3 * scale, giftY - giftHeight - 2 * scale, 4 * scale, 2.5 * scale, -0.5, 0, Math.PI * 2)
      context.ellipse(giftX + 3 * scale, giftY - giftHeight - 2 * scale, 4 * scale, 2.5 * scale, 0.5, 0, Math.PI * 2)
      context.stroke()
    }

    const starY = baseY - height - 8 * scale
    const starPulse = 0.82 + Math.sin(state.elapsed * 2.4) * 0.12
    context.save()
    context.globalCompositeOperation = 'screen'
    const starGlow = context.createRadialGradient(x, starY, 1, x, starY, 42 * scale)
    starGlow.addColorStop(0, `rgba(255, 220, 135, ${starPulse})`)
    starGlow.addColorStop(1, 'rgba(255, 196, 105, 0)')
    context.fillStyle = starGlow
    context.fillRect(x - 42 * scale, starY - 42 * scale, 84 * scale, 84 * scale)
    context.restore()
    context.fillStyle = '#ffe3a2'
    context.beginPath()
    for (let point = 0; point < 10; point += 1) {
      const angle = -Math.PI / 2 + point * Math.PI / 5
      const radius = (point % 2 ? 5 : 11) * scale
      const starX = x + Math.cos(angle) * radius
      const pointY = starY + Math.sin(angle) * radius
      if (point === 0) context.moveTo(starX, pointY)
      else context.lineTo(starX, pointY)
    }
    context.closePath()
    context.fill()
    context.restore()
  }

  function drawVillageSquare() {
    const { width, height, camera } = state
    context.save()
    context.translate(width / 2 - camera.x, height / 2 - camera.y)

    const radiusX = width * 0.47
    const radiusY = height * 0.46
    context.fillStyle = 'rgba(53, 78, 99, 0.18)'
    context.beginPath()
    context.ellipse(0, 7, radiusX + 8, radiusY + 8, 0, 0, Math.PI * 2)
    context.fill()

    const villageSnow = context.createRadialGradient(0, -radiusY * 0.34, 12, 0, 0, radiusX)
    villageSnow.addColorStop(0, '#e1e9e9')
    villageSnow.addColorStop(0.72, '#cddbe0')
    villageSnow.addColorStop(1, '#aebfca')
    context.fillStyle = villageSnow
    context.beginPath()
    context.ellipse(0, 0, radiusX, radiusY, 0, 0, Math.PI * 2)
    context.fill()
    context.strokeStyle = 'rgba(245, 249, 246, 0.72)'
    context.lineWidth = 5
    context.stroke()
    context.strokeStyle = 'rgba(117, 142, 156, 0.24)'
    context.lineWidth = 2
    context.beginPath()
    context.ellipse(0, 0, radiusX * 0.97, radiusY * 0.96, 0, 0, Math.PI * 2)
    context.stroke()

    const roadSections = [
      [-radiusX * 0.08, -radiusY * 1.04, -radiusX * 0.52, -radiusY * 0.78, radiusX * 0.51, -radiusY * 0.59, radiusX * 0.24, -radiusY * 0.2],
      [radiusX * 0.24, -radiusY * 0.2, radiusX * 0.04, radiusY * 0.16, -radiusX * 0.49, radiusY * 0.04, -radiusX * 0.27, radiusY * 0.4],
      [-radiusX * 0.27, radiusY * 0.4, -radiusX * 0.1, radiusY * 0.75, radiusX * 0.29, radiusY * 0.61, radiusX * 0.1, radiusY * 1.04],
    ]
    function traceRoad() {
      context.beginPath()
      context.moveTo(roadSections[0][0], roadSections[0][1])
      for (const section of roadSections) {
        context.bezierCurveTo(...section.slice(2))
      }
    }

    const roadWidth = Math.min(108, Math.max(50, Math.min(width, height) * 0.2))
    context.lineCap = 'round'
    context.lineJoin = 'round'
    traceRoad()
    context.strokeStyle = 'rgba(99, 120, 132, 0.45)'
    context.lineWidth = roadWidth + 12
    context.stroke()
    traceRoad()
    context.strokeStyle = '#a8bbc4'
    context.lineWidth = roadWidth
    context.stroke()
    traceRoad()
    context.strokeStyle = '#c2cfd2'
    context.lineWidth = roadWidth - 14
    context.stroke()

    function roadPoint(progress) {
      const scaledProgress = Math.min(progress, 0.999999) * roadSections.length
      const sectionIndex = Math.floor(scaledProgress)
      const sectionProgress = scaledProgress - sectionIndex
      const section = roadSections[sectionIndex]
      const inverse = 1 - sectionProgress
      const [x0, y0, x1, y1, x2, y2, x3, y3] = section
      return {
        x: inverse ** 3 * x0 + 3 * inverse ** 2 * sectionProgress * x1 + 3 * inverse * sectionProgress ** 2 * x2 + sectionProgress ** 3 * x3,
        y: inverse ** 3 * y0 + 3 * inverse ** 2 * sectionProgress * y1 + 3 * inverse * sectionProgress ** 2 * y2 + sectionProgress ** 3 * y3,
      }
    }

    const cobbleColors = ['#d3dcdb', '#b5c5ca', '#c4d0d1', '#a8bbc3']
    for (let row = 0; row < 38; row += 1) {
      const progress = (row + 0.5) / 38
      const point = roadPoint(progress)
      const before = roadPoint(Math.max(0, progress - 0.003))
      const after = roadPoint(Math.min(1, progress + 0.003))
      const tangentX = after.x - before.x
      const tangentY = after.y - before.y
      const tangentLength = Math.hypot(tangentX, tangentY) || 1
      const normalX = -tangentY / tangentLength
      const normalY = tangentX / tangentLength

      for (let stone = -3; stone <= 3; stone += 1) {
        const index = row * 7 + stone + 3
        const offset = stone * roadWidth * 0.11 + (seededNoise(index, 2101) - 0.5) * roadWidth * 0.08
        const stoneX = point.x + normalX * offset + (seededNoise(index, 2111) - 0.5) * 5
        const stoneY = point.y + normalY * offset + (seededNoise(index, 2121) - 0.5) * 4
        const stoneWidth = 4 + seededNoise(index, 2131) * 4
        const stoneHeight = 2.4 + seededNoise(index, 2141) * 2
        context.fillStyle = cobbleColors[Math.floor(seededNoise(index, 2151) * cobbleColors.length)]
        context.beginPath()
        context.ellipse(stoneX, stoneY, stoneWidth, stoneHeight, Math.atan2(tangentY, tangentX), 0, Math.PI * 2)
        context.fill()
      }
    }

    context.fillStyle = 'rgba(232, 239, 237, 0.5)'
    context.beginPath()
    context.ellipse(0, 0, width * 0.105, height * 0.16, 0, 0, Math.PI * 2)
    context.fill()
    context.strokeStyle = 'rgba(119, 147, 164, 0.32)'
    context.lineWidth = 2
    context.beginPath()
    context.ellipse(0, 0, width * 0.095, height * 0.145, 0, 0, Math.PI * 2)
    context.stroke()

    for (const building of villageBuildings) {
      drawVillageBuilding(building)
    }

    drawChristmasTree(0, height * 0.08, 0.7)

    context.fillStyle = 'rgba(255, 248, 228, 0.55)'
    for (let track = 0; track < 22; track += 1) {
      const x = (seededNoise(track, 881) - 0.5) * width * 0.62
      const y = height * 0.55 + seededNoise(track, 887) * 820
      context.beginPath()
      context.ellipse(x, y, 2.5 + seededNoise(track, 893) * 2, 5, 0, 0, Math.PI * 2)
      context.fill()
    }

    const edgeFade = context.createRadialGradient(0, 0, Math.min(width, height) * 0.25, 0, 0, Math.max(width, height) * 0.82)
    edgeFade.addColorStop(0, 'rgba(17, 36, 55, 0)')
    edgeFade.addColorStop(1, 'rgba(17, 36, 55, 0.16)')
    context.fillStyle = edgeFade
    context.fillRect(-width / 2 + camera.x, -height / 2 + camera.y, width, height)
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

    drawVillageSquare()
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
