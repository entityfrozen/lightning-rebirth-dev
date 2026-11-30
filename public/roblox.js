import {ROBLOX_RELEASE,formatCountdown} from './countdown.js';
const vertex='attribute vec2 a_position;void main(){gl_Position=vec4(a_position,0.0,1.0);}';
const fragment="precision mediump float;\nuniform vec2 u_resolution;\nuniform float u_time;\nfloat hash(float n){return fract(sin(n*127.1+311.7)*43758.5453);}\nvec3 bubble(vec2 p,vec2 center,float size,vec3 tint){\n vec2 q=(p-center)/size;float d=length(q);\n float shell=exp(-((d-0.92)*14.0)*((d-0.92)*14.0));\n float halo=exp(-d*d*1.9);\n float fill=(1.0-smoothstep(.83,1.03,d))*.10;\n float highlight=exp(-length(q-vec2(-.31,.39))*10.0)*(1.0-smoothstep(.65,1.0,d));\n return tint*(shell*.38+halo*.11+fill)+vec3(.88,.91,1.0)*highlight*.58;\n}\nvoid main(){\n vec2 p=(gl_FragCoord.xy-.5*u_resolution)/max(1.0,u_resolution.y);\n float t=u_time*.15;\n vec3 color=vec3(.025,.025,.055);\n color+=vec3(.12,.06,.24)*exp(-length(p-vec2(-.45,.18))*2.7);\n color+=vec3(.04,.13,.23)*exp(-length(p-vec2(.54,-.29))*3.4);\n for(int i=0;i<17;i++){\n  float n=float(i)+1.0;\n  float r=.06+hash(n+9.0)*.20;\n  float x=(hash(n+2.0)-.5)*(u_resolution.x/max(1.0,u_resolution.y)+.65)+sin(t+n)*.065;\n  float y=mod(hash(n)*1.8+t*(.13+hash(n+5.0)*.12),1.8)-.9;\n  vec3 tint=mix(vec3(.48,.32,.96),vec3(.22,.77,.93),hash(n+11.0));\n  color+=bubble(p,vec2(x,y),r,tint);\n }\n float vignette=1.0-smoothstep(.2,1.2,length(p));\n color*=.68+.32*vignette;\n gl_FragColor=vec4(color,1.0);\n}\n";
function startShader(canvas){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:false});
 if(!gl){canvas.hidden=true;return ()=>{};}
 const compile=(kind,source)=>{const shader=gl.createShader(kind);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);throw Error('Shader compilation failed');}return shader;};
 const program=gl.createProgram(),vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Shader link failed');
 gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const position=gl.getAttribLocation(program,'a_position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
 const resolution=gl.getUniformLocation(program,'u_resolution'),time=gl.getUniformLocation(program,'u_time'),start=performance.now();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');const still=()=>reduced.matches||document.body.dataset.motion==='reduced';let raf=0,stopped=false;
 function draw(now){if(stopped||!canvas.isConnected)return;const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,1.5),w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}gl.viewport(0,0,w,h);gl.uniform2f(resolution,w,h);gl.uniform1f(time,still()?0:(now-start)/1000);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(!still())raf=requestAnimationFrame(draw);}
 const redraw=()=>{cancelAnimationFrame(raf);draw(performance.now());};const observer=new ResizeObserver(redraw);observer.observe(canvas);reduced.addEventListener('change',redraw);redraw();
 return ()=>{stopped=true;cancelAnimationFrame(raf);observer.disconnect();reduced.removeEventListener('change',redraw);gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);};
}
export function mountRoblox(stage){
 const section=document.createElement('section');section.className='roblox-countdown';
 const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');
 const card=document.createElement('div');card.className='roblox-countdown-card';
 const brand=document.createElement('div');brand.className='roblox-countdown-brand';brand.textContent='ROBLOX';
 const heading=document.createElement('h1');heading.textContent='Something is coming.';
 const description=document.createElement('p');description.textContent='Roblox arrives Wednesday.';
 const time=document.createElement('div');time.className='roblox-countdown-time';time.setAttribute('role','timer');time.setAttribute('aria-label','Time remaining');
 const units=document.createElement('div');units.className='roblox-countdown-units';for(const label of ['HOURS','MINUTES','SECONDS']){const span=document.createElement('span');span.textContent=label;units.append(span);}
 const date=document.createElement('p');date.className='roblox-countdown-date';date.textContent='December 2 · Midnight ET';
 card.append(brand,heading,description,time,units,date);section.append(canvas,card);stage.append(section);
 let cleanup=()=>{};try{cleanup=startShader(canvas);}catch{canvas.hidden=true;}
 function tick(){const remaining=ROBLOX_RELEASE-Date.now();time.textContent=formatCountdown(remaining);if(remaining<=0){heading.textContent='The wait is over.';description.textContent='Stay tuned for Roblox.';date.textContent='Countdown complete';}}
 tick();const timer=setInterval(()=>{if(!section.isConnected){clearInterval(timer);cleanup();return;}tick();},250);
}
