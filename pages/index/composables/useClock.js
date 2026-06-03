import { ref, watch, nextTick } from 'vue'

export function useClock() {
  // 响应式状态
  const darkMode = ref(false)
  const isAnalog = ref(true)
  const currentTime = ref('')
  const currentDate = ref('')
  const cachedColors = ref(null)

  // 获取时钟配色方案
  function getClockColors() {
    return {
      bg: darkMode.value ? '#2A2A3E' : '#FFFFFF',
      stroke: darkMode.value ? '#3D3D5C' : '#E6E2EF',
      tick: darkMode.value ? '#5A5A7A' : '#C8C3D8',
      hour: darkMode.value ? '#E8D5A0' : '#3D3654',
      minute: darkMode.value ? '#A0C5B0' : '#6B5F8A',
      second: '#E8857A',
      center: darkMode.value ? '#E8D5A0' : '#3D3654'
    }
  }

  // 绘制模拟时钟Canvas
  function drawAnalogClock() {
    const ctx = uni.createCanvasContext('analogClock')
    const w = 240, h = 240, cx = w / 2, cy = h / 2, r = w / 2 - 8
    ctx.clearRect(0, 0, w, h)
    const c = cachedColors.value

    // 表盘背景
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, 2 * Math.PI)
    ctx.setFillStyle(c.bg)
    ctx.fill()
    ctx.setStrokeStyle(c.stroke)
    ctx.setLineWidth(4)
    ctx.stroke()

    // 刻度
    for (let i = 0; i < 60; i++) {
      const angle = ((i * 6 - 90) * Math.PI) / 180
      const isHour = i % 5 === 0
      ctx.beginPath()
      ctx.moveTo(
        cx + (isHour ? r * 0.76 : r * 0.83) * Math.cos(angle),
        cy + (isHour ? r * 0.76 : r * 0.83) * Math.sin(angle)
      )
      ctx.lineTo(cx + r * 0.92 * Math.cos(angle), cy + r * 0.92 * Math.sin(angle))
      ctx.setStrokeStyle(c.tick)
      ctx.setLineWidth(isHour ? 3 : 1)
      ctx.stroke()
    }

    // 时针
    const now = new Date()
    const hours = now.getHours() % 12, minutes = now.getMinutes(), seconds = now.getSeconds()
    const hAngle = (((hours + minutes / 60) * 30 - 90) * Math.PI) / 180
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + r * 0.45 * Math.cos(hAngle), cy + r * 0.45 * Math.sin(hAngle))
    ctx.setStrokeStyle(c.hour)
    ctx.setLineWidth(5)
    ctx.setLineCap('round')
    ctx.stroke()

    // 分针
    const mAngle = ((minutes * 6 - 90) * Math.PI) / 180
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + r * 0.62 * Math.cos(mAngle), cy + r * 0.62 * Math.sin(mAngle))
    ctx.setStrokeStyle(c.minute)
    ctx.setLineWidth(3.5)
    ctx.stroke()

    // 秒针
    const sAngle = ((seconds * 6 - 90) * Math.PI) / 180
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + r * 0.75 * Math.cos(sAngle), cy + r * 0.75 * Math.sin(sAngle))
    ctx.setStrokeStyle(c.second)
    ctx.setLineWidth(1.5)
    ctx.stroke()

    // 中心圆点
    ctx.beginPath()
    ctx.arc(cx, cy, 5, 0, 2 * Math.PI)
    ctx.setFillStyle(c.center)
    ctx.fill()
    ctx.draw()
  }

  // 更新时间显示
  function updateClock() {
    const now = new Date()
    currentTime.value = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`
    currentDate.value = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`
    if (isAnalog.value) drawAnalogClock()
  }

  // 切换时钟显示模式（模拟/数字）
  function toggleClock() {
    isAnalog.value = !isAnalog.value
    if (isAnalog.value) nextTick(() => drawAnalogClock())
  }

  // 切换明暗模式
  function toggleDarkMode() {
    darkMode.value = !darkMode.value
    cachedColors.value = getClockColors()
    if (isAnalog.value) nextTick(() => drawAnalogClock())
  }

  // 初始化
  cachedColors.value = getClockColors()
  watch(darkMode, () => cachedColors.value = getClockColors())

  return {
    darkMode,
    isAnalog,
    currentTime,
    currentDate,
    updateClock,
    toggleClock,
    toggleDarkMode
  }
}