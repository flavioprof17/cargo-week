// Moto ondoso: spettro JONSWAP (vento e fetch reali) trasformato in superficie con una FFT sulla scheda grafica.
// Tre scale sovrapposte: onde lunghe, onde corte, increspature.
import * as THREE from 'three';

const G = 9.81, VENTO = 6.2, FETCH = 60000, DIR = -.62, LAMBDA = 1.05;
export const LATI = [181, 43.7, 9.3];
const TAGLI_K = [0, .86, 4.1, 1e9];

function spettro(kx, kz) { // energia per unità di k²
  const k = Math.hypot(kx, kz); if (k < 1e-5) return 0;
  const w = Math.sqrt(G * k), wp = 22 * Math.pow(G * G / (VENTO * FETCH), 1 / 3), a = .076 * Math.pow(VENTO * VENTO / (FETCH * G), .22);
  const s = w <= wp ? .07 : .09, r = Math.exp(-((w - wp) ** 2) / (2 * s * s * wp * wp));
  const S = a * G * G / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(3.3, r);
  // le onde lunghe seguono il vento, quelle corte si aprono a ventaglio
  const n = Math.max(1.2, 9 * Math.pow(w / wp, w > wp ? -1.4 : 4)), t = Math.atan2(kz, kx) - DIR, c = Math.abs(Math.cos(t / 2)) ** (2 * n);
  const norma = 1 / (2 * Math.sqrt(Math.PI)) * Math.exp(lg(n + 1) - lg(n + .5));
  return S * c * norma * (.5 * Math.sqrt(G / k)) / k * Math.exp(-((k / 160) ** 2));
}
function lg(x) { const c = [76.18009173, -86.50532033, 24.01409822, -1.231739516, .00120858003, -.00000536382]; let y = x, s = 1.000000000190015; const t = x + 5.5 - (x + .5) * Math.log(x + 5.5); for (const v of c) s += v / ++y; return -t + Math.log(2.50662827465 * s / x); }

export function creaOceano(renderer, N) {
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) throw new Error('texture in virgola mobile non disponibili');
  const tipo = N > 128 && renderer.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
  let sm = 20261229; const caso = () => { sm = (sm + 0x6D2B79F5) | 0; let t = Math.imul(sm ^ (sm >>> 15), 1 | sm); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - caso())) * Math.cos(6.2831853 * caso());

  const W = N * 3, h0 = new Float32Array(W * N * 2), dati = new Float32Array(W * N * 4), sigmaJ = [];
  let varianza = 0;
  LATI.forEach((L, c) => {
    const dk = 2 * Math.PI / L; let sj = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const kx = (i < N / 2 ? i : i - N) * dk, kz = (j < N / 2 ? j : j - N) * dk, k = Math.hypot(kx, kz), q = (j * W + c * N + i) * 2, a = gauss(), b = gauss();
      if (k < TAGLI_K[c] || k >= TAGLI_K[c + 1] || i === N / 2 || j === N / 2) continue;
      const E = spettro(kx, kz) * dk * dk, m = Math.sqrt(E / 2) / Math.SQRT2; varianza += E; sj += E * k * k;
      h0[q] = a * m; h0[q + 1] = b * m;
    }
    sigmaJ.push(LAMBDA * Math.sqrt(sj));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const q = (j * W + c * N + i), o = ((N - j) % N) * W + c * N + (N - i) % N;
      dati.set([h0[q * 2], h0[q * 2 + 1], h0[o * 2], -h0[o * 2 + 1]], q * 4);
    }
  });
  const tH0 = new THREE.DataTexture(dati, W, N, THREE.RGBAFormat, THREE.FloatType); tH0.needsUpdate = true;

  const near = { count: 2, type: tipo, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
  const ping = [new THREE.WebGLRenderTarget(W, N, near), new THREE.WebGLRenderTarget(W, N, near)];
  const finale = LATI.map(() => [0, 1].map(() => { const t = new THREE.WebGLRenderTarget(N, N, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    // pendenze: filtro moderato, il resto diventa rugosità; spostamento e schiuma non ne hanno bisogno
    t.textures[1].anisotropy = 4; t.textures[0].anisotropy = 1; return t; }));

  const VS = 'void main(){gl_Position=vec4(position.xy,0.,1.);}';
  const testa = `precision highp float;precision highp sampler2D;layout(location=0) out vec4 A;layout(location=1) out vec4 B;const int N=${N};`;
  const mat = (fs, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: testa + fs, uniforms, depthTest: false, depthWrite: false });
  const evolvi = mat(/* glsl */`uniform sampler2D uH;uniform float uT;uniform vec3 uL;
    vec2 im(vec2 a){return vec2(-a.y,a.x);}
    void main(){ivec2 p=ivec2(gl_FragCoord.xy);int c=p.x/N;ivec2 q=ivec2(p.x-c*N,p.y);
      vec2 n=vec2(q)-float(N)*step(float(N)*.5,vec2(q));vec2 k=n*6.28318530718/uL[c];float K=max(length(k),1e-5);
      vec4 h=texelFetch(uH,p,0);float w=sqrt(9.81*K)*uT;vec2 e=vec2(cos(w),-sin(w));
      vec2 H=vec2(h.x*e.x-h.y*e.y,h.x*e.y+h.y*e.x)+vec2(h.z*e.x+h.w*e.y,h.w*e.x-h.z*e.y);vec2 iH=im(H);
      vec2 dx=iH*k.x/K,dz=iH*k.y/K,sx=iH*k.x,sz=iH*k.y,dxx=-H*k.x*k.x/K,dzz=-H*k.y*k.y/K,dxz=-H*k.x*k.y/K;
      A=vec4(dx+im(dz),H+im(dxz));B=vec4(sx+im(sz),dxx+im(dzz));}`, { uH: { value: tH0 }, uT: { value: 0 }, uL: { value: new THREE.Vector3(...LATI) } });
  const fft = mat(/* glsl */`uniform sampler2D a,b;uniform int uS,uR;uniform bool uX;
    vec4 mul(vec2 w,vec4 v){return vec4(w.x*v.x-w.y*v.y,w.x*v.y+w.y*v.x,w.x*v.z-w.y*v.w,w.x*v.w+w.y*v.z);}
    void main(){ivec2 p=ivec2(gl_FragCoord.xy);int c=p.x/N,i=uX?p.x-c*N:p.y,h=uS/uR,e=(i/uS)*h+i%h;
      ivec2 P=uX?ivec2(c*N+e,p.y):ivec2(p.x,e),D=uX?ivec2(N/uR,0):ivec2(0,N/uR);
      A=texelFetch(a,P,0);B=texelFetch(b,P,0);
      for(int m=1;m<uR;m++){P+=D;float t=6.28318530718*float((m*(i%uS))%uS)/float(uS);vec2 w=vec2(cos(t),sin(t));
        A+=mul(w,texelFetch(a,P,0));B+=mul(w,texelFetch(b,P,0));}}`, { a: { value: null }, b: { value: null }, uS: { value: 2 }, uR: { value: 4 }, uX: { value: true } });
  const comp = mat(/* glsl */`uniform sampler2D a,b,uPrima;uniform int uC;uniform float uSj,uDt;
    void main(){ivec2 p=ivec2(gl_FragCoord.xy),q=p+ivec2(uC*N,0);vec4 u=texelFetch(a,q,0),v=texelFetch(b,q,0);const float l=${LAMBDA.toFixed(3)};
      float J=(1.+l*v.z)*(1.+l*v.w)-l*l*u.w*u.w;
      float nuova=smoothstep(1.-uSj*2.35,1.-uSj*3.5,J),f=max(texelFetch(uPrima,p,0).w*exp(-uDt*.42),nuova);
      vec2 s=v.xy/max(vec2(1.)+l*v.zw,vec2(.35));
      A=vec4(l*u.x,u.z,l*u.y,f);B=vec4(s,dot(s,s),J);}`, { a: { value: null }, b: { value: null }, uPrima: { value: null }, uC: { value: 0 }, uSj: { value: 1 }, uDt: { value: 0 } });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), evolvi), scena = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; scena.add(quad);
  const passa = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(scena, cam); };
  let lato = 0;
  const uscita = { spost: [null, null, null], pend: [null, null, null] };
  return {
    N, uscita, altezzaSignificativa: 4 * Math.sqrt(varianza),
    passo(t, dt) {
      evolvi.uniforms.uT.value = t; passa(evolvi, ping[0]); let da = 0;
      for (const x of [true, false]) for (let s = 1; s < N;) {
        const radice = s === 1 && Math.log2(N) % 2 ? 2 : 4; s *= radice; fft.uniforms.uR.value = radice; // a gruppi di 4: metà dei passaggi
       
        fft.uniforms.a.value = ping[da].textures[0]; fft.uniforms.b.value = ping[da].textures[1]; fft.uniforms.uS.value = s; fft.uniforms.uX.value = x; da ^= 1; passa(fft, ping[da]);
      }
      const nuovo = lato ^ 1; comp.uniforms.a.value = ping[da].textures[0]; comp.uniforms.b.value = ping[da].textures[1]; comp.uniforms.uDt.value = dt;
      finale.forEach((f, c) => { comp.uniforms.uPrima.value = f[lato].textures[0]; comp.uniforms.uC.value = c; comp.uniforms.uSj.value = sigmaJ[c]; passa(comp, f[nuovo]); uscita.spost[c] = f[nuovo].textures[0]; uscita.pend[c] = f[nuovo].textures[1]; });
      lato = nuovo; renderer.setRenderTarget(null);
    },
  };
}

// Trama della schiuma: una rete di bolle a tre grandezze, ripetibile.
export function tramaSchiuma(n = 512) {
  let s = 77; const caso = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const rete = (g) => { const P = Array.from({ length: g * g }, () => [caso(), caso()]);
    return (x, y) => { const X = x * g, Y = y * g, i = X | 0, j = Y | 0; let a = 9, b = 9; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const p = P[((j + v + g) % g) * g + (i + u + g) % g], d = Math.hypot(i + u + p[0] - X, j + v + p[1] - Y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.max(0, 1 - (b - a) * 2.6); }; };
  const r = [rete(9), rete(23), rete(58)], m = rete(5), d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, f = r[0](u, v) * .42 + r[1](u, v) * .35 + r[2](u, v) * .23; d.set([f * 255, m(u, v) * 255, r[2](u, v) * 255, 255], (y * n + x) * 4); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
