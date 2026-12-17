(() => {
  const byId = id => document.getElementById(id)
  const menu = byId('menu2')
  for (const link of menu.querySelectorAll('.tb')) {
    const label = document.createElement('span')
    label.className = 'out'
    label.textContent = link.textContent
    const hoverLabel = label.cloneNode(true)
    hoverLabel.className = 'over'
    hoverLabel.setAttribute('aria-hidden', 'true')
    link.replaceChildren(label, hoverLabel)
  }
  const more = menu.querySelector('.more')
  const input = byId('inpt_search')
  const panel = byId('search_result')
  let index, searchId = 0
  function toggle(open) {
    menu.classList.toggle('open', open)
    more.setAttribute('aria-expanded', open)
  }
  more.onclick = () => toggle(!menu.classList.contains('open'))
  more.onkeydown = event => {
    if (event.key === 'Enter' || event.key === ' ') more.click()
  }
  const hideNav = byId('hideNav')
  const root = document.documentElement
  const NAV_HIDDEN_KEY = 'blog-nav-hidden'
  let navHidden = false
  try { navHidden = localStorage.getItem(NAV_HIDDEN_KEY) === '1' } catch {}
  // 顶部导航与底部信息栏共用一个隐藏态：与 cdn.malu.me/cpu 的 bm-nav-hidden 一致
  function setNavHidden(hidden) {
    navHidden = hidden
    root.classList.toggle('bm-nav-hidden', hidden)
    hideNav.setAttribute('aria-expanded', String(!hidden))
    hideNav.setAttribute('aria-label', hidden ? '显示导航' : '隐藏导航')
    try { localStorage.setItem(NAV_HIDDEN_KEY, hidden ? '1' : '0') } catch {}
  }
  setNavHidden(navHidden)
  hideNav.onclick = () => {
    close()
    toggle(false)
    setNavHidden(!navHidden)
  }

  // 上下滚动自动隐藏：向下超过 200px 收起导航和底栏，回到顶部或向上滚一段后恢复
  // 规则与 cdn.malu.me/cpu 的 closemalu.js 保持一致
  let upTicks = 0
  window.addEventListener('wheel', event => {
    const delta = typeof event.deltaY === 'number' && event.deltaY !== 0
      ? -event.deltaY
      : event.wheelDelta || (event.detail ? (event.detail < 0 ? 1 : -1) : 0)
    const top = window.scrollY || root.scrollTop || document.body.scrollTop || 0
    if (delta < 0) {
      if (!navHidden && top > 200) setNavHidden(true)
      upTicks = 0
    } else if (delta > 0) {
      upTicks++
      if (navHidden && (upTicks > 40 || top <= 0)) setNavHidden(false)
    }
  }, { passive: true })
  const scrollbar = byId('scrollbar')
  let hoverTimer, animation
  function stopScroll() {
    clearInterval(hoverTimer)
    cancelAnimationFrame(animation)
  }
  document.addEventListener('mousemove', event => {
    scrollbar.classList.toggle('near', event.clientX > scrollbar.getBoundingClientRect().left - 100)
  })
  window.addEventListener('blur', stopScroll)
  window.addEventListener('wheel', stopScroll, { passive: true })
  for (const [button, direction] of [[byId('up'), -1], [byId('down'), 1]]) {
    button.onpointerenter = event => {
      if (event.pointerType !== 'mouse') return
      stopScroll()
      hoverTimer = setInterval(() => scrollBy(0, direction), 10)
    }
    button.onpointerleave = () => clearInterval(hoverTimer)
    button.onclick = () => {
      stopScroll()
      const start = performance.now()
      const from = scrollY
      const end = direction < 0 ? 0 : document.documentElement.scrollHeight - innerHeight
      function step(now) {
        const t = Math.min(1, Math.max(0, now - start) / 400)
        scrollTo(0, from + (end - from) * (1 - Math.cos(Math.PI * t)) / 2)
        if (t < 1) animation = requestAnimationFrame(step)
      }
      animation = requestAnimationFrame(step)
    }
  }

  const label = byId('m_search')
  const list = byId('search_nei')
  const status = byId('search_status')
  const queryKey = 'blog-search-query'
  const positionKey = 'blog-search-position'
  let position, drag, moved
  try {
    input.value = localStorage.getItem(queryKey) || ''
    const saved = JSON.parse(localStorage.getItem(positionKey))
    if (Number.isFinite(saved?.left) && Number.isFinite(saved?.top)) position = saved
  } catch {}
  label.classList.toggle('active', !!input.value)
  function placePanel() {
    if (!position || panel.hidden) return
    const root = document.documentElement
    const left = Math.max(0, Math.min(position.left, root.clientWidth - panel.offsetWidth))
    const top = Math.max(0, Math.min(position.top, root.clientHeight - panel.offsetHeight))
    Object.assign(panel.style, { left: left + 'px', top: top + 'px', right: 'auto' })
  }
  window.addEventListener('resize', placePanel)
  panel.onpointerdown = event => {
    moved = false
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return
    if (list.contains(event.target) && (event.pointerType !== 'mouse' ||
        event.clientX >= list.getBoundingClientRect().left + list.clientWidth)) return
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY,
      left: panel.offsetLeft, top: panel.offsetTop }
    event.target.setPointerCapture(event.pointerId)
  }
  panel.ondragstart = event => event.preventDefault()
  panel.onpointermove = event => {
    if (event.pointerId !== drag?.id) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!moved && Math.max(Math.abs(dx), Math.abs(dy)) < 4) return
    moved = true
    position = { left: drag.left + dx, top: drag.top + dy }
    placePanel()
  }
  panel.onlostpointercapture = event => {
    if (event.pointerId !== drag?.id) return
    drag = null
    if (moved) {
      position = { left: panel.offsetLeft, top: panel.offsetTop }
      try { localStorage.setItem(positionKey, JSON.stringify(position)) } catch {}
    }
  }
  panel.addEventListener('click', event => {
    if (moved && event.detail) event.preventDefault()
  }, true)

  function close(clear = false) {
    searchId++
    if (clear) {
      input.value = ''
      try { localStorage.removeItem(queryKey) } catch {}
    }
    input.blur()
    panel.hidden = true
    list.replaceChildren()
    label.classList.toggle('active', !!input.value)
  }
  byId('clear_search').onclick = () => close(true)
  document.addEventListener('pointerdown', event => {
    if (!byId('search_body').contains(event.target)) close()
    if (!menu.contains(event.target)) toggle(false)
  })
  const clearButton = byId('clear_search')
  // 搜索结果按 DOM 顺序排在关闭按钮之后，这里用键盘导航把 Tab 顺序改为：
  // 输入框 → 第一条结果 → … → 最后一条结果 → 关闭按钮 → 输入框
  function panelTabOrder() {
    return [input, ...list.querySelectorAll('a'), clearButton].filter(el => el.isConnected)
  }
  function handlePanelTab(event) {
    if (panel.hidden) return
    const order = panelTabOrder()
    const current = order.indexOf(event.target)
    if (current < 0) return
    const step = event.shiftKey ? -1 : 1
    const next = order[(current + step + order.length) % order.length]
    event.preventDefault()
    next.focus({ preventScroll: true })
  }
  let lastS = -Infinity
  document.addEventListener('keydown', event => {
    if (event.isComposing) return
    if (event.key === 'Tab') {
      handlePanelTab(event)
      if (event.defaultPrevented) return
    }
    if (event.key === 'Escape') {
      close(true)
      toggle(false)
    }
    if (event.key === 'Enter' && event.target === input) list.querySelector('a')?.click()
    if (event.key === 'ArrowDown' && event.target === input) list.querySelector('a')?.focus()
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
        event.key.toLowerCase() !== 's' || event.target.isContentEditable ||
        event.target.closest('input, textarea, select')) {
      lastS = -Infinity
      return
    }
    if (event.timeStamp - lastS <= 300) {
      event.preventDefault()
      if (navHidden) hideNav.click()
      input.focus({ preventScroll: true })
      lastS = -Infinity
    } else lastS = event.timeStamp
  })
  label.onmouseenter = () => input.focus({ preventScroll: true })
  input.onblur = () => {
    if (!input.value) label.classList.remove('active')
  }
  input.oninput = () => {
    try {
      if (input.value.trim()) localStorage.setItem(queryKey, input.value)
      else localStorage.removeItem(queryKey)
    } catch {}
    search()
  }
  input.onfocus = () => {
    if (panel.hidden) search()
  }

  async function search() {
    const id = ++searchId
    toggle(false)
    label.classList.add('active')
    const query = input.value.trim().toLowerCase()
    panel.hidden = !query
    list.replaceChildren()
    list.scrollTop = 0
    if (!query) return
    placePanel()
    status.textContent = '正在搜索…'
    try {
      index ??= assets.search().then(rows => rows.map(row => ({
        ...row, name: row.title.toLowerCase(), body: row.text.toLowerCase()
      })))
      const rows = await index
      if (id !== searchId) return
      const matches = rows.filter(r => r.name.includes(query) || r.body.includes(query))
        .sort((a,b) => b.name.includes(query) - a.name.includes(query))
      status.textContent = matches.length ? '搜索结果 · ' + matches.length : '没有找到相关笔记'
      for (const row of matches) {
        const a = document.createElement('a')
        a.href = row.url
        a.textContent = row.title
        const summary = document.createElement('small')
        const offset = Math.max(0, row.body.indexOf(query) - 24)
        summary.textContent = row.date + ' · ' + row.text.slice(offset, offset + 85)
        a.append(summary)
        list.append(a)
      }
    } catch {
      index = null
      if (id !== searchId) return
      status.textContent = '索引加载失败，请重新输入重试'
    }
  }
})()
