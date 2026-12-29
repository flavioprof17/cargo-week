// Cielo, luce e mare. Tutto calcolato, nessuna immagine esterna.
import * as THREE from 'three';
import { creaOceano, tramaSchiuma, LATI } from './oceano.js';
import { texRumore } from './materia.js';

// Il sole sta alla stessa altezza che ha nella fotografia del cielo; la foto viene ruotata per allinearlo.
const ALT_SOLE = 12.83 * Math.PI / 180, U_SOLE = .6372, AZ_SOLE = Math.atan2(.67, -.62);
export const SOLE = new THREE.Vector3(Math.cos(AZ_SOLE) * Math.cos(ALT_SOLE), Math.sin(ALT_SOLE), Math.sin(AZ_SOLE) * Math.cos(ALT_SOLE));

const CIELO = /* glsl */`
uniform vec3 uSole;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
vec3 cielo(vec3 d){
  float y=max(d.y,0.),s=max(dot(d,uSole),0.);
  vec3 orizz=mix(vec3(.55,.66,.76),vec3(1.0,.80,.58),pow(s,3.)*.75);
  vec3 c=mix(orizz,vec3(.085,.215,.46),1.-exp(-y*4.2));
  c=mix(c,vec3(.05,.13,.32),smoothstep(.35,1.,y));
  c+=vec3(1.,.72,.42)*(pow(s,9.)*.28+pow(s,90.)*.8);
  vec2 q=d.xz/(y+.13);
  float base=fbm(q*.85+3.7),cop=smoothstep(.47,.74,base+.10*fbm(q*4.));
  float luce=clamp((fbm(q*.85+3.7+uSole.xz*.16)-base)*-3.2+.55,0.,1.);
  vec3 nube=mix(vec3(.42,.48,.56),vec3(1.25,1.15,1.03),luce)+vec3(1.,.7,.4)*pow(s,5.)*.35;
  c=mix(c,nube,cop*.88*smoothstep(.015,.16,y));
  // banco di cumuli basso sull'orizzonte
  float az=atan(d.x,-d.z);vec2 w=vec2(az*5.5,y*17.);float cu=fbm(w+vec2(2.,0.))*.65+fbm(w*2.7+5.)*.35;
  float forma=smoothstep(.0,.17,cu-.36-abs(y-.075)*3.1);
  float ill=clamp((cu-(fbm(w+vec2(2.,0.)+vec2(uSole.x,.55)*.35)*.65+fbm(w*2.7+5.+vec2(uSole.x,.5)*.4)*.35))*3.4+.5,0.,1.);
  c=mix(c,mix(vec3(.47,.53,.61),vec3(1.28,1.12,.96),ill),forma*.85*smoothstep(.0,.03,y));
  float cirri=fbm(q*vec2(.5,2.6)+11.);
  c=mix(c,vec3(1.05,1.02,.98),smoothstep(.55,.85,cirri)*.35*smoothstep(.1,.3,y));
  // costa lontana
  float a=atan(d.x,-d.z);
  for(int i=0;i<3;i++){float k=float(i);
    float m=(.052-.013*k)*smoothstep(1.5-.25*k,.2,abs(a+.35-.45*k))*(.35+.9*fbm(vec2(a*(4.+3.*k)+k*9.,k)));
    c=mix(c,mix(vec3(.40,.50,.60),vec3(.20,.29,.35),k*.5),smoothstep(m+.0012,m-.0012,d.y)*step(.0005,m)*.82);}
  c=mix(c,orizz*.93,exp(-y*160.)*.45);
  return c;
}`;

export function creaCielo(renderer, lato) {
  const rt = new THREE.WebGLCubeRenderTarget(lato, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const s = new THREE.Scene();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uSole: { value: SOLE } },
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vD;${CIELO}void main(){vec3 d=normalize(vD);
      vec3 c=cielo(vec3(d.x,abs(d.y),d.z)); if(d.y<0.)c=mix(c,vec3(.05,.10,.12),smoothstep(0.,-.06,d.y)); gl_FragColor=vec4(c,1.);}`,
  });
  s.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), m));
  const cam = new THREE.CubeCamera(0.1, 100, rt);
  cam.update(renderer, s);
  return rt.texture;
}

// ---------- Cielo fotografico
// La foto dà il dettaglio, "luce.png" dà l'intensità vera: insieme ricostruiscono un cielo luminoso.
const FOTO = /* glsl */`
uniform sampler2D uFoto,uLuce;uniform float uGiro,uLod;
vec3 cieloFoto(vec3 d){
  float u=atan(d.z,d.x)/6.2831853+uGiro,u1=fract(u),u2=fract(u+.5)-.5;u=fwidth(u1)<=fwidth(u2)+.01?u1:u2;
  vec2 p=vec2(u,clamp(asin(clamp(abs(d.y),0.,1.))/1.5707963,.0012,.998));
  vec3 f=texture2D(uFoto,p).rgb,m=textureLod(uFoto,p,uLod).rgb,l=texture2D(uLuce,p).rgb;l=l*l*8.;
  return f*clamp(l/max(m,vec3(.004)),0.,12.);
}`;
const immagine = (url, srgb) => new THREE.TextureLoader().loadAsync(url).then((t) => {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; else t.generateMipmaps = false, t.minFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
});
export async function caricaFoto() {
  const [foto, luce] = await Promise.all([immagine('cielo/cielo-grande.webp', true), immagine('cielo/luce.png', false)]);
  return { foto, luce, lod: 4 };
}
export function creaCieloFoto(renderer, { foto, luce, lod }) {
  const uniforms = { uFoto: { value: foto }, uLuce: { value: luce }, uGiro: { value: U_SOLE - AZ_SOLE / (2 * Math.PI) }, uLod: { value: lod } };
  const mat = (fine) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms,
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vD;${FOTO}void main(){vec3 d=normalize(vD),c=cieloFoto(d);${fine}}` });
  const rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat('if(d.y<0.)c=mix(c,vec3(.03,.075,.10),smoothstep(0.,-.08,d.y));gl_FragColor=vec4(min(c,vec3(6.)),1.);')));
  new THREE.CubeCamera(.1, 100, rt).update(renderer, s);
  const volta = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 32), mat('gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'));
  volta.renderOrder = -10; volta.frustumCulled = false;
  return { cubo: rt.texture, volta };
}

// Dondolio lento di nave e chiatta: direzione, ampiezza, lunghezza
const ONDE = [[-10, .20, 46], [25, .13, 27], [-48, .085, 17], [62, .055, 10.5], [8, .04, 6.7], [-75, .024, 4.3]]
  .map(([g, a, l]) => { const r = (g - 60) * Math.PI / 180, k = 2 * Math.PI / l; return new THREE.Vector4(Math.cos(r) * k, Math.sin(r) * k, a, Math.sqrt(9.81 * k)); });

export function altezza(x, z, t) {
  let y = 0;
  for (const o of ONDE) y += o.z * Math.sin(o.x * x + o.y * z - o.w * t);
  return y;
}

function griglia(giri, spicchi) {
  // Oltre 1500 m l'acqua è piatta e bastano pochi anelli. La griglia è divisa in spicchi: si disegnano solo quelli inquadrati.
  const p = [0, 0, 0], raggi = [];
  for (let i = 1; i <= giri; i++) { const r = 55 * i / giri + 6500 * Math.pow(i / giri, 6); if (r > 1600) break; raggi.push(r); }
  raggi.push(2100, 3000, 4500, 6555); giri = raggi.length;
  for (let i = 1; i <= giri; i++) {
    const r = raggi[i - 1];
    for (let j = 0; j < spicchi; j++) { const a = (j + (i % 2) * .5) / spicchi * Math.PI * 2; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  }
  const punti = new THREE.Float32BufferAttribute(p, 3), PARTI = 20, passo = spicchi / PARTI, v = new THREE.Vector3();
  const fasce = [0, raggi.findIndex((r) => r > 45), raggi.findIndex((r) => r > 260), giri - 1], pezzi = [];
  for (let f = 0; f < 3; f++) for (let q = 0; q < PARTI; q++) {
    const ix = [], scatola = new THREE.Box3();
    for (let j = q * passo; j < (q + 1) * passo; j++) {
      if (!f) ix.push(0, 1 + (j + 1) % spicchi, 1 + j);
      for (let i = fasce[f]; i < fasce[f + 1]; i++) {
        const a = 1 + i * spicchi + j, b = 1 + i * spicchi + (j + 1) % spicchi, c = a + spicchi, d = b + spicchi;
        ix.push(a, b, c, b, d, c);
      }
    }
    for (const k of ix) scatola.expandByPoint(v.fromBufferAttribute(punti, k));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', punti); g.setIndex(ix);
    g.boundingSphere = scatola.expandByScalar(3).getBoundingSphere(new THREE.Sphere()); // margine per il moto delle onde
    pezzi.push(g);
  }
  return pezzi;
}

export function creaMare(renderer, cielo) {
  const vuota = new THREE.DataTexture(new Uint8Array(4), 1, 1); vuota.needsUpdate = true;
  const u = {
    uT: { value: 0 }, uCielo: { value: cielo }, uSole: { value: SOLE }, uSpecchio: { value: vuota }, uHaSpecchio: { value: 0 }, uProj: { value: new THREE.Matrix4() },
    s0: { value: vuota }, s1: { value: vuota }, s2: { value: vuota }, p0: { value: vuota }, p1: { value: vuota }, p2: { value: vuota },
    uSchiuma: { value: tramaSchiuma() }, uRum: { value: texRumore() }, uCella: { value: .015 }, uTex: { value: .7 },
  };
  const L = LATI.map((v) => v.toFixed(3));
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */`
      uniform sampler2D s0,s1;uniform mat4 uProj;uniform float uCella,uTex;varying vec3 vP;varying vec2 vX;varying vec4 vS;
      void main(){vX=position.xz;float r=length(vX),c=max(r*uCella,.3);
        vec3 d=textureLod(s0,vX/${L[0]},max(0.,log2(c/uTex))).xyz+textureLod(s1,vX/${L[1]},max(0.,log2(c/(uTex*${(LATI[1] / LATI[0]).toFixed(4)})))).xyz*(1.-smoothstep(60.,160.,r));
        vec3 p=vec3(vX.x,0.,vX.y)+d*(1.-smoothstep(500.,1500.,r));
        vP=p;vS=uProj*vec4(p.x,0.,p.z,1.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: /* glsl */`
      uniform float uT,uHaSpecchio;uniform sampler2D s0,s1,s2,p0,p1,p2,uSpecchio,uSchiuma,uRum;uniform samplerCube uCielo;uniform vec3 uSole;
      varying vec3 vP;varying vec2 vX;varying vec4 vS;
      float linea(vec2 p){ // distanza dalla linea di galleggiamento
        if(p.x>34.6)return length(p-vec2(34.6,0.));
        float w=p.x>14.7?6.5*(1.-pow((p.x-14.7)/19.9,1.76)):p.x<-24.?6.5*(1.-.42*pow((-24.-p.x)/14.,2.)):6.5;
        return max((abs(p.y)-w)*.85,-38.-p.x);}
      float cassa(vec2 p,vec2 c,vec2 b){vec2 q=abs(p-c)-b;return length(max(q,0.))+min(max(q.x,q.y),0.);}
      float ombra(vec3 o,vec3 a,vec3 b){vec3 i=1./uSole,t0=(a-o)*i,t1=(b-o)*i,n=min(t0,t1),f=max(t0,t1);float e=max(max(n.x,n.y),n.z),x=min(min(f.x,f.y),f.z);return smoothstep(-.2,.9,x-max(e,0.));}
      void main(){
        vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;vec2 Vh=normalize(V.xz+1e-5);
        // raffiche: zone più lisce e zone più increspate
        float raf=texture2D(uRum,vX/530.+uT*vec2(-.0021,.0013)).r*.65+texture2D(uRum,vX/137.+uT*vec2(-.006,.004)).r*.35;
        float ar=mix(.42,1.22,smoothstep(.30,.68,raf)),am=mix(.8,1.08,smoothstep(.30,.68,raf));
        vec4 a=texture2D(p0,vX/${L[0]}),b=texture2D(p1,vX/${L[1]}),c=texture2D(p2,vX/${L[2]});
        vec2 s=a.xy+b.xy*am+c.xy*ar;
        // la pendenza che i pixel lontani non vedono diventa rugosità
        float var=max(a.z-dot(a.xy,a.xy),0.)+max(b.z-dot(b.xy,b.xy),0.)*am*am+max(c.z-dot(c.xy,c.xy),0.)*ar*ar+.0012*ar;
        float sg=sqrt(var);
        vec3 N=normalize(vec3(-s.x,1.,-s.y));
        // di taglio si vedono soprattutto le facce rivolte verso chi guarda
        vec3 Nv=normalize(N+vec3(Vh.x,0.,Vh.y)*sg*.85*(1.-smoothstep(0.,.5,V.y)));
        float nv=max(dot(Nv,V),.015);
        float F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
        vec3 R=reflect(-V,Nv);R.y=abs(R.y)+.004;R=normalize(R);
        vec3 rifl=textureLod(uCielo,R,clamp(log2(1.+260.*sg),0.,5.)).rgb;
        // riflesso della nave, allungato in verticale come sull'acqua vera
        if(uHaSpecchio>.5){vec2 uv=vS.xy/vS.w,dx=vec2(Vh.y,-Vh.x);float vicino=clamp(26./dist,.12,.8);
          uv+=vec2(dot(N.xz,dx)*.16,-dot(N.xz,Vh)*.42)*vicino;float sp=(.010+sg*.30)*vicino;vec4 q=vec4(0.);
          for(int i=0;i<6;i++){float k=(float(i)-2.5)/2.5;q+=texture2D(uSpecchio,clamp(uv+vec2(k*sp*.18*(mod(float(i),2.)*2.-1.),k*sp),.002,.998));}
          q/=6.;rifl=mix(rifl,q.rgb/max(q.a,.001),q.a);}
        vec3 S=uSole;
        float luce=1.-max(max(ombra(vP,vec3(-38.,-1.,-6.4),vec3(33.,4.,6.4)),ombra(vP,vec3(-36.,3.,-5.3),vec3(-24.,14.5,5.3))),ombra(vP,vec3(-15.,-1.,9.3),vec3(15.,1.1,17.9)));
        // colore dell'acqua: assorbimento in profondità e luce che attraversa le creste
        float alt=vP.y,cr=clamp(alt*.9+.38,0.,1.4);
        float contro=pow(max(dot(V.xz,-normalize(S.xz))*.5+.5,0.),3.);
        float fianco=clamp(.35+dot(s,Vh)*-1.6,0.,1.);
        float sbieco=dot(N,S)-S.y;
        vec3 corpo=(vec3(.0045,.026,.038)+vec3(.0035,.028,.031)*nv)*clamp(1.+sbieco*2.6+(raf-.5)*.5,.35,2.2);
        corpo+=vec3(.007,.066,.062)*cr*cr*(.22+.95*contro)*(.35+fianco)*(.35+.65*luce);
        float dn=linea(vP.xz),dc=cassa(vP.xz,vec2(0.,13.6),vec2(15.1,4.35)),d=min(dn,dc);
        corpo*=mix(.35,1.,smoothstep(-.5,5.5,d));
        vec3 col=mix(corpo,rifl,clamp(F,0.,1.));
        // scintillio del sole: quante faccette puntano verso l'occhio
        vec3 H=normalize(S+V);vec2 z=-H.xz/max(H.y,.05)-s;float sv=var*.5+.00045;
        float D=exp(-dot(z,z)/(2.*sv))/(6.2832*sv*pow(max(H.y,.05),4.)),FH=.02+.98*pow(1.-max(dot(H,V),0.),5.);
        col+=vec3(1.,.80,.56)*min(D*FH/(4.*max(nv,.09))*2.6,34.)*luce;
        // schiuma: nasce dove le creste si ripiegano, resta e si sfilaccia
        vec4 q0=texture2D(s0,vX/${L[0]});vec2 dr=vX+q0.xz,gx=dFdx(dr),gy=dFdy(dr);
        float f=q0.w*(.30+.95*texture2D(s1,vX/${L[1]}).w)*smoothstep(.36,.62,raf);
        if(f>.015||(d<2.4&&d>-1.2)){ // altrove la schiuma non può esserci: inutile calcolarla
        float tr=textureGrad(uSchiuma,dr/6.3+uT*.004,gx/6.3,gy/6.3).r*.62+textureGrad(uSchiuma,dr/1.9-uT*.006,gx/1.9,gy/1.9).r*.38;
        float sch=smoothstep(1.02-f*.95,1.42-f*.95,tr+f*.35);
        // bordo d'acqua che lambisce scafo e chiatta
        float on=.38+.5*alt+.35*(textureGrad(uRum,vX/9.+uT*vec2(.01,.006),gx/9.,gy/9.).g-.5);
        float bordo=smoothstep(on+.55,on-.25,d)*step(-1.2,d)*smoothstep(.25,.72,textureGrad(uRum,vX/23.+uT*vec2(-.004,.007),gx/23.,gy/23.).r+alt*.35);
        sch=max(sch,bordo*smoothstep(.34,.72,tr+bordo*.18)*.72);
        sch*=1.-smoothstep(260.,900.,dist)*.6;
        vec3 biancoSch=vec3(.60,.63,.64)*(vec3(1.,.86,.68)*max(dot(N,S),0.)*1.9*luce+textureLod(uCielo,vec3(0.,1.,0.),6.).rgb*1.5+.10);
        col=mix(col,biancoSch,clamp(sch,0.,.88));}
        vec3 oriz=textureLod(uCielo,normalize(vec3(-V.x,.012,-V.z)),1.5).rgb;
        col=mix(col,oriz,(1.-exp(-pow(dist/2900.,1.35)))*.95);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Group();
  let mareVivo = null;
  return {
    mesh, u,
    prepara() {
      const N = 256, sp = 440;
      if (mareVivo) return;
      mareVivo = creaOceano(renderer, N);
      mesh.add(...griglia(300, sp).map((g) => { const o = new THREE.Mesh(g, m); o.renderOrder = 1; return o; })); // dopo la nave: l'acqua nascosta non si calcola
      u.uCella.value = 2 * Math.PI / sp; u.uTex.value = LATI[0] / N;
    },
    passo(t, dt) {
      mareVivo.passo(t, dt); u.uT.value = t; const { spost: s, pend: p } = mareVivo.uscita;
      u.s0.value = s[0]; u.s1.value = s[1]; u.s2.value = s[2]; u.p0.value = p[0]; u.p1.value = p[1]; u.p2.value = p[2];
    },
    get onda() { return mareVivo.altezzaSignificativa; },
  };
}
