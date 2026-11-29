import './viper-interface.css';

// One fullscreen triangle, no textures or external shader dependencies.
const vertexSource = 'attribute vec2 aPosition; void main(){gl_Position=vec4(aPosition,0.0,1.0);}';
const fragmentSource = `
precision mediump float;
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uPointer;

float hash(vec2 p) {
  p = fract(p * vec2(0.3183099,0.3678794));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}
float ribbon(float x, float y, float t) {
  return x - 0.27 - 0.31*sin(y*3.7 + t*0.18) - 0.13*sin(y*7.0 - t*0.12);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 p = (gl_FragCoord.xy - uResolution*0.5) / uResolution.y;
  float aspect = uResolution.x / uResolution.y;
  p.x -= aspect*0.23;
  p += (uPointer - 0.5)*0.035;
  float t = uTime;
  float d = ribbon(p.x, p.y, t);
  float curve = 0.31*3.7*cos(p.y*3.7+t*0.18) + 0.13*7.0*cos(p.y*7.0-t*0.12);
  d /= sqrt(1.0 + curve*curve);
  float width = 0.15 + 0.07*cos(p.y*4.0-t*0.1);
  float q = d/width;
  float band = exp(-q*q*1.3);
  float ridge = 0.5 + 0.5*cos(q*39.0 + 1.1*sin(p.y*9.0+t*0.2));
  float thread = pow(ridge, 12.0) * band;
  float sheen = pow(max(0.0, cos(q*3.8 + p.y*2.0 - t*0.17)), 7.0)*band;
  float edge = (abs(q)-0.87)*8.0;
  float rim = exp(-edge*edge);
  // Dark folds, fine engraved contours and a shifting jade specular edge.
  vec3 color = vec3(0.018, 0.035, 0.033);
  color += vec3(0.025,0.115,0.088)*exp(-q*q*0.13);
  color += vec3(0.018,0.22,0.15)*band;
  color += vec3(0.07,0.30,0.19)*thread;
  color += vec3(0.16,0.46,0.28)*sheen*0.70;
  color += vec3(0.14,0.31,0.17)*rim*0.40;
  // Keep the search column quiet, even on narrow displays.
  float light = mix(0.18,1.0,smoothstep(0.25,0.87,uv.x));
  float vignette = 1.0-0.38*dot(uv-0.5,uv-0.5);
  color *= light*vignette;
  color += (hash(gl_FragCoord.xy)-0.5)*0.018;
  gl_FragColor = vec4(max(color,vec3(0.0)),1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw Error('Could not allocate shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const reason = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw Error(reason || 'Shader compilation failed');
  }
  return shader;
}

export function mountViperShader(host) {
  if (!host || host.querySelector('.viper-shader')) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'viper-shader';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const root = document.documentElement;
  const view = host.closest('.view');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let gl, program, buffer, uniforms, frame = 0, last = 0, elapsed = 0;
  let failed = false, ready = false, lost = false;
  const pointer = [0.5, 0.5], target = [0.5, 0.5];

  function init() {
    gl = canvas.getContext('webgl', {
      alpha: false, antialias: false, depth: false, stencil: false,
      powerPreference: 'low-power', preserveDrawingBuffer: false
    });
    if (!gl) throw Error('WebGL is unavailable');
    const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    uniforms = {
      resolution: gl.getUniformLocation(program, 'uResolution'),
      time: gl.getUniformLocation(program, 'uTime'),
      pointer: gl.getUniformLocation(program, 'uPointer')
    };
    ready = true;
    canvas.classList.add('viper-shader-ready');
  }

  function active() {
    return !document.hidden && root.dataset.palette === 'viper' &&
      (!view || view.classList.contains('on')) && !lost && !failed;
  }
  function still() { return reduced.matches || root.dataset.fx === 'lite'; }
  function paint() {
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // A background doesn't need native Retina resolution. Cap fill-rate as well as DPR.
    const scale = Math.min(1, Math.sqrt(950000 / (rect.width*rect.height)));
    const w = Math.max(1, Math.round(rect.width*scale));
    const h = Math.max(1, Math.round(rect.height*scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
      gl.viewport(0,0,w,h);
    }
    pointer[0] += (target[0]-pointer[0])*0.055;
    pointer[1] += (target[1]-pointer[1])*0.055;
    gl.uniform2f(uniforms.resolution,w,h);
    gl.uniform1f(uniforms.time,elapsed);
    gl.uniform2f(uniforms.pointer,pointer[0],pointer[1]);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function tick(now) {
    frame = 0;
    if (!active() || still()) return;
    if (!last || now-last >= 32) {
      elapsed = (elapsed + (last ? Math.min((now-last)/1000,0.1) : 0)) % 1000;
      last = now;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }
  function refresh() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0; last = 0;
    if (!active()) return;
    if (!ready) {
      try { init(); }
      catch (error) { failed = true; console.warn('Viper background unavailable:', error); return; }
    }
    if (still()) { target.fill(0.5); pointer.fill(0.5); }
    paint();
    if (!still()) frame = requestAnimationFrame(tick);
  }

  const observer = new MutationObserver(refresh);
  observer.observe(root, {attributes:true, attributeFilter:['data-palette','data-fx']});
  if (view) observer.observe(view, {attributes:true, attributeFilter:['class']});
  const size = new ResizeObserver(refresh);
  size.observe(host);
  const move = event => {
    if (!active() || still()) return;
    const r = host.getBoundingClientRect();
    if (r.width && r.height) {
      target[0] = Math.max(0,Math.min(1,(event.clientX-r.left)/r.width));
      target[1] = Math.max(0,Math.min(1,(event.clientY-r.top)/r.height));
    }
  };
  window.addEventListener('pointermove',move,{passive:true});
  document.addEventListener('visibilitychange',refresh);
  reduced.addEventListener('change',refresh);
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault(); lost=true; ready=false;
    canvas.classList.remove('viper-shader-ready'); refresh();
  });
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;refresh();});
  host.addEventListener('celestial:unmount',()=>{
    if (frame) cancelAnimationFrame(frame);
    observer.disconnect(); size.disconnect();
    window.removeEventListener('pointermove',move);
    document.removeEventListener('visibilitychange',refresh);
    reduced.removeEventListener('change',refresh);
    if (gl && ready && !lost) { gl.deleteBuffer(buffer); gl.deleteProgram(program); }
    canvas.remove();
  },{once:true});
  refresh();
}
