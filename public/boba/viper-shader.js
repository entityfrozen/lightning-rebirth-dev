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
// Folded glass field. Each surface contributes its own transmission and spectral rim.
vec3 sheet(vec2 p, float t, float shift, float angle, vec3 tint) {
  float c=cos(angle), s=sin(angle);
  p=mat2(c,-s,s,c)*p;
  float wave=p.x+shift+0.21*sin(p.y*3.8+t*0.21)+0.09*sin(p.y*8.4-t*0.14);
  float width=0.12+0.05*cos(p.y*5.0+t*0.13);
  float q=wave/width;
  float transmission=exp(-q*q*0.38);
  float fold=0.5+0.5*cos(q*4.6+p.y*3.0);
  float edge=abs(q)-1.05;
  float fresnel=exp(-edge*edge*38.0);
  float caustic=pow(max(0.0,cos(q*16.0+sin(p.y*9.0))),9.0)*transmission;
  vec3 spectral=0.5+0.5*cos(vec3(0.0,2.1,4.2)+p.y*6.0+t*0.15+q);
  return tint*(transmission*0.16+fold*transmission*0.30+caustic*0.10)
      + mix(tint,spectral,0.22)*fresnel*0.27;
}
void main() {
  vec2 uv=gl_FragCoord.xy/uResolution;
  vec2 p=(gl_FragCoord.xy-uResolution*0.5)/uResolution.y;
  p += (uPointer-0.5)*0.065;
  float t=uTime;
  float aura=exp(-dot(p-vec2(0.47,0.0),p-vec2(0.47,0.0))*2.4);
  vec3 color=vec3(0.022,0.035,0.045)+vec3(0.032,0.075,0.066)*aura;
  color+=sheet(p-vec2(0.42,0.0),t,0.04,-0.45,vec3(0.21,0.70,0.57));
  color+=sheet(p-vec2(0.63,0.08),t+8.0,-0.12,0.60,vec3(0.27,0.47,0.77))*0.72;
  color+=sheet(p+vec2(0.50,0.17),t+17.0,0.05,0.80,vec3(0.19,0.49,0.42))*0.50;
  float spark=pow(max(0.0,cos(p.x*7.0+p.y*11.0+t*0.13)),24.0);
  color+=spark*aura*vec3(0.037,0.055,0.064);
  color*=1.0-0.42*dot(uv-0.5,uv-0.5);
  color+=(hash(gl_FragCoord.xy)-0.5)*0.012;
  gl_FragColor=vec4(max(color,vec3(0.0)),1.0);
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
  const dock = document.getElementById('dock');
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
    return !document.hidden && root.dataset.palette === 'viper' && !root.querySelector('#dock.hide') &&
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
  if (dock) observer.observe(dock, {attributes:true, attributeFilter:['class']});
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
