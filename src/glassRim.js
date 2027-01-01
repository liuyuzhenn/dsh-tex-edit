// The map must be opaque, including its neutral centre. Transparent pixels
// become black after premultiplication and would shift the entire background.
const scale = 24
const aspect = .81

// Snell's law for light entering glass (n=1.5) along the viewing axis.
// tan(incidence - refraction) / |slope|, stable even at zero slope.
function rayTravel(slope, thickness) {
  const slope2 = slope * slope
  const q = Math.sqrt(2.25 + 1.25 * slope2)
  return thickness * (q - 1) / (q + slope2)
}

// Reflect a soft overhead strip and a dimmer lower bounce. The sides pick up
// more of the dark environment, so the highlights roll around the corners
// instead of forming a uniform white outline.
function reflection(out, k, nx, ny, slope, depth, coverage) {
  const nz = 1 / Math.sqrt(1 + slope * slope)
  const tilt = slope * nz
  const upper = Math.max(0, -ny) ** 2
  const lower = Math.max(0, ny) ** 2
  const side = nx * nx
  const lip = Math.exp(-((depth - .8) ** 2) / .88)
  const shoulder = tilt * tilt * Math.exp(-depth / 3.1)
  const shine = lip * (.06 + .55 * upper + .37 * lower)
    + shoulder * (.035 + .21 * upper + .16 * lower)
  const shade = (.055 + .24 * side) * shoulder * (1 - shine)
  const alpha = shine + shade
  if (alpha < .002) return
  // This layer adds luminance only; the live backdrop supplies the color.
  const gray = ((250 - 12 * lower) * shine + 32 * shade) / alpha
  out[k] = out[k + 1] = out[k + 2] = gray
  out[k + 3] = 255 * alpha * coverage
}

export function rimMap(width, height, radius, squircle = false) {
  const r = Math.min(radius, width / 2, height / 2)
  const band = Math.min(40, r, width * .35, height * .35)
  // Only the edge needs detail. Bound the texture size for large panels.
  const w = Math.min(1024, Math.ceil(width))
  const h = Math.min(1024, Math.ceil(height))
  const data = new Uint8ClampedArray(w * h * 4)
  const light = new Uint8ClampedArray(data.length)
  const pixels = new Uint32Array(data.buffer)
  data.set([128, 128, 0, 255])
  pixels.fill(pixels[0])
  if (!band) return { data, light, w, h }
  const feather = 1.5 * Math.max(width / w, height / h)
  const edgeColumns = Math.ceil(w * r / width)
  for (let j = 0; j < h; j++) {
    const y = (j + .5) * height / h - height / 2
    const dy = height / 2 - Math.abs(y)
    const cy = Math.max(0, r - dy)
    for (let i = 0; i < w; i++) {
      if (!cy && i === edgeColumns && w > 2 * edgeColumns) i = w - edgeColumns
      const x = (i + .5) * width / w - width / 2
      const dx = width / 2 - Math.abs(x)
      // One rounded contour, not two perpendicular strip lenses. The normal
      // rotates with the corner and is exactly axial along each straight side.
      const cx = Math.max(0, r - dx)
      // Match DSH's rounded-square clipping path when the host uses it.
      // Straight sides stay identical; only the two-axis corners differ.
      const curved = squircle && cx > 0 && cy > 0
      const radial = curved ? Math.sqrt(Math.hypot(cx * cx, cy * cy)) : Math.hypot(cx, cy)
      const depth = r - radial
      if (depth >= band) continue
      const k = 4 * (j * w + i)
      // Extend the shoulder mask beyond the silhouette so texture sampling
      // at the CSS clip cannot pick up a hard edge in the tint.
      const u = 1 - Math.max(0, depth) / band
      // Subpixel smoothing only where the displacement changes fastest.
      data[k + 2] = 255 * u ** 3
      if (depth <= 0) continue
      // z(u) = H sqrt(1-u^4). The slope starts flat and turns vertical at
      // the silhouette, while optical thickness tends to zero there. Their
      // product in the ray trace peaks INSIDE the rim, not at the cut line.
      const profile = Math.sqrt(1 - u ** 4)
      const slope = 2 * aspect * u ** 3 / profile
      const gx = curved ? cx ** 3 : cx
      const gy = curved ? cy ** 3 : cy
      const normalLength = curved ? Math.hypot(gx, gy) : radial
      const nx = Math.sign(x) * gx / normalLength
      const ny = Math.sign(y) * gy / normalLength
      const travel = rayTravel(slope, aspect * band * profile)
      const t = Math.min(1, depth / feather)
      reflection(light, k, nx, ny, slope, depth, t * t * (3 - 2 * t))
      // A slight crown along the tangent keeps crossing lines from looking
      // ruler-straight. Rotate it with the same normal through each corner.
      const crown = .76 * (nx * y / height - ny * x / width)
      const edge = Math.min(1, depth / (.22 * band))
      const shift = (255 / scale) * travel * slope * edge * edge * (3 - 2 * edge)
      data[k] = 128 - shift * (nx - crown * ny)
      data[k + 1] = 128 - shift * (ny + crown * nx)
    }
  }
  return { data, light, w, h }
}

function svg(name, attributes) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name)
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value)
  return element
}

function lens(id, width, height, radius, squircle) {
  const { data, light, w, h } = rimMap(width, height, radius, squircle)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const context = canvas.getContext('2d')
  if (!context) return null
  // Do not resolve primitive percentages against the zero-sized SVG host.
  const bounds = { x: 0, y: 0, width, height }
  const filter = svg('filter', { id, ...bounds, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })
  const texture = (pixels, result) => {
    context.putImageData(new ImageData(pixels, w, h), 0, 0)
    const image = svg('feImage', { ...bounds, preserveAspectRatio: 'none', result })
    image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', canvas.toDataURL())
    return image
  }
  filter.append(
    texture(data, 'map'),
    svg('feDisplacementMap', { ...bounds, in: 'SourceGraphic', in2: 'map', scale, xChannelSelector: 'R', yChannelSelector: 'G', result: 'lens' }),
    svg('feGaussianBlur', { ...bounds, in: 'lens', stdDeviation: .65, edgeMode: 'duplicate', result: 'soft' }),
    svg('feColorMatrix', { ...bounds, in: 'map', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0', result: 'shoulder' }),
    svg('feComposite', { ...bounds, in: 'soft', in2: 'shoulder', operator: 'in', result: 'diffusion' }),
    svg('feComposite', { ...bounds, in: 'diffusion', in2: 'lens', operator: 'over', result: 'glass' }),
    // Tint the transmitted light, not the controls or the reflected highlights.
    // The inverse shoulder mask thins the tint as the glass rolls off at the rim.
    svg('feFlood', { ...bounds, style: 'flood-color: var(--dsh-texedit-glass-tint); flood-opacity: var(--dsh-texedit-glass-opacity)', result: 'tint' }),
    svg('feComposite', { ...bounds, in: 'tint', in2: 'shoulder', operator: 'out', result: 'bodyTint' }),
    svg('feComposite', { ...bounds, in: 'bodyTint', in2: 'glass', operator: 'over', result: 'tintedGlass' }),
    texture(light, 'reflection'),
    svg('feComposite', { ...bounds, in: 'reflection', in2: 'tintedGlass', operator: 'over' }),
  )
  return filter
}

const surfaces = [
  '.dsh-texedit-panel-overlay', '.dsh-texedit-inline-composer', '.dsh-texedit-settings-panel',
  '.dsh-texedit-theme-menu', '.dsh-texedit-card-menu', '.dsh-texedit-file-context-menu',
  '.dsh-texedit-file-dialog', '.dsh-texedit-diff-dialog', '.dsh-texedit-side-panel[data-tool="help"]',
  '.dsh-texview-more-menu',
].join(',')
let serial = 0

export function installGlassRims(reader) {
  const root = svg('svg', { width: 0, height: 0, 'aria-hidden': 'true' })
  root.style.cssText = 'position:fixed;pointer-events:none'
  const defs = svg('defs', {})
  root.append(defs)
  reader.append(root)
  const records = new Map()
  const property = '--dsh-texedit-rim'
  function release(el) {
    const record = records.get(el)
    clearTimeout(record.timer)
    record.filter?.remove()
    el.style.removeProperty(property)
    el.removeAttribute('data-texedit-rim-ready')
  }
  const sizes = new ResizeObserver(entries => {
    for (const { target: el } of entries) {
      const record = records.get(el)
      if (!record) continue
      clearTimeout(record.timer)
      const draw = () => {
        const { offsetWidth: width, offsetHeight: height } = el
        if (!width || !height) return
        const style = getComputedStyle(el)
        const radius = parseFloat(style.borderTopLeftRadius) || 0
        const corner = style.getPropertyValue('corner-top-left-shape').trim()
        const squircle = corner === 'squircle' || corner === 'superellipse(2)'
        const shape = `${width}:${height}:${radius}:${squircle}`
        if (record.shape === shape) return
        const id = `dsh-texedit-rim-${++serial}`
        const filter = lens(id, width, height, radius, squircle)
        if (!filter) return
        record.shape = shape
        defs.append(filter)
        el.style.setProperty(property, `url(#${id})`)
        el.setAttribute('data-texedit-rim-ready', '')
        record.filter?.remove()
        record.filter = filter
      }
      // Keep the last map while dragging. Rebuild only after a resize settles.
      if (record.filter) record.timer = setTimeout(draw, 80)
      else draw()
    }
  })
  function watch(el) {
    if (records.has(el)) return
    records.set(el, {})
    sizes.observe(el, { box: 'border-box' })
  }
  reader.querySelectorAll(surfaces).forEach(watch)
  const observer = new MutationObserver(changes => {
    for (const change of changes) {
      if (change.type === 'attributes') {
        if (change.target.matches(surfaces)) watch(change.target)
        continue
      }
      for (const node of change.addedNodes) {
        if (node.nodeType !== 1 || root.contains(node)) continue
        if (node.matches(surfaces)) watch(node)
        node.querySelectorAll(surfaces).forEach(watch)
      }
    }
    for (const el of records.keys()) {
      if (reader.contains(el) && el.matches(surfaces)) continue
      sizes.unobserve(el)
      release(el)
      records.delete(el)
    }
  })
  observer.observe(reader, { childList: true, subtree: true, attributeFilter: ['data-tool'] })
  return () => {
    observer.disconnect()
    sizes.disconnect()
    for (const el of records.keys()) release(el)
    root.remove()
  }
}
