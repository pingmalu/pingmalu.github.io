const assets = (() => {
  const version = '{{ site.asset_version | default: "master" }}'
  const local = /^(localhost|.*\.localhost|127\..*|\[::1\]|0\.0\.0\.0|10\..*|192\.168\..*|172\.(1[6-9]|2\d|3[01])\..*)$/.test(location.hostname)
  const mirrors = ['cdn.jsdmirror.com', 'quantil.jsdelivr.net', 'cdn.jsdelivr.net',
    'fastly.jsdelivr.net', 'cdn.osyb.cn', 'gcore.jsdelivr.net', 'cdn.jsdmirror.cn']
  const integrity = {{ site.integrity | jsonify }} || {}
  let saved
  try { saved = sessionStorage.getItem('cdn-mirror') } catch (error) {}
  // Start from the mirror that last worked in this tab, then keep the listed order.
  const first = Math.max(0, mirrors.indexOf(saved))
  const roots = local ? [] : mirrors.slice(first).concat(mirrors.slice(0, first)).map(host =>
    'https://' + host + '/gh/pingmalu/pingmalu.github.io@' + version + '/static/')
  roots.push('/static/')
  const failed = new Set()

  async function load(file, decode) {
    for (const root of roots) {
      const fallback = root === '/static/'
      if (failed.has(root)) continue
      const controller = new AbortController()
      // Wait briefly for headers, then allow time for large bodies such as MathJax.
      let timer = setTimeout(() => controller.abort(), fallback ? 20000 : 4500)
      try {
        const response = await fetch(root + file, {
          integrity: local ? "" : integrity[file] || "",
          signal: controller.signal, cache: local ? 'no-store' : 'default'
        })
        clearTimeout(timer)
        timer = setTimeout(() => controller.abort(), 30000)
        if (!response.ok || /text\/html/i.test(response.headers.get('Content-Type'))) throw Error(file)
        const result = await decode(response)
        if (!fallback) {
          try { sessionStorage.setItem('cdn-mirror', root.split('/')[2]) } catch (error) {}
        }
        return result
      } catch (error) {
        if (fallback) throw error
        failed.add(root)
      } finally {
        clearTimeout(timer)
      }
    }
  }

  async function attach(file, node) {
    const url = await load(file, async r => {
      const blob = await r.blob()
      if (!blob.size) throw Error(file)
      if (/\.(ico|png|jpe?g|gif)$/i.test(file)) {
        // Decode hidden header images in place, keeping the fallback visible on failure.
        const probe = node.hidden ? node : new Image()
        probe.src = URL.createObjectURL(blob)
        try {
          await probe.decode()
          return probe.src
        } catch (error) {
          URL.revokeObjectURL(probe.src)
          throw error
        }
      }
      const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : blob.type
      return URL.createObjectURL(blob.slice(0, blob.size, type))
    })
    if (node.hidden) node.hidden = false
    else if (node.tagName === 'LINK') node.href = url
    else node.src = url
  }

  // Reserve cascade order before either download finishes.
  for (const file of ['style.css', 'menu.css']) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    document.head.append(link)
    attach(file, link)
  }
  // Reuse the static <link rel=icon> in <head> so no duplicate/root /favicon.ico request is made.
  const icon = document.head.querySelector('link[rel~="icon"]') || document.createElement('link')
  if (!icon.rel) { icon.rel = 'icon'; document.head.append(icon) }
  attach('favicon.ico', icon)
  function script(file) {
    const node = document.createElement('script')
    attach('js/' + file, node).then(() => document.body.append(node))
  }
  return {
    images(scope) {
      document.querySelectorAll(scope + ' img[data-file]').forEach(img => attach(img.dataset.file, img))
    },
    start() {
      script('theme.js')
      script('blog.js')
      if (this.math) script('tex-svg-full.js')
      this.images('#main')
    },
    search: () => load('search.json', async r => {
      const rows = await r.json()
      if (!Array.isArray(rows) || !rows.every(row => typeof row.title === "string" && typeof row.text === "string" && /^\/(?![\/\\])/.test(row.url))) throw Error('index')
      return rows
    })
  }
})()
