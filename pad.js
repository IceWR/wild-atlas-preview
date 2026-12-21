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
  const scope = document.querySelector('#scope')
  let tap
  function setScope(active) {
    clearMove()
    right = tap = undefined
    axes[3] = axes[4] = 0
    axes[7] = Number(active)
    scope.setAttribute('aria-pressed', String(active))
    scope.setAttribute('aria-label', active ? '放下望远镜' : '举起望远镜')
    stick.hidden = active
  }
  function toggle() {
    if (!touch || document.hidden || innerHeight > innerWidth || !document.body.classList.contains('ready')) return
    hint.hidden = true
    setScope(!axes[7])
  }
  // 用独立指针处理按钮，另一根手指仍压着摇杆时也能停下。拖离或系统取消不切换。
  scope.addEventListener('pointerdown', e => {
    if (tap || e.button !== 0) return
    e.preventDefault()
    scope.setPointerCapture(e.pointerId)
    tap = {id: e.pointerId, x: e.clientX, y: e.clientY}
  })
  scope.addEventListener('pointermove', e => {
    if (tap?.id === e.pointerId && Math.hypot(tap.x-e.clientX,tap.y-e.clientY) > 12) tap = undefined
  })
  scope.addEventListener('pointerup', e => {
    if (tap?.id !== e.pointerId) return
    if (document.elementFromPoint(e.clientX,e.clientY)?.closest('#scope')) toggle()
    tap = undefined
  })
  for (const event of ['pointercancel','lostpointercapture'])
    scope.addEventListener(event, e => { if (tap?.id === e.pointerId) tap = undefined })
  scope.addEventListener('click', e => { if (e.detail === 0 && !e.pointerType) toggle() })
  document.addEventListener('keydown', e => { if (e.key === 'Escape') reset() })
  document.querySelector('#valley').addEventListener('contextmenu', e => e.preventDefault())
  function reset() {
    setScope(false)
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
      if (axes[7] || left !== undefined) return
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
  // 仅验收链接在首个移动动作后统计 30 秒，切后台作废。结果只留本页。
  const mode = new URLSearchParams(location.search).get('bench')
  let sample
  if (mode === 'on' || mode === 'off') {
    axes[6] = Number(mode === 'off')
    const label = document.createElement('output')
    label.id = 'bench'
    document.body.appendChild(label)
    const title = mode === 'off' ? '拨草关' : '拨草开'
    const times = []
    let draws = 0, total = 0, start, previous, gl
    const original = {}
    function resetSample() {
      times.length = 0
      total = draws = 0
      start = undefined
      label.textContent = title + ' · 移动后测 30 秒'
    }
    resetSample()
    const cancel = () => { if (sample) resetSample() }
    for (const event of ['blur', 'pagehide', 'orientationchange'])
      window.addEventListener(event, cancel)
    document.addEventListener('visibilitychange', cancel)
    sample = () => {
      if (document.hidden || innerHeight > innerWidth) {
        if (start !== undefined) resetSample()
        return
      }
      const now = performance.now()
      if (start === undefined) {
        if (!axes[1] && !axes[2]) return
        // Unity 已创建上下文后才读取，在计数结束时恢复原方法。
        if (!gl) {
          gl = document.querySelector('#valley').getContext('webgl2')
          if (gl) for (const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','drawRangeElements']) {
            original[key] = gl[key]
            gl[key] = function (...args) {
              draws++
              return original[key].apply(this, args)
            }
          }
        }
        draws = 0
        start = previous = now
      } else {
        times.push(now - previous)
        total += draws
        previous = now
        draws = 0
      }
      const elapsed = now - start
      if (elapsed < 30000) {
        const countdown = title + ' · ' + Math.ceil(30 - elapsed / 1000) + ' 秒'
        if (label.textContent !== countdown) label.textContent = countdown
        return
      }
      if (gl) Object.assign(gl, original)
      sample = undefined
      times.sort((a,b) => b - a)
      const worst = times.slice(0, Math.ceil(times.length / 100))
      const low = 1000 * worst.length / worst.reduce((a,b) => a+b, 0)
      label.textContent = title + ' · ' + (1000 * times.length / elapsed).toFixed(1) +
        ' FPS · 1% Low ' + low.toFixed(1) + ' · 绘制/帧 ' + (total ? Math.round(total / times.length) : '未测')
    }
  }

  window.valleyPad = {
    read(index) {
      if (index === 8) return Number(document.pointerLockElement?.id === 'valley')
      if (index === 0 && sample) sample()
      const value = axes[index] || 0
      if (index === 3 || index === 4) axes[index] = 0
      return value
    }
  }
})()
