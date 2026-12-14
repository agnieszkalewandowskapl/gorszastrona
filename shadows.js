// Gently warps the background photo so the leaf shadows sway like in a light breeze.
const canvas = document.getElementById("shadows");
const gl = canvas && canvas.getContext("webgl", { antialias: false });

if (gl && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const vs = `attribute vec2 p; varying vec2 v; void main(){ v = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;
  const fs = `
precision highp float;
varying vec2 v;
uniform sampler2D tex;
uniform float t;
uniform vec2 m; // smoothed cursor offset, -.5...5
uniform vec2 scale; // cover-fit scale (<=1 on the axis that overflows)

vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec2 mod289(vec2 x){return x-floor(x*(1./289.))*289.;}
vec3 perm(vec3 x){return mod289(((x*34.)+1.)*x);}
float snoise(vec2 p){
  const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
  vec2 i=floor(p+dot(p,C.yy)), x0=p-i+dot(i,C.xx);
  vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);
  vec4 x12=x0.xyxy+C.xxzz; x12.xy-=i1; i=mod289(i);
  vec3 pp=perm(perm(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));
  vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.); m=m*m; m=m*m;
  vec3 x=2.*fract(pp*C.www)-1., h=abs(x)-.5, ox=floor(x+.5), a0=x-ox;
  m*=1.79284291400159-.85373472095314*(a0*a0+h*h);
  vec3 g; g.x=a0.x*x0.x+h.x*x0.y; g.yz=a0.yz*x12.xz+h.yz*x12.yw;
  return 130.*dot(m,g);
}

void main(){
  vec2 uv = (v-.5)*scale*.96+.5; // .96 zoom hides edges while warping
  vec2 q = v*vec2(scale.y>scale.x?1.:scale.x/scale.y*1., 1.)*2.;
  // broad breeze + finer flutter, both drifting slowly
  vec2 broad  = vec2(snoise(q*.7+vec2(t*.05,0.)),  snoise(q*.7+vec2(5.,t*.05)));
  vec2 flutter= vec2(snoise(q*2.2+vec2(t*.18,t*.1)), snoise(q*2.2+vec2(9.,-t*.14)));
  uv += broad*.014 + flutter*.0045 - m*.012; // shadows drift gently away from the cursor
  float gust = 1.+.035*snoise(q*.6+vec2(t*.07,3.)); // faint light pulsing
  gl_FragColor = vec4(texture2D(tex,uv).rgb*gust,1.);
}`;

  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s);
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog); gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const uM = gl.getUniformLocation(prog, "m"), uT = gl.getUniformLocation(prog, "t"), uS = gl.getUniformLocation(prog, "scale");
  const img = new Image();
  img.onload = () => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, val);

    const resize = () => {
      const dpr = 1;
      canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr;
      gl.viewport(0, 0, canvas.width, canvas.height);
      // emulate object-fit: cover
      const ca = canvas.width / canvas.height, ia = img.width / img.height;
      gl.uniform2f(uS, ca > ia ? 1 : ca / ia, ca > ia ? ia / ca : 1);
    };
    addEventListener("resize", resize); resize();

    let raf, last = performance.now(), t = 0, mx = 0, my = 0, tx = 0, ty = 0;
    addEventListener("pointermove", (e) => { tx = e.clientX / innerWidth - .5; ty = -(e.clientY / innerHeight - .5); });
    const frame = (now) => {
      const dt = Math.min((now - last) / 1000, .05); last = now; // clamp: no jump after a hidden tab
      const k = 1 - Math.exp(-dt * 2); // frame-rate independent easing keeps it soft
      mx += (tx - mx) * k; my += (ty - my) * k; t += dt;
      gl.uniform2f(uM, mx, my);
      gl.uniform1f(uT, t);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    canvas.classList.add("on");
    document.addEventListener("visibilitychange", () =>
      document.hidden ? cancelAnimationFrame(raf) : (raf = requestAnimationFrame(frame)));
  };
  img.src = "assets/bg.png";
}
