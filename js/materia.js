// Vernice navale invecchiata: sporco, ruggine, colature e lamiere calcolati nello shader,
// in coordinate dell'oggetto. Così il dettaglio resta nitido anche da vicino.
import * as THREE from 'three';

function rumore(n = 512) {
  let s = 91; const caso = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const reticolo = (p) => Float32Array.from({ length: p * p }, caso);
  const strato = (out, p, amp) => {
    const r = reticolo(p), f = p / n;
    for (let y = 0; y < n; y++) {
      const v = y * f, j = v | 0, b = v - j, sb = b * b * (3 - 2 * b), j1 = (j + 1) % p;
      for (let x = 0; x < n; x++) {
        const u = x * f, i = u | 0, a = u - i, sa = a * a * (3 - 2 * a), i1 = (i + 1) % p;
        const t = r[j * p + i] * (1 - sa) + r[j * p + i1] * sa, q = r[j1 * p + i] * (1 - sa) + r[j1 * p + i1] * sa;
        out[y * n + x] += amp * (t * (1 - sb) + q * sb);
      }
    }
  };
  const canale = (freq, dec) => {
    const o = new Float32Array(n * n); let a = 1;
    for (const p of freq) { strato(o, p, a); a *= dec; }
    let lo = Infinity, hi = -Infinity; for (const v of o) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return o.map((v) => (v - lo) / (hi - lo));
  };
  const R = canale([4, 8, 16, 32, 64, 128], .55), G = canale([32, 64, 128, 256], .7), B = canale([8, 16, 32, 64, 128, 256], .62), A = canale([128, 256], .8);
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) d.set([R[i] * 255, G[i] * 255, B[i] * 255, A[i] * 255], i * 4);
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
let _r; export const texRumore = () => (_r ||= rumore());

export const acqua = { value: 0 }; // quota del mare nel sistema della nave

const TESTA = /* glsl */`
varying vec3 vOgg;varying vec3 vOggN;uniform sampler2D uRum;uniform vec4 uUso;uniform float uAcqua;uniform mat3 normalMatrix;
float gRug=0.,gBagn=0.,gH=0.,gScala=1.;`;

const COLORE = /* glsl */`
{ vec3 n=abs(vOggN),p=vOgg;
  vec2 q=n.y>.62?p.xz:(n.x>.62?p.zy+3.1:p.xy);
  float vert=1.-smoothstep(.5,.7,n.y);
  vec4 a=texture2D(uRum,q*.021),b=texture2D(uRum,q*.13+.37),c=texture2D(uRum,q*.9+.11);
  float col1=texture2D(uRum,vec2(q.x*.21,q.y*.012+.2)).b,col2=texture2D(uRum,vec2(q.x*.9+.4,q.y*.03)).b;
  #ifdef SCAFO
    float y=p.y,aa=fwidth(y)+.004;
    float bordoR=1.02+.012*(b.g-.5);
    vec3 topo=vec3(.018,.078,.098)*(.86+.34*a.r);
    vec3 anti=mix(vec3(.24,.040,.026),vec3(.33,.075,.048),b.r)*(.75+.4*a.b);
    diffuseColor.rgb=mix(anti,topo,smoothstep(bordoR-aa,bordoR+aa,y));
    float riga=smoothstep(1.02,1.02+aa,y)*(1.-smoothstep(1.13,1.13+aa,y));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.61,.56),riga*(.55+.45*step(.36,b.g)));
    // vernice sbiadita dal sole e ritoccata a rullo
    float ritocco=smoothstep(.60,.61,texture2D(uRum,floor(p.xy*vec2(.42,.9))*.137+.05).r)*step(1.2,y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.092,.112),ritocco*.5);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.17,.18),smoothstep(.45,.95,a.b)*.22*step(1.1,y));
    // saldature fra le lamiere
    float cx=abs(fract(p.x/5.5+.5)-.5)*5.5,sy=min(abs(y-2.05),abs(y+.4)),sal=1.-smoothstep(.0,.035+aa*.5,min(cx,sy));
    diffuseColor.rgb*=1.-.22*sal;
    // alghe e sale vicino all'acqua
    float limo=smoothstep(uAcqua+.75,uAcqua-.1,y+(b.r-.5)*.5);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.040,.018),limo*.62);
    float sale=smoothstep(.0,.25,y-uAcqua-.35)*smoothstep(1.3,.4,y-uAcqua)*smoothstep(.42,.75,col2);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.42,.38),sale*.20);
    // colature dagli ombrinali
    float k=floor(p.x/2.3),r0=texture2D(uRum,vec2(k*.173,.31)).a,xo=(k+.25+.5*r0)*2.3;
    float largo=.05+.13*r0+max(0.,3.4-y)*.035,cola=smoothstep(largo,largo*.2,abs(p.x-xo+(b.g-.5)*.10))*smoothstep(3.5,3.3,y)*smoothstep(3.4-3.2*r0,3.3,y)*step(p.x,27.);
    gRug=cola*(.35+.65*c.g)*.85;
    // graffi di banchina, lunghi e orizzontali
    float gra=texture2D(uRum,vec2(p.x*.018,y*.85)).a*texture2D(uRum,vec2(p.x*.05+.3,y*.02)).r;
    float gm=smoothstep(.40,.60,gra)*smoothstep(1.2,1.7,y)*smoothstep(3.3,2.7,y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.17,.17),gm*.55);gRug=max(gRug,gm*smoothstep(.5,.8,c.b)*.8);
    gRug=max(gRug,smoothstep(.67,.80,b.b*.62+c.g*.38+sal*.10)*.9);
    gBagn=smoothstep(uAcqua+.42,uAcqua+.12,y+(b.r-.5)*.35);
    diffuseColor.rgb*=1.-.45*gBagn;
    gH=sal*.02;
  #else
    float s=uUso.x,ru=uUso.y,co=uUso.z;
    diffuseColor.rgb*=mix(1.,.62+.62*a.r,s);
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.55,.46),s*smoothstep(.45,.85,b.r)*.6);
    float lum=dot(diffuseColor.rgb,vec3(.3,.6,.1));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lum*1.15+.02),s*smoothstep(.5,.9,a.b)*.22);
    float cl=smoothstep(.56,.86,col1*.55+col2*.5)*vert;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.60,.47,.36),cl*co);
    gRug=smoothstep(.80-.32*ru,.90-.26*ru,b.b*.5+c.g*.32+a.r*.18)*step(.001,ru);
    gRug=max(gRug,cl*co*smoothstep(.45,.8,c.b)*.45*step(.001,ru));
    float pest=(1.-vert)*uUso.w;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.095,.085),pest*smoothstep(.42,.72,b.r*.6+a.b*.4)*.6);
  #endif
  vec3 rug=mix(vec3(.105,.036,.013),vec3(.30,.125,.045),c.b);
  diffuseColor.rgb=mix(diffuseColor.rgb,rug,clamp(gRug,0.,1.));
  gH+=c.g*.0035+gRug*(c.a-.3)*.014;
}`;
const RUV = /* glsl */`
{ vec2 q=abs(vOggN.y)>.62?vOgg.xz:(abs(vOggN.x)>.62?vOgg.zy:vOgg.xy);
  float m=texture2D(uRum,q*.13+.37).g;roughnessFactor=clamp(roughnessFactor+(m-.5)*.42,.08,1.);
  roughnessFactor=mix(roughnessFactor,.92,gRug);roughnessFactor=mix(roughnessFactor,.12,gBagn); }`;
const NORM = /* glsl */`
{ float dist=length(vViewPosition),f=1./(1.+dist*.012);
  #ifdef SCAFO
    // lamiera che cede fra una costola e l'altra
    float v=.35+1.1*texture2D(uRum,vOgg.xy*.035).r;
    vec3 on=vec3(.030*sin(vOgg.x*8.38)*v,.022*sin(vOgg.y*2.62*2.)*v,0.);
    on+=vec3(texture2D(uRum,vOgg.xy*.05).r-.5,texture2D(uRum,vOgg.xy*.05+.5).r-.5,0.)*.07;
    normal=normalize(normal+normalMatrix*on);
  #elif defined(PIATTO)
    vec2 q=abs(vOggN.x)>.62?vOgg.zy:vOgg.xy;
    if(abs(vOggN.y)<.6){vec3 t=abs(vOggN.x)>.62?vec3(0.,0.,1.):vec3(1.,0.,0.);
      normal=normalize(normal+normalMatrix*(t*.016*sin(q.x*9.)*(.4+texture2D(uRum,q*.05).r)));}
  #endif
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),r1=cross(dy,normal),r2=cross(normal,dx);
  float det=dot(dx,r1)*faceDirection;vec3 g=sign(det)*(dFdx(gH)*r1+dFdy(gH)*r2)*f;
  normal=normalize(abs(det)*normal-g); }`;

// uso: [sporco, ruggine, colature, calpestio] fra 0 e 1
export function vernice(colore, rough = .5, uso = [.6, .3, .5, 0], extra = {}) {
  const { scafo, piatto, ...par } = extra;
  const m = new THREE.MeshStandardMaterial({ color: colore, roughness: rough, metalness: 0, ...par });
  m.defines = { ...m.defines, ...(scafo ? { SCAFO: 1 } : {}), ...(piatto ? { PIATTO: 1 } : {}) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uRum: { value: texRumore() }, uUso: { value: new THREE.Vector4(...uso) }, uAcqua: acqua });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOgg;varying vec3 vOggN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOgg=position;vOggN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + TESTA)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + COLORE)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + RUV)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORM);
  };
  m.customProgramCacheKey = () => 'vernice' + (scafo ? 's' : '') + (piatto ? 'p' : '');
  return m;
}
