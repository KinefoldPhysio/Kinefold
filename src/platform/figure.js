// One packed vertex stream. Layer prefixes let a complete figure render in one draw.
import { add, basis, clamp, project, unproject } from '../lib/anatomy.js'
const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in float part;
layout(location=2) in vec3 normal;
layout(location=3) in vec3 colour;
uniform vec3 axisX,axisY,axisZ,center;
uniform vec2 extent;
uniform int count;
uniform vec4 pain[24];
out vec3 tint;
out vec3 surface;
out float intensity;
flat out int id;
void main(){
 vec3 d=position-center;
 gl_Position=vec4(dot(d,axisX)*extent.x,dot(d,axisY)*extent.y,-dot(d,axisZ)/30000.0,1.);
 surface=vec3(dot(normal,axisX),dot(normal,axisY),dot(normal,axisZ));
 id=int(part);
 tint=colour;
 intensity=0.;
 for(int i=0;i<count;i++){
   vec3 offset=position-pain[i].xyz;
   intensity=max(intensity,pain[i].w*(1.-smoothstep(0.,750000.,dot(offset,offset))));
 }
}`
const fragment = `#version 300 es
precision highp float;
precision highp int;
in vec3 tint;
in vec3 surface;
in float intensity;
flat in int id;
uniform bool picking;
uniform int selectedId;
out vec4 pixel;
void main(){
 if(picking){
   int depth=int(round(gl_FragCoord.z*65535.));
   pixel=vec4(float(id%256),float(id/256),float(depth%256),float(depth/256))/255.;
   return;
 }
 vec3 n=normalize(surface);
 if(!gl_FrontFacing)n=-n;
 float light=.38+.64*max(dot(n,normalize(vec3(-.4,.63,.8))),0.)+.18*max(dot(n,normalize(vec3(.64,-.38,.35))),0.);
 vec3 natural=pow(max(tint*light,vec3(.001)),vec3(.4545));
 float luma=dot(natural,vec3(.3,.55,.15));
 vec3 base=id<=272?mix(natural,vec3(luma*.94,luma*.986,luma),.64):mix(natural,vec3(luma+.12,luma+.04,luma+.04),.28);
 if(intensity>0.01){
   vec3 hot=mix(vec3(1.,.74,.15),vec3(.92,.055,.19),smoothstep(.2,.93,intensity));
   base=mix(base,hot*(.7+.35*light),smoothstep(.01,.22,intensity)*.88);
 }
 if(id==selectedId)base=mix(base,vec3(.06,.57,.52)*(.52+.67*light),.86);
 pixel=vec4(base,1.);
}`

async function geometry(signal) {
  const r = await fetch('/anatomy/figure-v1.bin', { signal, cache: 'force-cache' })
  if (!r.ok || !r.body) throw Error('Model unavailable')
  const file = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const offset = new DataView(file).getUint32(0, true)
  const { version, names, vertices, ends } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(file, 4, offset - 4)),
  )
  const start = offset + vertices * 16
  if (version !== 1 || names.length !== 634 || start + ends[2] * 4 !== file.byteLength)
    throw Error('Model mismatch')
  return {
    names,
    ends,
    points: new Uint8Array(file, offset, vertices * 16),
    indices: new Uint32Array(file, start),
  }
}
function upload(gl, data) {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const uniforms = Object.fromEntries(
    [
      'axisX',
      'axisY',
      'axisZ',
      'extent',
      'center',
      'selectedId',
      'picking',
      'count',
      'pain[0]',
    ].map((k) => [k, gl.getUniformLocation(program, k)]),
  )
  const buffers = []
  for (const [target, source] of [
    [gl.ARRAY_BUFFER, data.points],
    [gl.ELEMENT_ARRAY_BUFFER, data.indices],
  ]) {
    const buffer = gl.createBuffer()
    buffers.push(buffer)
    gl.bindBuffer(target, buffer)
    gl.bufferData(target, source, gl.STATIC_DRAW)
  }
  for (const [i, n, type, normalize, offset] of [
    [0, 3, gl.SHORT, false, 0],
    [1, 1, gl.UNSIGNED_SHORT, false, 6],
    [2, 3, gl.BYTE, true, 8],
    [3, 3, gl.UNSIGNED_BYTE, true, 12],
  ]) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, n, type, normalize, 16, offset)
  }
  gl.enable(gl.DEPTH_TEST)
  gl.disable(gl.DITHER)
  return {
    uniforms,
    release() {
      for (const b of buffers) gl.deleteBuffer(b)
      gl.deleteProgram(program)
    },
  }
}
export async function openFigure(canvas, signal, onFrame) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  if (!gl || !window.DecompressionStream) throw Error('Graphics unavailable')
  const data = await geometry(signal)
  if (signal.aborted) throw Error('Closed')
  const { uniforms: u, release } = upload(gl, data)
  const { names, ends } = data
  const camera = {
    yaw: 0,
    pitch: 0,
    zoom: 1,
    width: 1,
    height: 1,
    scale: 1,
    axes: basis(0, 0),
    center: [0, 8600, 0],
  }
  const origin = [0, 8600, 0]
  let layer = 'Muscles',
    selectedId = 0,
    heat = [],
    frame = 0,
    tween = 0
  function measure() {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    const dpi = Math.min(window.devicePixelRatio || 1, 2, 1450 / height, 1650 / width)
    canvas.width = Math.round(width * dpi)
    canvas.height = Math.round(height * dpi)
    camera.width = width
    camera.height = height
    gl.viewport(0, 0, canvas.width, canvas.height)
    request()
  }
  function draw(picking = false) {
    const { center, width, height, yaw, pitch, zoom } = camera
    camera.axes = basis(yaw, pitch)
    // Fit both the upright model and the foreshortened side views.
    camera.scale = Math.min(height / 18050, width / 7650) * zoom
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform3fv(u.axisX, camera.axes[0])
    gl.uniform3fv(u.axisY, camera.axes[1])
    gl.uniform3fv(u.axisZ, camera.axes[2])
    gl.uniform3fv(u.center, center)
    gl.uniform2f(u.extent, (2 * camera.scale) / width, (2 * camera.scale) / height)
    gl.uniform1i(u.selectedId, selectedId)
    gl.uniform1i(u.picking, picking ? 1 : 0)
    gl.uniform1i(u.count, heat.length / 4)
    if (heat.length) gl.uniform4fv(u['pain[0]'], heat)
    gl.drawElements(
      gl.TRIANGLES,
      ends[layer === 'Muscles' ? 2 : layer === 'Deep' ? 1 : 0],
      gl.UNSIGNED_INT,
      0,
    )
    if (!picking) onFrame(camera, (p) => project(p, camera))
  }
  function request() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        draw()
      })
  }
  // One single-sample pixel prevents antialiasing from blending IDs or depths
  // across muscle edges. Never show the picking pass in the visible canvas.
  const pickTarget = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, pickTarget)
  const attachments = [gl.RGBA8, gl.DEPTH_COMPONENT24].map((format, i) => {
    const buffer = gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
    gl.renderbufferStorage(gl.RENDERBUFFER, format, 1, 1)
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      i ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0,
      gl.RENDERBUFFER,
      buffer,
    )
    return buffer
  })
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error('Unable to select anatomy')
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  function pinAt(x, y) {
    const pixel = new Uint8Array(4)
    const px = clamp(Math.floor((x / camera.width) * canvas.width), 0, canvas.width - 1)
    const py = clamp(Math.floor((y / camera.height) * canvas.height), 0, canvas.height - 1)
    gl.bindFramebuffer(gl.FRAMEBUFFER, pickTarget)
    gl.viewport(-px, py + 1 - canvas.height, canvas.width, canvas.height)
    draw(true)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    const id = pixel[0] + 256 * pixel[1]
    if (!id || id > names.length) return null
    const depth = (1 - (2 * (pixel[2] + 256 * pixel[3])) / 65535) * 30000
    const point = unproject(
      ((px + 0.5) * camera.width) / canvas.width,
      ((py + 0.5) * camera.height) / canvas.height,
      depth,
      camera,
    ).map((v, i) => clamp(Math.round(v), [-3240, 0, -1060][i], [3240, 17150, 1570][i]))
    return { id, point, name: names[id - 1] }
  }
  function move(patch, animate = false) {
    cancelAnimationFrame(tween)
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      Object.assign(camera, patch)
      request()
      return
    }
    const start = performance.now(),
      initial = { ...camera }
    function step(t) {
      const a = clamp((t - start) / 265, 0, 1),
        ratio = 1 - (1 - a) ** 3
      for (const [key, end] of Object.entries(patch)) {
        const src = initial[key]
        camera[key] = Array.isArray(end)
          ? end.map((v, i) => src[i] + (v - src[i]) * ratio)
          : src + (end - src) * ratio
      }
      draw()
      if (a < 1) tween = requestAnimationFrame(step)
    }
    tween = requestAnimationFrame(step)
  }
  function pan(dx, dy) {
    const { center, axes, scale } = camera
    return add(add(center, axes[0], -dx / scale), axes[1], dy / scale).map((v, i) =>
      clamp(v, [-3400, 0, -2000][i], [3400, 17200, 2000][i]),
    )
  }
  function zoomBy(factor, x, y, dx = 0, dy = 0) {
    const { zoom, width, height } = camera
    const next = clamp(zoom * factor, 1, 6)
    const ratio = 1 - zoom / next
    const center =
      next === 1 ? origin : pan(dx - (x - width / 2) * ratio, dy - (y - height / 2) * ratio)
    move({ center, zoom: next })
  }
  const observer = new ResizeObserver(measure)
  observer.observe(canvas)
  measure()
  return {
    camera,
    pinAt,
    structureName: (id) => names[id - 1],
    move,
    zoomBy,
    pan,
    show(next, id, pins) {
      layer = next
      selectedId = id
      heat = pins
        .filter((p) => p.atlas && p.symptom === 'Pain' && Number(p.score) > 0)
        .flatMap((p) => [...p.atlas.point, Number(p.score) / 10])
      request()
    },
    reset() {
      move({ center: origin, zoom: 1, pitch: 0, yaw: Math.round(camera.yaw / 360) * 360 }, true)
    },
    face(angle) {
      move({ yaw: angle + 360 * Math.round((camera.yaw - angle) / 360), pitch: 0 }, true)
    },
    focus(point) {
      move({ zoom: 3, center: point }, true)
    },
    destroy() {
      observer.disconnect()
      cancelAnimationFrame(frame)
      cancelAnimationFrame(tween)
      for (const buffer of attachments) gl.deleteRenderbuffer(buffer)
      gl.deleteFramebuffer(pickTarget)
      release()
    },
  }
}
