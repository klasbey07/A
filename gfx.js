/* Small WebGL2 renderer: PBR-lite, sun shadows, analytic sky, particles. */
(function (G) {
'use strict';
const SKY = `
uniform vec3 uSunDir,uSunCol,uZen,uHor,uGnd,uMount; uniform float uNight,uCloud,uTime;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+7.1;a*=.5;}return v;}
vec3 skyBase(vec3 d){float y=max(d.y,0.);vec3 c=mix(uHor,uZen,pow(y,.45));
 float s=max(dot(d,uSunDir),0.);c+=uSunCol*(pow(s,8.)*.12+pow(s,120.)*.35)*(1.-uNight*.7);return c;}
vec3 skyFull(vec3 d){vec3 c=skyBase(d);float s=max(dot(d,uSunDir),0.);
 c+=uSunCol*smoothstep(.9993,.9997,s)*(uNight>.5?1.5:14.);
 if(d.y>0.){vec2 p=d.xz/(d.y+.12)*1.4+uTime*.004;float cl=smoothstep(1.-uCloud,1.25-uCloud*.6,fbm(p))*smoothstep(0.,.12,d.y);
  vec3 cc=mix(uHor*1.15,uSunCol*.55+uZen*.4,pow(s,3.)*.7+.3*fbm(p*2.3));c=mix(c,cc,cl*.85);
  if(uNight>.5){vec2 q=d.xz/(d.y+.35)*220.;float st=step(.9965,hash(floor(q)));c+=st*(1.-cl)*.7*smoothstep(.05,.3,d.y);}}
 float az=atan(d.x,d.z);
 for(int k=0;k<2;k++){float fk=float(k);float h=(k==0?.085:.05)*(.35+fbm(vec2(az*(5.+fk*4.)+fk*31.,fk*9.))*1.3)-.012*fk;
  if(d.y<h){c=mix(uMount*(1.-.35*fk),uHor,k==0?.62:.32);}}
 if(d.y<0.)c=mix(c,uHor*.8,smoothstep(0.,-.05,d.y));return c;}`;

const TONE = `
vec3 tone(vec3 x){x*=uExpo;x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(1./2.2));}`;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in vec2 aUv2; layout(location=4) in vec4 aInst; layout(location=5) in float aRot;
uniform mat4 uVP,uModel,uShadowM; uniform float uInst; uniform vec2 uUvOff;
out vec3 vPos,vN; out vec2 vUv,vUv2; out vec4 vSh;
void main(){vec3 p=aPos,n=aNrm;
 if(uInst>.5){float c=cos(aRot),s=sin(aRot);mat3 R=mat3(c,0,-s, 0,1,0, s,0,c);p=R*(p*aInst.w)+aInst.xyz;n=R*n;}
 vec4 w=uModel*vec4(p,1);vPos=w.xyz;vN=mat3(uModel)*n;vUv=aUv+uUvOff;vUv2=aUv2;vSh=uShadowM*w;gl_Position=uVP*w;}`;

const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vPos,vN; in vec2 vUv,vUv2; in vec4 vSh; out vec4 o;
uniform vec3 uCam; uniform vec4 uColor; uniform float uMetal,uRough,uCut,uFog,uExpo,uCar,uClear,uTint,uWet,uShadowOn,uFoliage;
uniform vec3 uEmis; uniform sampler2D uTex,uNrmT,uEmisT,uMrT; uniform int uHas; uniform vec2 uNrmEmisUv;
uniform sampler2DShadow uShadow;
uniform float uTerr,uSea; uniform vec3 uPal[5]; uniform vec2 uOrigin;
uniform vec3 uHeadP,uHeadD; uniform float uHead; uniform vec4 uLamp[6]; uniform vec4 uGlow; uniform vec3 uGlowP;
${SKY}${TONE}
void main(){
 vec4 base=uColor; if((uHas&1)!=0){vec4 t=texture(uTex,vUv);base*=t;}
 if(uTint>.5){float l=dot(texture(uTex,vUv).rgb,vec3(.333));base.rgb=mix(base.rgb,uEmis*(l*2.5),smoothstep(.04,.2,l));}
 if(uTerr>.5){vec2 w=vPos.xz+uOrigin;float h=vPos.y,slope=1.-normalize(vN).y;float big=texture(uTex,w/640.).g,fine=texture(uTex,w/23.).g;
  vec3 c=mix(uPal[1],uPal[2],smoothstep(.12,.34,big));c=mix(uPal[0],c,smoothstep(uSea+1.,uSea+3.5,h));
  c=mix(c,uPal[3],max(smoothstep(.16,.3,slope),smoothstep(110.,170.,h+big*40.)));c=mix(c,uPal[4],smoothstep(200.,235.,h+big*60.)*(1.-smoothstep(.3,.5,slope)));
  base=vec4(c*(.55+fine*2.2),1.);}
 if(base.a<uCut)discard;
 vec3 V=normalize(uCam-vPos),N=normalize(vN);
 if(uFoliage>.5){N=normalize(vec3(N.x*.3,1.,N.z*.3));} else if(dot(N,V)<0.&&!gl_FrontFacing)N=-N;
 if((uHas&2)!=0){vec2 uv=uNrmEmisUv.x>.5?vUv2:vUv;vec3 m=texture(uNrmT,uv).xyz*2.-1.;
  vec3 dp1=dFdx(vPos),dp2=dFdy(vPos);vec2 d1=dFdx(uv),d2=dFdy(uv);vec3 p2=cross(dp2,N),p1=cross(N,dp1);
  vec3 T=p2*d1.x+p1*d2.x,B=p2*d1.y+p1*d2.y;float mx=max(dot(T,T),dot(B,B));
  if(mx>1e-12){float inv=inversesqrt(mx);N=normalize(mat3(T*inv,B*inv,N)*vec3(m.xy*.8,m.z));}}
 float metal=uMetal,rough=uRough; if((uHas&8)!=0){vec3 mr=texture(uMrT,vUv).rgb;metal*=mr.b;rough*=mr.g;}
 rough=clamp(rough,.05,1.);
 float sh=1.; if(uShadowOn>.5){vec3 s=vSh.xyz/vSh.w*.5+.5;
  if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.){float a=0.;vec2 tx=1./vec2(textureSize(uShadow,0));
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)a+=texture(uShadow,vec3(s.xy+vec2(i,j)*tx,s.z-.0018));sh=a/9.;}}
 vec3 L=uSunDir,H=normalize(L+V);float nl=max(dot(N,L),0.),nv=max(dot(N,V),1e-3),nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
 if(uFoliage>.5)nl=.55+.45*nl;
 vec3 F0=mix(vec3(.04),base.rgb,metal);vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
 float a2=rough*rough*rough*rough;float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)+1e-5);
 vec3 spec=min(D*F*.22/(nv*.8+.2),vec3(12.));
 vec3 amb=mix(uGnd,mix(uHor,uZen,.6),N.y*.5+.5)*(1.-.0*uNight);
 vec3 diff=base.rgb*(1.-metal);
 vec3 c=diff*(amb*.85+uSunCol*nl*sh)+spec*uSunCol*nl*sh;
 if(uCar>.5||uWet>.0){vec3 R=reflect(-V,N);vec3 env=R.y>-.02?skyBase(R):mix(uGnd*.6,uHor*.25,smoothstep(-.6,0.,R.y));
  if(uCar>.5&&rough<.3&&R.y>-.02)env=mix(skyFull(R),env,rough*3.);
  if(uNight>.5){env+=vec3(1.,.62,.25)*pow(max(0.,sin(atan(R.x,R.z)*9.)),30.)*smoothstep(.3,.05,abs(R.y-.18))*1.5*uCar;}
  env=mix(env,amb,rough*.8);
  vec3 Fe=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
  c+=env*Fe*(uCar>.5?1.:uWet);
  if(uClear>.0){float f=.04+.96*pow(1.-nv,5.);vec3 Rc=reflect(-V,N);vec3 e2=Rc.y>-.02?skyFull(Rc):uGnd*.5;c+=e2*f*uClear+uSunCol*pow(nh,600.)*uClear*sh*2.;}}
 if(uHead>.0){vec3 d=vPos-uHeadP;float l=length(d);vec3 dn=d/l;float cone=smoothstep(.82,.97,dot(dn,uHeadD));
  c+=diff*vec3(1.,.93,.8)*cone*uHead*max(dot(N,-dn),.08)*(60./(20.+l*l*.12))*(1.-smoothstep(50.,90.,l));}
 if(uNight>.5){for(int i=0;i<6;i++){vec3 d=uLamp[i].xyz-vPos;float l2=dot(d,d);c+=diff*vec3(1.,.6,.25)*uLamp[i].w*max(dot(N,d*inversesqrt(l2)),0.)*(110./(12.+l2))*(1.-smoothstep(200.,500.,l2));}}
 if(uGlow.w>.0&&uCar<.5){vec3 d=vPos-uGlowP;c+=uGlow.rgb*uGlow.w*exp(-dot(d.xz,d.xz)*.28)*step(vPos.y,.6);}
 if((uHas&4)!=0){c+=texture(uEmisT,uNrmEmisUv.y>.5?vUv2:vUv).rgb*uEmis;} else if(uTint<.5) c+=uEmis*base.rgb;
 float dist=length(vPos-uCam);float fg=1.-exp(-pow(dist*uFog,1.6));
 vec3 dir=-V;dir.y=max(dir.y,0.);c=mix(c,skyBase(normalize(dir)),fg);
 float al=base.a;if(uCar>.5&&al<.99){al=clamp(al+.25+.75*pow(1.-nv,3.),0.,.95);}
 o=vec4(tone(c),al);}`;

const SKYVS = `#version 300 es
out vec2 v; void main(){v=vec2((gl_VertexID<<1&2),gl_VertexID&2)*2.-1.;gl_Position=vec4(v,.9999,1);}`;
const SKYFS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform mat4 uInv; uniform vec3 uCam; uniform float uExpo;
${SKY}${TONE}
void main(){vec4 p=uInv*vec4(v,1,1);vec3 d=normalize(p.xyz/p.w-uCam);o=vec4(tone(skyFull(d)),1);}`;

const PVS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aCol; uniform mat4 uVP; out vec2 v; out vec4 c;
void main(){v=aUv;c=aCol;gl_Position=uVP*vec4(aPos,1);}`;
const PFS = `#version 300 es
precision highp float; in vec2 v; in vec4 c; out vec4 o; uniform float uFlat;
void main(){float a=uFlat>.5?smoothstep(1.,.55,abs(v.x)):smoothstep(1.,.1,length(v));o=vec4(c.rgb,c.a*a);}`;
const DVS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=2) in vec2 aUv; layout(location=4) in vec4 aInst; layout(location=5) in float aRot;
uniform mat4 uVP,uModel; uniform float uInst; out vec2 v;
void main(){vec3 p=aPos;if(uInst>.5){float c=cos(aRot),s=sin(aRot);p=mat3(c,0,-s,0,1,0,s,0,c)*(p*aInst.w)+aInst.xyz;}v=aUv;gl_Position=uVP*uModel*vec4(p,1);}`;
const DFS = `#version 300 es
precision highp float; in vec2 v; uniform sampler2D uTex; uniform float uCut; out vec4 o;
void main(){if(uCut>0.&&texture(uTex,v).a<uCut)discard;o=vec4(1);}`;

/* ---------- matrices (column major) ---------- */
const M = {
  ident: () => new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]),
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3]; return o; },
  trans(x, y, z) { const m = M.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
  rotY(a) { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
  rotX(a) { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
  rotZ(a) { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; },
  ortho(s, n, f) { const m = M.ident(); m[0] = 1 / s; m[5] = 1 / s; m[10] = -2 / (f - n); m[14] = -(f + n) / (f - n); return m; },
  look(e, t) { let zx = e[0]-t[0], zy = e[1]-t[1], zz = e[2]-t[2]; let l = Math.hypot(zx,zy,zz); zx/=l; zy/=l; zz/=l;
    let xx = zz, xz = -zx; l = Math.hypot(xx, xz) || 1; xx/=l; xz/=l; const yx = zy*xz, yy = zz*xx - zx*xz, yz = -zy*xx;
    return new Float32Array([xx,yx,zx,0, 0,yy,zy,0, xz,yz,zz,0, -(xx*e[0]+xz*e[2]), -(yx*e[0]+yy*e[1]+yz*e[2]), -(zx*e[0]+zy*e[1]+zz*e[2]), 1]); },
  invert(a) { const o = new Float32Array(16), [a00,a01,a02,a03,a10,a11,a12,a13,a20,a21,a22,a23,a30,a31,a32,a33] = a;
    const b00=a00*a11-a01*a10,b01=a00*a12-a02*a10,b02=a00*a13-a03*a10,b03=a01*a12-a02*a11,b04=a01*a13-a03*a11,b05=a02*a13-a03*a12,
      b06=a20*a31-a21*a30,b07=a20*a32-a22*a30,b08=a20*a33-a23*a30,b09=a21*a32-a22*a31,b10=a21*a33-a23*a31,b11=a22*a33-a23*a32;
    const d = 1 / (b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06);
    o.set([(a11*b11-a12*b10+a13*b09)*d,(a02*b10-a01*b11-a03*b09)*d,(a31*b05-a32*b04+a33*b03)*d,(a22*b04-a21*b05-a23*b03)*d,
      (a12*b08-a10*b11-a13*b07)*d,(a00*b11-a02*b08+a03*b07)*d,(a32*b02-a30*b05-a33*b01)*d,(a20*b05-a22*b02+a23*b01)*d,
      (a10*b10-a11*b08+a13*b06)*d,(a01*b08-a00*b10-a03*b06)*d,(a30*b04-a31*b02+a33*b00)*d,(a21*b02-a20*b04-a23*b00)*d,
      (a11*b07-a10*b09-a12*b06)*d,(a00*b09-a01*b07+a02*b06)*d,(a31*b01-a30*b03-a32*b00)*d,(a20*b03-a21*b01+a22*b00)*d]); return o; }
};

function Renderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 desteklenmiyor');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  function prog(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  }
  const main = prog(VS, FS), sky = prog(SKYVS, SKYFS), part = prog(PVS, PFS), depth = prog(DVS, DFS);

  function texture(src, srgb = true, repeat = true) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  }
  const white = texture(new ImageData(new Uint8ClampedArray([255,255,255,255]), 1, 1));

  /* mesh from interleaved floats: pos3 nrm3 uv2 [uv2b 2] */
  function mesh(verts, idx, stride = 8, inst) {
    const packed = verts instanceof Uint8Array;
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const bufs = [];
    const vb = gl.createBuffer(); bufs.push(vb); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const at = (loc, n, off) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, off * 4); };
    if (packed) {
      for (const [l, n, t, norm, off] of [[0, 3, gl.FLOAT, false, 0], [1, 4, gl.BYTE, true, 12], [2, 2, gl.HALF_FLOAT, false, 16], [3, 2, gl.HALF_FLOAT, false, 20]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, norm, 24, off); }
    } else { at(0, 3, 0); at(1, 3, 3); at(2, 2, 6); }
    const ib = gl.createBuffer(); bufs.push(ib); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    let ni = 0;
    if (inst) {
      const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(4, 1);
      gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(5, 1);
      ni = inst.length / 5;
    }
    gl.bindVertexArray(null);
    return { vao, n: idx.length, type: idx instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, inst: ni,
      free() { gl.deleteVertexArray(vao); bufs.forEach(b => gl.deleteBuffer(b)); } };
  }

  let shadow = null;
  function setShadow(size) {
    if (shadow) { gl.deleteFramebuffer(shadow.fb); gl.deleteTexture(shadow.t); }
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size || 1, size || 1);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    shadow = { t, fb, size };
  }
  setShadow(1024);

  /* dynamic quads for smoke, sparks, skid marks: pos3 uv2 rgba4 */
  const dyn = gl.createVertexArray(), dynB = gl.createBuffer(); gl.bindVertexArray(dyn); gl.bindBuffer(gl.ARRAY_BUFFER, dynB);
  [[0,3,0],[1,2,3],[2,4,5]].forEach(([l,n,o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 36, o*4); });
  gl.bindVertexArray(null);

  const set = (u, v) => { if (u == null) return; if (typeof v === 'number') gl.uniform1f(u, v); else if (v.length === 2) gl.uniform2fv(u, v); else if (v.length === 3) gl.uniform3fv(u, v); else if (v.length === 4) gl.uniform4fv(u, v); else gl.uniformMatrix4fv(u, false, v); };

  function frame(f) {
    const env = f.env, W = canvas.width, H = canvas.height;
    /* shadow pass */
    const S = 34, sd = env.uSunDir, c = f.shadowCenter;
    const lv = M.look([c[0] + sd[0] * 80, c[1] + sd[1] * 80, c[2] + sd[2] * 80], c);
    const sm = M.mul(M.ortho(S, 1, 170), lv);
    if (shadow.size) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fb); gl.viewport(0, 0, shadow.size, shadow.size);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
      gl.useProgram(depth.p); set(depth.u.uVP, sm); gl.uniform1i(depth.u.uTex, 0);
      for (const d of f.draws) {
        if (d.noShadow || d.blend) continue;
        set(depth.u.uModel, d.model); set(depth.u.uInst, d.mesh.inst ? 1 : 0); set(depth.u.uCut, d.cut || 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, d.tex || white);
        gl.bindVertexArray(d.mesh.vao);
        if (d.mesh.inst) gl.drawElementsInstanced(gl.TRIANGLES, d.mesh.n, d.mesh.type, 0, d.mesh.inst); else gl.drawElements(gl.TRIANGLES, d.mesh.n, d.mesh.type, 0);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    const vp = M.mul(f.proj, f.view);
    /* opaque */
    gl.useProgram(main.p); const u = main.u;
    gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uNrmT, 1); gl.uniform1i(u.uEmisT, 2); gl.uniform1i(u.uMrT, 3); gl.uniform1i(u.uShadow, 4);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, shadow.t);
    for (const k in env) set(u[k], env[k]);
    set(u.uVP, vp); set(u.uShadowM, sm); set(u.uCam, f.cam); set(u.uShadowOn, shadow.size ? 1 : 0);
    if (f.terrain) { gl.uniform3fv(u.uPal, f.terrain.pal); set(u.uSea, f.terrain.sea); set(u.uOrigin, f.terrain.origin); }
    gl.uniform4fv(u.uLamp, f.lamps); set(u.uHead, f.head); set(u.uHeadP, f.headP); set(u.uHeadD, f.headD); set(u.uGlow, f.glow); set(u.uGlowP, f.glowP);
    const draw = d => {
      /* flat ground layers get a depth priority, so they never flicker through the terrain at a distance */
      if (d.lay) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0, -d.lay * 6) /* no slope factor: it pulled the ground over wheels at low viewing angles */; } else gl.disable(gl.POLYGON_OFFSET_FILL);
      set(u.uModel, d.model); set(u.uInst, d.mesh.inst ? 1 : 0);
      set(u.uColor, d.color || [1,1,1,1]); set(u.uMetal, d.metal || 0); set(u.uRough, d.rough == null ? 0.9 : d.rough);
      set(u.uEmis, d.emis || [0,0,0]); set(u.uCut, d.cut || 0); set(u.uCar, d.car ? 1 : 0); set(u.uClear, d.clear || 0); set(u.uTint, d.tint ? 1 : 0); set(u.uWet, d.wet || 0); set(u.uFoliage, d.foliage ? 1 : 0);
      set(u.uUvOff, d.uvOff || [0,0]); set(u.uTerr, d.terrain ? 1 : 0); set(u.uNrmEmisUv, d.uvSel || [0,0]);
      gl.uniform1i(u.uHas, (d.tex ? 1 : 0) | (d.nrm ? 2 : 0) | (d.emisTex ? 4 : 0) | (d.mr ? 8 : 0));
      [d.tex, d.nrm, d.emisTex, d.mr].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t || white); });
      gl.bindVertexArray(d.mesh.vao);
      if (d.mesh.inst) gl.drawElementsInstanced(gl.TRIANGLES, d.mesh.n, d.mesh.type, 0, d.mesh.inst); else gl.drawElements(gl.TRIANGLES, d.mesh.n, d.mesh.type, 0);
    };
    gl.disable(gl.BLEND);
    for (const d of f.draws) if (!d.blend && !d.lay) draw(d);
    /* flat ground layers come last, in a fixed order and without writing depth: a later layer always covers
       an earlier one, however weak the phone's depth precision is, while cars, planes and buildings stay on top */
    gl.depthMask(false);
    for (const d of f.draws.filter(x => x.lay && !x.blend).sort((a, b) => a.lay - b.lay)) draw(d);
    gl.depthMask(true);
    /* sky behind everything */
    gl.useProgram(sky.p); for (const k in env) set(sky.u[k], env[k]);
    set(sky.u.uInv, M.invert(vp)); set(sky.u.uCam, f.cam); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
    /* transparent: skid marks, glass, particles */
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    const quads = (data, flat, add) => {
      if (!data || !data.length) return;
      gl.useProgram(part.p); set(part.u.uVP, vp); set(part.u.uFlat, flat); gl.blendFunc(gl.SRC_ALPHA, add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(dyn); gl.bindBuffer(gl.ARRAY_BUFFER, dynB); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, data.length / 9);
    };
    quads(f.skids, 1, false);
    gl.useProgram(main.p); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const d of f.draws) if (d.blend) draw(d);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    quads(f.smoke, 0, false); quads(f.sparks, 0, true);
    gl.depthMask(true); gl.bindVertexArray(null);
  }
  return { gl, texture, mesh, frame, setShadow, white };
}
G.GFX = { Renderer, M };
})(window);
