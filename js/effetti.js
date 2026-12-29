// Finitura dell'immagine: ombre di contatto, alone delle luci, resa da obiettivo fotografico.
import * as THREE from 'three';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
const u = (value) => ({ value });

export function creaEffetti(renderer) {
  const hf = { type: THREE.HalfFloatType, depthBuffer: false };
  const base = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const livelli = Array.from({ length: 5 }, () => [new THREE.WebGLRenderTarget(4, 4, hf), new THREE.WebGLRenderTarget(4, 4, hf)]);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const cam = new THREE.Camera(), scena = new THREE.Scene(); scena.add(quad);
  const passa = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(scena, cam); };

  const mAO = mat(/* glsl */`
    varying vec2 vUv;uniform highp sampler2D tD;uniform mat4 uInv,uPrj;uniform vec2 uPx;
    vec3 pos(vec2 uv){vec4 p=uInv*vec4(vec3(uv,texture2D(tD,uv).r)*2.-1.,1.);return p.xyz/p.w;}
    void main(){
      vec3 P=pos(vUv);if(-P.z>400.){gl_FragColor=vec4(1.);return;}
      vec3 r=pos(vUv+vec2(uPx.x,0.)),l=pos(vUv-vec2(uPx.x,0.)),t=pos(vUv+vec2(0.,uPx.y)),b=pos(vUv-vec2(0.,uPx.y));
      vec3 dx=abs(r.z-P.z)<abs(P.z-l.z)?r-P:P-l,dy=abs(t.z-P.z)<abs(P.z-b.z)?t-P:P-b,N=normalize(cross(dx,dy));
      float R=1.5,rs=R*uPrj[1][1]*.5/-P.z;rs=min(rs,.16);if(rs<uPx.y*1.5){gl_FragColor=vec4(1.);return;}
      float g=6.2831*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))),o=0.;
      for(int i=0;i<18;i++){float k=(float(i)+.5)/18.,a=g+float(i)*2.39996;
        vec3 v=pos(vUv+vec2(cos(a)*uPx.x/uPx.y,sin(a))*rs*k)-P;float d=length(v);
        o+=max(0.,dot(N,v)/(d+.001)-.09)*smoothstep(R*1.6,R*.2,d);}
      gl_FragColor=vec4(vec3(clamp(1.-o/18.*2.5,0.,1.)),1.);}`, { tD: u(base.depthTexture), uInv: u(new THREE.Matrix4()), uPrj: u(new THREE.Matrix4()), uPx: u(new THREE.Vector2()) });
  const mLuci = mat('varying vec2 vUv;uniform sampler2D t;void main(){vec3 c=min(texture2D(t,vUv).rgb,vec3(14.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.1,2.6,l),1.);}', { t: u(null) });
  const mSfoca = mat(`varying vec2 vUv;uniform sampler2D t;uniform vec2 d;void main(){vec4 c=texture2D(t,vUv)*.227;
    c+=(texture2D(t,vUv+d*1.385)+texture2D(t,vUv-d*1.385))*.316;c+=(texture2D(t,vUv+d*3.231)+texture2D(t,vUv-d*3.231))*.0703;gl_FragColor=c;}`, { t: u(null), d: u(new THREE.Vector2()) });
  const mFine = mat(/* glsl */`
    varying vec2 vUv;uniform sampler2D tC,tA,b0,b1,b2,b3,b4;uniform highp sampler2D tD;uniform vec2 uPx;uniform float uT,uN,uF;
    float lin(float d){return uN*uF/(uF-d*(uF-uN));}
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){
      vec3 c=texture2D(tC,vUv).rgb;
      float z=lin(texture2D(tD,vUv).r),s=0.,w=0.;
      for(int i=-2;i<=1;i++)for(int j=-2;j<=1;j++){vec2 o=vUv+(vec2(i,j)+.5)*uPx;float k=1./(.02+abs(lin(texture2D(tD,o).r)-z)*2.);s+=texture2D(tA,o).r*k;w+=k;}
      float a=s/w;c*=mix(vec3(a),vec3(1.),vec3(.10,.13,.17));
      c+=(texture2D(b0,vUv).rgb+texture2D(b1,vUv).rgb+texture2D(b2,vUv).rgb+texture2D(b3,vUv).rgb+texture2D(b4,vUv).rgb)*.045;
      vec2 q=vUv-.5;c*=1.-dot(q,q)*.42;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 g=gl_FragColor.rgb;g=mix(vec3(dot(g,vec3(.3,.59,.11))),g,1.05);
      g+=(h(gl_FragCoord.xy+fract(uT)*61.)-.5)*.022;gl_FragColor.rgb=g;}`,
  { tC: u(base.texture), tA: u(ao.texture), tD: u(base.depthTexture), b0: u(livelli[0][0].texture), b1: u(livelli[1][0].texture), b2: u(livelli[2][0].texture), b3: u(livelli[3][0].texture), b4: u(livelli[4][0].texture), uPx: u(new THREE.Vector2()), uT: u(0), uN: u(.5), uF: u(1) });

  return {
    misura(w, h) {
      base.setSize(w, h); const a = w >> 1, b = h >> 1; ao.setSize(a, b); mAO.uniforms.uPx.value.set(1 / a, 1 / b); mFine.uniforms.uPx.value.set(1 / a, 1 / b);
      livelli.forEach((l, i) => l.forEach((t) => t.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2)))));
    },
    disegna(scene, camera, t) {
      renderer.setRenderTarget(base); renderer.render(scene, camera);
      mAO.uniforms.uInv.value.copy(camera.projectionMatrixInverse); mAO.uniforms.uPrj.value.copy(camera.projectionMatrix); passa(mAO, ao);
      let da = base.texture;
      livelli.forEach(([x, y], i) => {
        if (!i) { mLuci.uniforms.t.value = da; passa(mLuci, x); da = x.texture; }
        mSfoca.uniforms.t.value = da; mSfoca.uniforms.d.value.set(1 / x.width, 0); passa(mSfoca, y);
        mSfoca.uniforms.t.value = y.texture; mSfoca.uniforms.d.value.set(0, 1 / x.height); passa(mSfoca, x); da = x.texture;
      });
      Object.assign(mFine.uniforms.uT, { value: t }); mFine.uniforms.uN.value = camera.near; mFine.uniforms.uF.value = camera.far;
      passa(mFine, null);
    },
  };
}
