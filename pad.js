// 两根手指分别持有摇杆、视角，滑出原区域仍由原手指控制。
(() => {
  const pad = document.querySelector('#pad')
  const stick = document.querySelector('#stick')
  const knob = document.querySelector('#knob')
  const hint = document.querySelector('#hint')
  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
  const axes = [Number(touch), 0, 0, 0, 0, 0]
  let left, right, x, y, lastX, lastY, radius
  if (touch) document.body.classList.add('touch')

  function clearMove() {
    left = undefined
    axes[1] = axes[2] = axes[5] = 0
    knob.style.transform = ''
    stick.removeAttribute('style')
    stick.classList.remove('running')
  }
  function reset() {
    clearMove()
    right = undefined
    axes[3] = axes[4] = 0
  }
  function release(e) {
    if (left === e.pointerId) clearMove()
    if (right === e.pointerId) right = undefined
  }
  function move(e) {
    if (e.pointerId === left) {
      const dx = e.clientX - x, dy = e.clientY - y
      const distance = Math.hypot(dx, dy)
      const ratio = Math.min(1, distance / radius)
      const speed = Math.min(1, Math.max(0, (ratio - .12) / .56))
      axes[1] = dx / (distance || 1) * speed
      axes[2] = -dy / (distance || 1) * speed
      axes[5] = Number(ratio >= (axes[5] ? .77 : .88))
      stick.classList.toggle('running', !!axes[5])
      const factor = radius / Math.max(distance, radius)
      knob.style.transform = 'translate(' + dx * factor + 'px,' + dy * factor + 'px)'
    } else if (e.pointerId === right) {
      const sensitivity = 1080 / innerHeight
      axes[3] += (e.clientX - lastX) * sensitivity
      axes[4] -= (e.clientY - lastY) * sensitivity
      lastX = e.clientX
      lastY = e.clientY
    }
  }
  pad.addEventListener('pointerdown', e => {
    if (!touch || document.hidden || innerHeight > innerWidth) return
    e.preventDefault()
    if (e.clientX < innerWidth * .5) {
      if (left !== undefined) return
      left = e.pointerId
      const rect = stick.getBoundingClientRect()
      x = rect.left + rect.width / 2
      y = rect.top + rect.height / 2
      radius = rect.width * .39
      if (Math.hypot(e.clientX - x, e.clientY - y) > rect.width / 2) {
        x = e.clientX
        y = e.clientY
        stick.style.left = (x - rect.width / 2) + 'px'
        stick.style.top = (y - rect.height / 2) + 'px'
        stick.style.bottom = 'auto'
      }
    } else {
      if (right !== undefined) return
      right = e.pointerId
      lastX = e.clientX
      lastY = e.clientY
    }
    pad.setPointerCapture(e.pointerId)
    hint.hidden = true
    move(e)
  })
  pad.addEventListener('pointermove', move)
  pad.addEventListener('pointerup', release)
  pad.addEventListener('lostpointercapture', release)
  pad.addEventListener('pointercancel', e => {
    if (right === e.pointerId) axes[3] = axes[4] = 0
    release(e)
  })
  for (const event of ['blur', 'resize', 'pagehide', 'orientationchange'])
    window.addEventListener(event, reset)
  document.addEventListener('visibilitychange', reset)
  window.valleyPad = {
    read(index) {
      const value = axes[index]
      if (index === 3 || index === 4) axes[index] = 0
      return value
    }
  }
})()
