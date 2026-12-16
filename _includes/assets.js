const assets = (() => {
  const version = '{{ site.asset_version | default: "master" }}'
  const local = /^(localhost|.*\.localhost|127\..*|\[::1\]|0\.0\.0\.0|10\..*|192\.168\..*|172\.(1[6-9]|2\d|3[01])\..*)$/.test(location.hostname)
  const mirrors = ['cdn.jsdmirror.com', 'quantil.jsdelivr.net', 'cdn.jsdelivr.net',
    'fastly.jsdelivr.net', 'cdn.osyb.cn', 'gcore.jsdelivr.net', 'cdn.jsdmirror.cn']
  const integrity = {{ site.integrity | jsonify }} || {}
  const roots = local ? [] : mirrors.map(host =>
    'https://' + host + '/gh/pingmalu/pingmalu.github.io@' + version + '/static/')
  roots.push('/static/')

  async function load(file, decode) {
    for (const root of roots) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), root === '/static/' ? 20000 : 4500)
      try {
        const response = await fetch(root + file, {
          integrity: local ? "" : integrity[file] || "",
          signal: controller.signal, cache: local ? 'no-store' : 'default'
        })
        if (!response.ok || /text\/html/i.test(response.headers.get('Content-Type'))) throw Error(file)
        return await decode(response)
      } catch (error) {
        if (root === '/static/') throw error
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
  const icon = document.createElement('link')
  icon.rel = 'icon'
  document.head.append(icon)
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
