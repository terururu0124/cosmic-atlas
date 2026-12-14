/* 描画ライブラリ: 天体ごとのシェーダーと粒子モデル、ブルーム処理 */
"use strict";
(function () {
  const T = THREE, A = Astro;
  const G = {};
  const RAD = Math.PI / 180;

  /* ---------- GLSL 共通部 ---------- */
  const VH = "#include <common>\n#include <logdepthbuf_pars_vertex>\n";
  const FH = "#include <common>\n#include <logdepthbuf_pars_fragment>\n";
  const NOISE = `
float sm(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
vec3 m289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 m289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 perm(vec4 x){return m289(((x*34.)+1.)*x);}
vec4 tis(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=m289(i);
  vec4 p=perm(perm(perm(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 nr=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=nr.x;p1*=nr.y;p2*=nr.z;p3*=nr.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float fbm(vec3 p,int o){float s=0.,a=.5;for(int i=0;i<7;i++){if(i>=o)break;s+=a*snoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
vec2 worley(vec3 p,float t){vec3 i=floor(p),f=fract(p);float d1=8.,d2=8.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(float(x),float(y),float(z));vec3 o=h33(i+g);o=.5+.45*sin(t+6.2831*o);vec3 r=g+o-f;float d=dot(r,r);
  if(d<d1){d2=d1;d1=d;}else if(d<d2){d2=d;}}return sqrt(vec2(d1,d2));}
float crater(vec3 p,float dens){vec3 i=floor(p),f=fract(p);float h=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(float(x),float(y),float(z));vec3 c=i+g;vec3 o=h33(c);
  if(o.x>dens)continue;vec3 q=h33(c+19.17);float rad=.16+.3*o.y;float d=length(g+q*.8+.1-f)/rad;
  if(d<1.4){h+=(d<1.?(d*d-1.)*.5:0.)+.2*exp(-pow((d-1.)/.13,2.));}}return h;}
float craters(vec3 s,float k){return crater(s*k,.55)+crater(s*k*2.3+7.,.6)*.55+crater(s*k*5.3+3.,.65)*.3+crater(s*k*11.+1.,.7)*.14;}
`;
  const SMat = o => { const { vn, ...rest } = o; return new T.ShaderMaterial(Object.assign(rest, {
    vertexShader: VH + (vn ? NOISE : "") + o.vertexShader,
    fragmentShader: FH + NOISE + o.fragmentShader
  })); };
  const PREMUL = { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };
  G.NOISE = NOISE; G.SMat = SMat;

  /* ---------- 乱数 ---------- */
  function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const gauss = r => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  G.rng = rng; G.gauss = gauss;

  /* ---------- 共有ジオメトリ ---------- */
  const GEO = {};
  function sphereGeo(w, h) { const k = w + "x" + h; if (!GEO[k]) { GEO[k] = new T.SphereGeometry(1, w, h); GEO[k].rotateX(Math.PI / 2); } return GEO[k]; }
  function planeGeo() { return GEO.plane || (GEO.plane = new T.PlaneGeometry(2, 2)); }

  /* ---------- 地球の陸地マスク ---------- */
  let maskTex = null;
  G.maskTexture = function () {
    if (maskTex) return maskTex;
    const M = window.EARTHMASK, w = M.w, h = M.h, bin = atob(M.rle), u16 = new Uint16Array(bin.length / 2);
    for (let i = 0; i < u16.length; i++) u16[i] = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    const data = new Uint8Array(w * h); let k = 0;
    for (let y = 0; y < h; y++) { const n = u16[k++]; let x = 0, v = 0; for (let j = 0; j < n; j++) { const run = u16[k++]; if (v) data.fill(255, y * w + x, y * w + x + run); x += run; v ^= 1; } }
    maskTex = new T.DataTexture(data, w, h, T.RedFormat, T.UnsignedByteType);
    maskTex.minFilter = T.LinearMipmapLinearFilter; maskTex.magFilter = T.LinearFilter;
    maskTex.generateMipmaps = true; maskTex.wrapS = T.RepeatWrapping; maskTex.anisotropy = 4; maskTex.needsUpdate = true;
    return maskTex;
  };

  /* ---------- ガス惑星の縞模様テクスチャ ---------- */
  const BANDS = {
    jupiter: [[-90, .50, .51, .55], [-62, .63, .6, .58], [-50, .74, .69, .62], [-40, .86, .82, .74], [-33, .70, .58, .46], [-27, .92, .87, .78], [-19, .63, .46, .33], [-12, .70, .52, .37], [-7, .87, .78, .64], [0, .94, .88, .77], [6, .86, .75, .6], [11, .64, .46, .32], [16, .62, .45, .32], [21, .91, .86, .76], [27, .69, .56, .43], [33, .86, .81, .71], [42, .72, .66, .58], [55, .66, .62, .6], [90, .52, .53, .56]],
    saturn: [[-90, .6, .6, .6], [-70, .71, .67, .58], [-45, .81, .73, .56], [-25, .85, .76, .58], [-12, .88, .79, .6], [0, .93, .86, .68], [8, .89, .8, .6], [18, .91, .83, .64], [30, .83, .74, .56], [45, .86, .78, .6], [60, .79, .71, .55], [75, .71, .68, .6], [90, .56, .6, .64]],
    uranus: [[-90, .66, .85, .88], [-40, .63, .83, .87], [-20, .6, .81, .86], [0, .58, .8, .85], [20, .6, .81, .86], [40, .64, .84, .87], [90, .72, .88, .9]],
    neptune: [[-90, .3, .46, .82], [-60, .26, .42, .84], [-45, .3, .48, .88], [-28, .2, .33, .74], [-15, .25, .4, .82], [0, .27, .43, .86], [15, .25, .4, .82], [28, .21, .35, .76], [50, .28, .44, .84], [90, .32, .48, .82]]
  };
  const bandCache = {};
  G.bandTexture = function (k) {
    if (bandCache[k]) return bandCache[k];
    const st = BANDS[k], W = 1024, d = new Uint8Array(W * 4), r = rng(k.length * 97);
    let fine = 0;
    for (let i = 0; i < W; i++) {
      const lat = -90 + 180 * i / (W - 1); let j = 0; while (j < st.length - 2 && st[j + 1][0] < lat) j++;
      const a = st[j], b = st[j + 1], t = Math.min(1, Math.max(0, (lat - a[0]) / (b[0] - a[0]))), s = t * t * (3 - 2 * t);
      fine = fine * 0.85 + (r() - 0.5) * 0.15;
      const m = 1 + fine * (k === "jupiter" ? 0.5 : 0.25);
      for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.max(0, Math.min(255, (a[c + 1] + (b[c + 1] - a[c + 1]) * s) * m * 255));
      d[i * 4 + 3] = 255;
    }
    const tex = new T.DataTexture(d, W, 1, T.RGBAFormat); tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearFilter; tex.wrapS = T.ClampToEdgeWrapping; tex.needsUpdate = true;
    return (bandCache[k] = tex);
  };

  /* ---------- 地形の特徴(緯度, 経度, 半径[度], 種類) ---------- */
  const FEAT = {
    moon: [[33, -16, 9, 1], [28, 17, 6, 1], [8.5, 31, 6.5, 1], [17, 59, 4.3, 1], [-8, 51, 5.5, 1], [-15, 35, 3.5, 1], [-21, -17, 6, 1], [18, -57, 14, 1], [5, -50, 9, 1], [-24, -39, 3.6, 1], [56, 1, 4, 1], [57, -20, 3.5, 1], [13, 4, 2.6, 1], [7, -31, 4, 1], [-10, -23, 3.5, 1], [32, -62, 4, 1], [-43.3, -11.2, 1.5, 2], [9.6, -20.1, 1.6, 2], [8.1, -38, 0.9, 2]],
    mars: [[10, 70, 12, 1], [-20, 105, 14, 1], [-25, 145, 16, 1], [-30, -150, 14, 1], [-25, -40, 15, 1], [-3, 0, 7, 1], [-8, 25, 9, 1], [45, -30, 13, 1], [45, 110, 12, 1], [-15, -50, 7, 1], [-26, -87, 5, 1], [-42, 70, 13, 3], [-50, -43, 7, 3], [18.65, -133.8, 5, 4], [12, -112.5, 2.5, 4], [1, -112.6, 2.2, 4], [-9, -121, 2.3, 4]],
    mercury: [[30.5, -170.2, 13, 3], [-8, 80, 2, 2], [40, -40, 1.5, 2]],
    pluto: [[25, 175, 17, 1], [8, 205, 14, 1], [-8, 70, 24, 2], [-14, 120, 22, 2], [-5, 30, 15, 2]],
    io: [[-18.7, -104.6, 9, 5], [12, -48, 4, 5]],
    callisto: [[15, -56, 10, 5], [30, 140, 6, 5]],
    ceres: [[19.8, -120.7, 1.5, 6], [20.4, -120.3, 0.6, 6]],
    mimas: [[1.7, -112, 20, 7]],
    ganymede: [[35, -145, 30, 8]]
  };
  function featUniform(k) {
    const list = FEAT[k] || [], v = [], t = [];
    for (let i = 0; i < 32; i++) {
      const f = list[i];
      if (f) { const la = f[0] * RAD, lo = f[1] * RAD; v.push(new T.Vector4(Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la), f[2] * RAD)); t.push(f[3]); }
      else { v.push(new T.Vector4(0, 0, 1, 0)); t.push(-1); }
    }
    return { v, t, n: list.length };
  }

  /* ---------- 惑星の表面シェーダー ---------- */
  const PLANET_VS = `varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}`;
  const PLANET_FS = `
uniform vec3 uL;uniform vec3 uCam;uniform vec3 uAx;uniform float uT;uniform float uA;
uniform sampler2D uMask;uniform sampler2D uBand;uniform vec4 uFeat[32];uniform float uFeatT[32];uniform int uNF;
uniform vec3 uTint;uniform float uSeed;uniform float uTurb;uniform sampler2D uDay;uniform sampler2D uNight;uniform sampler2D uNorm;uniform float uTexOn;uniform float uNormOn;uniform vec2 uTexSize;uniform vec2 uStretch;uniform float uShear;uniform float uRingIn;uniform float uRingOut;
varying vec3 vP;
float featm(vec3 s,float ty,float edge){float m=0.;
  for(int i=0;i<32;i++){if(i>=uNF)break;if(abs(uFeatT[i]-ty)>.5)continue;vec4 f=uFeat[i];
    float a=acos(clamp(dot(s,f.xyz),-1.,1.));float nn=snoise(s*(6./max(f.w,.03))+float(i)*3.1)*edge;
    m=max(m,sm(f.w,f.w*.6,a+nn*f.w));}return m;}
float featRays(vec3 s,float ty){float m=0.;
  for(int i=0;i<32;i++){if(i>=uNF)break;if(abs(uFeatT[i]-ty)>.5)continue;vec4 f=uFeat[i];
    float a=acos(clamp(dot(s,f.xyz),-1.,1.));vec3 e1=normalize(cross(f.xyz,vec3(.13,.21,.97)));vec3 e2=cross(f.xyz,e1);
    float ps=atan(dot(s,e2),dot(s,e1));float ray=pow(clamp(.5+.5*snoise(vec3(ps*7.,float(i)*5.,0.)),0.,1.),5.)*exp(-a/(f.w*18.));
    m+=ray*.8+exp(-pow(a/f.w,2.))*.9;}return m;}
float volc(vec3 s,float ty){float m=0.;
  for(int i=0;i<32;i++){if(i>=uNF)break;if(abs(uFeatT[i]-ty)>.5)continue;vec4 f=uFeat[i];
    float a=acos(clamp(dot(s,f.xyz),-1.,1.));m+=exp(-pow(a/f.w,2.))*1.4-exp(-pow(a/(f.w*.12),2.))*.4;}return m;}
#ifdef RINGS
float satRing(float r){float d=0.;
  d+=sm(66900.,67500.,r)*sm(74658.,74100.,r)*.04;
  d+=sm(74658.,75400.,r)*sm(92000.,91700.,r)*(.1+.14*sm(80000.,90000.,r))*(1.-.9*exp(-pow((r-87480.)/130.,2.)));
  d+=sm(92000.,92600.,r)*sm(117580.,117350.,r)*(.55+.45*sm(95000.,104500.,r));
  d+=sm(117580.,117900.,r)*sm(122170.,121900.,r)*.06;
  d+=sm(122170.,122500.,r)*sm(136775.,136600.,r)*(.62-.12*sm(128000.,136000.,r))*(1.-.95*exp(-pow((r-133584.)/160.,2.)))*(1.-.9*exp(-pow((r-136505.)/25.,2.)));
  d+=.45*exp(-pow((r-140180.)/70.,2.));return clamp(d,0.,1.);}
#endif
float heightF(vec3 s){
#if defined(S_MOON)
  return craters(s,7.)+fbm(s*8.,3)*.12;
#elif defined(S_MERCURY)||defined(S_CALLISTO)||defined(S_CERES)||defined(S_CHARON)
  return craters(s,6.)+fbm(s*8.,3)*.12;
#elif defined(S_MIMAS)
  vec4 f=uFeat[0];float a=acos(clamp(dot(s,f.xyz),-1.,1.))/f.w;
  return craters(s,7.)+(a<1.?(a*a-1.)*1.6+exp(-a*a*40.)*1.:0.)+.35*exp(-pow((a-1.)/.12,2.));
#elif defined(S_PHOBOS)||defined(S_COMET)
  return craters(s,4.)*1.2+fbm(s*3.,4)*.6;
#elif defined(S_MARS)
  return craters(s,6.)*.12+fbm(s*5.,4)*.3+volc(s,4.);
#elif defined(S_EXO)
  return fbm(s*1.6+uSeed,3)*.3+craters(s+uSeed*.37,3.)*.05;
#elif defined(S_ICY)||defined(S_GANYMEDE)||defined(S_ENCELADUS)||defined(S_IAPETUS)||defined(S_TRITON)||defined(S_PLUTO)
  return craters(s,6.)*.5+fbm(s*7.,3)*.15;
#else
  return 0.;
#endif
}
void main(){
  #include <logdepthbuf_fragment>
  vec3 s=normalize(vP);vec3 n=normalize(vP/uAx);vec3 pos=vP*uAx;vec3 V=normalize(uCam-pos);vec3 L=normalize(uL);
  float NdL=dot(n,L);float lat=asin(clamp(s.z,-1.,1.));float lon=atan(s.y,s.x);
  vec3 col=vec3(.5);float spec=0.;vec3 emit=vec3(0.);float relief=0.;float limb=0.;
#if defined(S_EARTH)
  vec2 uv=vec2(lon/(2.*PI)+.5,.5-lat/PI);vec2 uv2=vec2(fract(uv.x+.5),uv.y);
  vec2 dx=dFdx(uv),dy=dFdy(uv),dx2=dFdx(uv2),dy2=dFdy(uv2);
  if(abs(dx.x)+abs(dy.x)>abs(dx2.x)+abs(dy2.x)){dx.x=dx2.x;dy.x=dy2.x;}
  float landS=texture2DGradEXT(uMask,uv,dx,dy).r;float coast=texture2DGradEXT(uMask,uv,dx*30.+vec2(.002,0.),dy*30.+vec2(0.,.002)).r;
  float n1=fbm(s*6.,5),n2=fbm(s*38.+3.,4);
  float land=sm(.38,.62,landS+n2*.07);
  float la=degrees(lat),lo=degrees(lon),ala=abs(la);
  #define BX(a,b,c,d) (sm(a-5.,a+5.,la)*sm(b+5.,b-5.,la)*sm(c-7.,c+7.,lo)*sm(d+7.,d-7.,lo))
  float arid=.6*exp(-pow((ala-23.)/10.,2.))+BX(14.,34.,-17.,36.)+BX(13.,33.,35.,60.)*.9+BX(24.,40.,55.,73.)*.7+BX(36.,50.,55.,120.)*.75+BX(-31.,-19.,115.,146.)*.9+BX(25.,39.,-118.,-103.)*.6+BX(-28.,-17.,12.,26.)*.6+BX(-28.,-16.,-71.,-67.)*.7+BX(-50.,-38.,-71.,-64.)*.5+BX(3.,12.,40.,51.)*.6;
  float wet=BX(-14.,6.,-78.,-46.)+BX(-6.,6.,9.,30.)+BX(-9.,22.,93.,152.)*.8+BX(6.,24.,-92.,-77.)*.6+BX(8.,28.,72.,90.)*.5+BX(-30.,-12.,145.,154.)*.4;
  arid=clamp(arid-wet*.9+n1*.25,0.,1.);
  float cold=sm(52.,68.,ala+n1*6.);
  vec3 forest=mix(vec3(.07,.14,.05),vec3(.12,.18,.09),sm(30.,55.,ala));
  vec3 lc=mix(forest,vec3(.035,.11,.03),clamp(wet,0.,1.)*.8);
  lc=mix(lc,vec3(.35,.34,.17),sm(.25,.5,arid));
  lc=mix(lc,mix(vec3(.76,.62,.42),vec3(.63,.43,.26),sm(-.2,.6,n2)),sm(.5,.8,arid));
  lc=mix(lc,vec3(.34,.31,.26),cold);
  lc*=.82+.36*(n2*.5+.5);
  float ice=max(sm(-61.,-66.,la),BX(60.,84.,-74.,-12.)*sm(.2,.6,landS));ice=max(ice,sm(73.,80.,la+n2*3.));
  lc=mix(lc,vec3(.9,.92,.96),clamp(ice,0.,1.));
  vec3 ocean=mix(vec3(.025,.07,.17),vec3(.05,.17,.27),sm(.02,.5,coast)*.8)*(.92+.1*n1);
  float seaice=clamp(sm(71.,79.,la+n1*5.)+sm(-61.,-67.,la+n1*5.),0.,1.);
  ocean=mix(ocean,vec3(.82,.87,.93),seaice*.9);
  col=mix(ocean,lc,land);spec=(1.-land)*(1.-seaice);
  float pop=BX(36.,60.,-10.,30.)+BX(8.,32.,68.,90.)+BX(22.,42.,100.,122.)+BX(31.,44.,129.,142.)*1.3+BX(26.,47.,-98.,-70.)+BX(29.,42.,-124.,-116.)*.8+BX(-35.,-20.,-55.,-40.)*.6+BX(4.,9.,3.,9.)*.5+BX(25.,32.,29.,35.)*.6+BX(40.,58.,30.,60.)*.5+BX(-38.,-27.,140.,154.)*.4+.1;
  float coastal=1.-abs(coast-.5)*2.;
  float city=sm(.52,.9,fbm(s*95.,3)*.5+.5+coastal*.22)*land*(1.-ice);
  emit=vec3(1.,.72,.38)*city*clamp(pop,0.,1.4)*1.3*sm(.04,-.18,NdL);
  #ifdef TEXMAP
  if(uTexOn>.5){ // NASA の地図画像(ブルーマーブル・ブラックマーブル)を使う
    vec3 td=texture2DGradEXT(uDay,uv,dx,dy).rgb;float tlum=dot(td,vec3(.3,.59,.11));float landT=sm(.42,.58,landS);
    vec3 oc=mix(ocean,td*vec3(.34,.44,.6),.3); // 海は暗い色に寄せ、浅い海だけ少し明るく残す
    col=mix(oc,td,landT);spec=(1.-landT)*(1.-sm(.55,.8,tlum));
    vec3 tn=texture2DGradEXT(uNight,uv,dx,dy).rgb;float nl=dot(tn,vec3(.3,.59,.11));
    emit=tn*vec3(1.,.9,.75)*sm(.12,.45,nl)*1.7*sm(.04,-.18,NdL)*sm(.2,.5,landS);
  }
  #endif
#elif defined(S_GAS)
  float sh=uT*uShear*sin(lat*11.)+uT*uShear*.4*sin(lat*23.);float cs=cos(sh),sn=sin(sh);
  vec3 q=vec3(cs*s.x-sn*s.y,sn*s.x+cs*s.y,s.z);vec3 qs=vec3(q.xy*uStretch.x,q.z*uStretch.y);
  float w=fbm(qs+vec3(0.,0.,uT*.002),5);float w2=fbm(qs*2.3+w*1.6,4);
  float y=lat/PI+.5+(w*.012+w2*.007)*uTurb;
  col=texture2D(uBand,vec2(y,.5)).rgb*(.93+.14*w2*uTurb);
  #ifdef S_JUPITER
  float latc=radians(-22.3);float dl=atan(sin(lon-(uT*.005+1.2)),cos(lon-(uT*.005+1.2)))*cos(latc);float dla=lat-latc;
  float e=sqrt(pow(dl/.115,2.)+pow(dla/.078,2.));float ang=(1.-e)*4.+uA*.05;
  vec2 rp=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*vec2(dl,dla);
  float gn=fbm(vec3(rp*28.,3.),4);
  col=mix(col,vec3(.78,.40,.24)*(.85+.3*gn),sm(1.,.55,e));
  col=mix(col,vec3(.96,.92,.84),exp(-pow((e-1.1)/.13,2.))*.45);
  float ov=sm(.06,.02,length(vec2(atan(sin(lon*3.+2.+uT*.01),cos(lon*3.+2.+uT*.01))/3.*cos(lat),lat-radians(-33.))));
  col=mix(col,vec3(.95,.93,.88),ov*.7);
  #endif
  #ifdef S_SATURN
  float colat=PI*.5-lat;
  if(colat<.38){float th=lon+uT*.02;float hd=colat*cos(mod(th,PI/3.)-PI/6.);
    vec3 hc=vec3(.52,.58,.62)*(.9+.2*fbm(vec3(cos(th)*colat*20.,sin(th)*colat*20.,uT*.01),3));
    col=mix(col,hc,sm(.215,.195,hd));col*=1.-.3*exp(-pow((hd-.205)/.008,2.));col=mix(col,vec3(.35,.38,.42),sm(.03,.0,colat));}
  #endif
  #ifdef S_NEPTUNE
  float dl=atan(sin(lon-uT*.3),cos(lon-uT*.3))*cos(lat);float e=length(vec2(dl/.13,(lat-radians(-20.))/.07));
  col=mix(col,vec3(.12,.18,.45),sm(1.,.6,e));
  float cl=sm(.45,.75,fbm(vec3(q.xy*4.,q.z*30.)+3.,4))*(sm(.85,.5,abs(lat+.75))+.6*exp(-pow((e-1.3)/.25,2.)));
  col=mix(col,vec3(.92,.95,1.),cl*.85);
  #endif
  limb=1.;
#elif defined(S_VENUS)
  float sh=uT*1.57+lat*lat*2.5;float cs=cos(sh),sn=sin(sh);vec3 q=vec3(cs*s.x-sn*s.y,sn*s.x+cs*s.y,s.z);
  float w=fbm(q*vec3(2.,2.,4.),4);float v=fbm(vec3(q.xy*2.5,q.z*6.)+w*1.2,5);
  col=mix(vec3(.93,.86,.69),vec3(.76,.64,.44),sm(-.3,.5,v)*.6);col*=.95+.1*sm(.6,0.,abs(s.z));limb=.5;
#elif defined(S_MOON)
  float hl=.58+.08*fbm(s*5.,4);col=vec3(hl,hl*.97,hl*.93);
  float mare=featm(s,1.,.35);col=mix(col,vec3(.26,.26,.27)*(.9+.2*fbm(s*14.,3)),mare);
  col=mix(col,vec3(.85,.85,.83),clamp(featRays(s,2.),0.,1.)*.55);relief=1.;
#elif defined(S_MERCURY)
  col=vec3(.43,.41,.39)*(.82+.3*(fbm(s*4.,5)*.5+.5));col=mix(col,vec3(.6,.57,.52),featm(s,3.,.3)*.4);
  col=mix(col,vec3(.8,.79,.77),clamp(featRays(s,2.),0.,1.)*.5);relief=1.;
#elif defined(S_MARS)
  float n1=fbm(s*4.,5),n2=fbm(s*13.,4);
  col=mix(vec3(.70,.36,.19),vec3(.82,.54,.32),.5+.5*n1);
  col=mix(col,vec3(.27,.17,.12)*(.9+.3*n2),featm(s,1.,.55)*.9);
  col=mix(col,vec3(.84,.64,.44),featm(s,3.,.3)*.55);
  float vm=sm(.028,0.,abs(lat-radians(-9.)+.02*sin(lon*9.)+n2*.012))*sm(radians(-95.),radians(-85.),lon)*sm(radians(-28.),radians(-38.),lon);
  col=mix(col,vec3(.33,.19,.12),vm*.8);
  col=mix(col,vec3(.95,.94,.92),max(sm(radians(76.),radians(80.),lat+n2*.05),sm(radians(-79.),radians(-84.),lat+n2*.05)));
  relief=.5;
#elif defined(S_IO)
  float n1=fbm(s*5.,5),n2=fbm(s*16.,3);
  col=mix(vec3(.93,.86,.45),vec3(.84,.6,.27),sm(-.2,.6,n1));col=mix(col,vec3(.95,.95,.86),sm(.3,.7,n2)*.4);
  col=mix(col,vec3(.12,.08,.05),sm(.62,.8,fbm(s*20.+9.,2)));
  vec4 f=uFeat[0];float a=acos(clamp(dot(s,f.xyz),-1.,1.));col=mix(col,vec3(.75,.3,.15),exp(-pow((a-f.w)/(f.w*.18),2.))*.8);
  col*=mix(1.,.72,sm(.5,.9,abs(s.z)));
#elif defined(S_EUROPA)
  col=mix(vec3(.88,.85,.78),vec3(.74,.66,.55),sm(-.2,.6,fbm(s*4.,4)));
  float l1=clamp(1.-abs(snoise(s*vec3(3.,9.,5.)+1.)),0.,1.),l2=clamp(1.-abs(snoise(s*vec3(8.,3.,6.)+5.)),0.,1.),l3=clamp(1.-abs(snoise(s*14.+9.)),0.,1.);
  col=mix(col,vec3(.55,.32,.2),clamp(pow(l1,24.)+pow(l2,30.)*.8+pow(l3,40.)*.6,0.,1.)*.8);
  col=mix(col,vec3(.6,.45,.35),sm(.45,.7,fbm(s*6.+3.,4))*.5);
#elif defined(S_GANYMEDE)
  float reg=sm(-.05,.15,fbm(s*2.5,4))+featm(s,8.,.4);float gr=pow(clamp(1.-abs(snoise(s*vec3(20.,6.,10.))),0.,1.),10.);
  col=mix(vec3(.62,.6,.57)*(.9+.15*gr),vec3(.33,.29,.25),clamp(reg,0.,1.)*.9);col=mix(col,vec3(.85,.85,.86),sm(.55,.8,abs(s.z))*.6);relief=.6;
#elif defined(S_CALLISTO)
  col=vec3(.27,.24,.21)*(.85+.3*(fbm(s*5.,4)*.5+.5));col=mix(col,vec3(.72,.7,.67),sm(.6,.85,fbm(s*30.,2)));
  vec4 f=uFeat[0];float a=acos(clamp(dot(s,f.xyz),-1.,1.));col=mix(col,vec3(.6,.58,.55),(exp(-pow(a/(f.w*.3),2.))+.4*sm(.5,1.,sin(a/f.w*18.))*sm(1.4,.8,a/f.w))*.6);relief=1.;
#elif defined(S_TITAN)
  col=vec3(.82,.55,.25)*(.92+.08*fbm(s*3.,4));col*=1.-.1*sm(.1,.5,fbm(s*6.,4))*sm(.5,0.,abs(s.z));limb=.3;
#elif defined(S_ENCELADUS)
  col=vec3(.95,.96,.98)*(.94+.06*fbm(s*6.,3));
  float st=pow(1.-abs(sin((s.x*.8+s.y*.6)*38.)),18.)*sm(-.8,-.92,s.z);col=mix(col,vec3(.5,.72,.8),st*.8);relief=.5;
#elif defined(S_MIMAS)
  col=vec3(.82,.81,.8)*(.9+.1*fbm(s*5.,3));relief=1.;
#elif defined(S_IAPETUS)
  float m=sm(-.15,.15,-s.y+fbm(s*5.,4)*.25-abs(s.z)*.3);col=mix(vec3(.78,.74,.66),vec3(.11,.08,.06),m);
  col=mix(col,vec3(.9,.88,.82),sm(.03,.0,abs(s.z))*.25);relief=.6;
#elif defined(S_TRITON)
  float cap=sm(-.15,-.35,s.z+fbm(s*5.,3)*.15);col=mix(vec3(.72,.68,.64),vec3(.93,.82,.76),cap);
  vec2 w=worley(s*14.,0.);col*=.9+.12*sm(0.,.3,w.y-w.x)*(1.-cap);
  col=mix(col,vec3(.35,.3,.3),sm(.55,.75,fbm(s*vec3(20.,20.,4.),3))*cap*.7);
#elif defined(S_PLUTO)
  float n1=fbm(s*4.,5);col=mix(vec3(.76,.62,.48),vec3(.6,.43,.3),sm(-.3,.5,n1));
  float ht=featm(s,1.,.25);vec2 w=worley(s*40.,0.);
  col=mix(col,vec3(.96,.93,.88)*(.96-.07*sm(.06,0.,w.y-w.x)),ht);
  col=mix(col,vec3(.27,.12,.06)*(.9+.2*n1),featm(s,2.,.45));col=mix(col,vec3(.72,.66,.6),sm(.75,.9,s.z)*.6);
#elif defined(S_CHARON)
  col=vec3(.55,.54,.52)*(.9+.15*fbm(s*5.,3));col=mix(col,vec3(.42,.2,.12),sm(.8,.93,s.z+fbm(s*8.,2)*.04));relief=.8;
#elif defined(S_CERES)
  col=vec3(.33,.32,.31)*(.9+.15*fbm(s*5.,3));col=mix(col,vec3(1.,1.,.98),featm(s,6.,.2));relief=1.;
#elif defined(S_PHOBOS)
  col=vec3(.31,.28,.25)*(.9+.15*fbm(s*4.,3));col*=1.-.25*pow(clamp(1.-abs(snoise(s*vec3(30.,4.,4.))),0.,1.),12.);relief=1.4;
#elif defined(S_COMET)
  col=vec3(.09,.085,.08)*(.8+.4*(fbm(s*3.,4)*.5+.5));relief=1.4;
#elif defined(S_EXO)
  col=uTint*(.74+.26*(fbm(s*2.5+uSeed,5)*.5+.5));col=mix(col,col*vec3(.62,.6,.66),smoothstep(.05,.45,fbm(s*1.2+3.1+uSeed*1.7,4)));relief=.15;
#elif defined(S_ICY)
  col=uTint*(.86+.14*(fbm(s*4.,4)*.5+.5));relief=.4;
#endif
#if defined(TEXMAP) && !defined(S_EARTH)
  vec2 tuv=vec2(lon/(2.*PI)+.5,.5-lat/PI),tuv2=vec2(fract(tuv.x+.5),tuv.y);
  vec2 tdx=dFdx(tuv),tdy=dFdy(tuv),tdx2=dFdx(tuv2),tdy2=dFdy(tuv2);
  if(abs(tdx.x)+abs(tdy.x)>abs(tdx2.x)+abs(tdy2.x)){tdx.x=tdx2.x;tdy.x=tdy2.x;}
  if(uTexOn>.5){ // 観測にもとづく地図画像。画像の解像度より拡大したときは、細かい模様を重ねてぼけを目立たなくする
    vec3 tc=texture2DGradEXT(uDay,tuv,tdx,tdy).rgb;
    #ifdef TEXGRADE
    TEXGRADE // 天体ごとの色の調整(元画像の明るさ・色合いのくせを補正)
    #endif
    float mag=clamp(1./(max(length(tdx),length(tdy))*uTexSize.x+1e-6)-1.,0.,8.);
    float det=fbm(s*480.,3)*.6+fbm(s*1900.,2)*.4;
    col=tc*(1.+det*.12*sm(0.,3.,mag));relief=0.;
  }
#endif
  float dif=max(NdL,0.);
#if defined(TEXMAP) && !defined(S_EARTH)
  if(uNormOn>.5){ // 標高データから作った法線で、山や谷を光の向きに合わせて陰影づける
    vec3 tn=texture2DGradEXT(uNorm,tuv,tdx,tdy).rgb*2.-1.;vec3 Ee=normalize(vec3(-s.y,s.x,0.)+vec3(1e-5,0.,0.));vec3 Nn=cross(s,Ee);
    vec3 nn=normalize(tn.x*Ee+tn.y*Nn+tn.z*n);dif=max(dot(nn,L),0.)*sm(-.12,.04,NdL);
  } else if(uTexOn>.5 && TEXBUMP>0.){vec3 tL=L-n*dot(L,n);float tlen=length(tL);
    if(tlen>1e-4){tL/=tlen;vec3 s1=normalize(s+tL*.0025);vec2 u1=vec2(atan(s1.y,s1.x)/(2.*PI)+.5,.5-asin(clamp(s1.z,-1.,1.))/PI);
      float h0=dot(texture2DGradEXT(uDay,tuv,tdx,tdy).rgb,vec3(.333)),h1=dot(texture2DGradEXT(uDay,u1,tdx,tdy).rgb,vec3(.333));
      dif*=clamp(1.+(h1-h0)*TEXBUMP,.55,1.45);}}
#endif
  if(relief>0.){vec3 tL=L-n*dot(L,n);float tl=length(tL);
    if(tl>1e-4){tL/=tl;float h0=heightF(s);float h1=heightF(normalize(s+tL*.004));dif*=clamp(1.+(h1-h0)*relief*40.,.25,1.8);}}
  vec3 c=col*dif*1.02;
  if(limb>0.){float mu=max(dot(n,V),0.);c*=mix(1.,.55+.45*pow(mu,.35),limb);}
  if(spec>0.){vec3 H=normalize(L+V);c+=vec3(1.,.93,.82)*pow(max(dot(n,H),0.),90.)*.55*spec*sm(0.,.1,NdL);
    c+=vec3(.25,.35,.5)*pow(1.-max(dot(n,V),0.),4.)*.12*spec*dif;}
#ifdef RINGS
  if(L.z*pos.z<0.){float t=-pos.z/L.z;vec3 hp=pos+L*t;float rr=length(hp.xy);float dd=satRing(rr*60268.);c*=1.-dd*.82;}
#endif
  c+=col*.006;c+=emit;
  gl_FragColor=vec4(c,1.);
}`;

  /* 大気(散乱の近似) */
  const ATM_FS = `
uniform vec3 uL;uniform vec3 uCam;uniform vec3 uColor;uniform float uH;uniform float uK;varying vec3 vP;
void main(){
  #include <logdepthbuf_fragment>
  vec3 ro=uCam;vec3 rd=normalize(vP*uH-uCam);float b=dot(ro,rd);
  float c1=dot(ro,ro)-uH*uH;float d1=b*b-c1;if(d1<0.)discard;d1=sqrt(d1);float t0=max(-b-d1,0.),t1=-b+d1;
  float c2=dot(ro,ro)-1.;float d2=b*b-c2;if(d2>0.){float tp=-b-sqrt(d2);if(tp>0.)t1=min(t1,tp);}
  float acc=0.;vec3 sun=vec3(0.);float dt=(t1-t0)/8.;
  for(int i=0;i<8;i++){vec3 p=ro+rd*(t0+dt*(float(i)+.5));float h=(length(p)-1.)/(uH-1.);float dens=exp(-max(h,0.)*3.5);
    float mu=dot(normalize(p),normalize(uL));float lit=sm(-.25,.25,mu);acc+=dens*lit*dt;sun+=dens*lit*dt*mix(vec3(1.,.45,.2),vec3(1.),sm(-.05,.35,mu));}
  float ph=1.+.6*pow(max(dot(rd,normalize(uL)),0.),6.);
  vec3 col=uColor*sun*uK*ph/(uH-1.)*.35;
  gl_FragColor=vec4(col,0.);
}`;

  /* 雲(地球) */
  const CLOUD_FS = `
uniform vec3 uL;uniform float uT;uniform sampler2D uCloud;uniform float uCOn;varying vec3 vP;
void main(){
  #include <logdepthbuf_fragment>
  vec3 s=normalize(vP);float lat=asin(s.z);float alat=abs(degrees(lat));
  float a=uT*.05;vec3 q=vec3(cos(a)*s.x-sin(a)*s.y,sin(a)*s.x+cos(a)*s.y,s.z);
  vec3 p=q*1.6+vec3(0.,0.,uT*.01);
  vec3 wv=vec3(fbm(p+1.3,4),fbm(p+7.1,4),fbm(p+3.7,4));
  float c=fbm(q*3.+wv*.75+vec3(uT*.02,0.,0.),6)*.5+.5;
  float det=fbm(q*14.+wv*1.5,4)*.5+.5;
  float band=.52+.3*exp(-pow(alat/8.,2.))-.2*exp(-pow((alat-25.)/9.,2.))+.22*exp(-pow((alat-55.)/12.,2.));
  float d=sm(.38,.72,c*band*1.15+(det-.5)*.22);d*=.75+.25*det;
  #ifdef CLOUDTEX
  if(uCOn>.5){ // 実際の雲の分布(衛星画像)。地表と同じ座標で貼る
    float lon=atan(s.y,s.x);vec2 uv=vec2(lon/(2.*PI)+.5,.5-lat/PI),uv2=vec2(fract(uv.x+.5),uv.y);vec2 dx=dFdx(uv),dy=dFdy(uv),dx2=dFdx(uv2),dy2=dFdy(uv2);
    if(abs(dx.x)+abs(dy.x)>abs(dx2.x)+abs(dy2.x)){dx.x=dx2.x;dy.x=dy2.x;}
    float ct=texture2DGradEXT(uCloud,uv,dx,dy).r;d=sm(.08,.9,ct)*.97;
  }
  #endif
  float NdL=dot(s,normalize(uL));float lit=sm(-.1,.18,NdL);
  vec3 col=vec3(.96,.97,1.)*(lit*(.72+.3*max(NdL,0.)))+vec3(.015,.02,.035);
  col=mix(col,col*vec3(1.,.75,.55),sm(.2,-.05,NdL)*lit);
  gl_FragColor=vec4(col,d*.9);
}`;

  /* 環 */
  const RING_VS = `varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}`;
  const RING_FS = `
uniform vec3 uL;uniform vec3 uCam;uniform vec3 uRK[12];uniform int uNR;uniform vec3 uRC;uniform float uScaleKm;varying vec3 vP;
#ifdef SATURN
float satRing(float r){float d=0.;
  d+=sm(66900.,67500.,r)*sm(74658.,74100.,r)*.04;
  d+=sm(74658.,75400.,r)*sm(92000.,91700.,r)*(.1+.14*sm(80000.,90000.,r))*(1.-.9*exp(-pow((r-87480.)/130.,2.)));
  d+=sm(92000.,92600.,r)*sm(117580.,117350.,r)*(.55+.45*sm(95000.,104500.,r));
  d+=sm(117580.,117900.,r)*sm(122170.,121900.,r)*.06;
  d+=sm(122170.,122500.,r)*sm(136775.,136600.,r)*(.62-.12*sm(128000.,136000.,r))*(1.-.95*exp(-pow((r-133584.)/160.,2.)))*(1.-.9*exp(-pow((r-136505.)/25.,2.)));
  d+=.45*exp(-pow((r-140180.)/70.,2.));return clamp(d,0.,1.);}
#endif
void main(){
  #include <logdepthbuf_fragment>
  float rr=length(vP.xy);float d=0.;vec3 rc=uRC;
#ifdef SATURN
  float rk=rr*uScaleKm;d=satRing(rk);float fw=fwidth(rk);
  float det=(h13(vec3(floor(rk/45.),1.,2.))-.5)*.5+(h13(vec3(floor(rk/170.),3.,1.))-.5)*.4;d*=1.+det*sm(150.,20.,fw);
  rc=mix(vec3(.5,.46,.41),vec3(.9,.82,.66),sm(88000.,100000.,rk));rc=mix(rc,vec3(.78,.75,.7),sm(121000.,123000.,rk));
#else
  for(int i=0;i<12;i++){if(i>=uNR)break;vec3 k=uRK[i];d+=k.z*exp(-pow((rr-k.x)/k.y,2.));}
#endif
  d=clamp(d,0.,1.);if(d<.003)discard;
  vec3 L=normalize(uL);bool sameSide=(L.z>0.)==(uCam.z>0.);
  float lit=sameSide?1.:(.08+.6*(1.-d)*d*2.);lit*=.45+.55*sqrt(abs(L.z));
  vec3 P=vec3(vP.xy,0.);float b=dot(P,L);float cc=dot(P,P)-1.;float disc=b*b-cc;
  float shadow=(b<0.&&disc>0.)?sm(0.,.03,disc):0.;
  gl_FragColor=vec4(rc*lit*(1.-shadow*.96),d);
}`;

  /* ---------- 観測にもとづく地図画像(Webサーバーから開いたときだけ使う) ----------
     file:// で開いたときは、ブラウザの決まりで画像を3Dに使えないため、これまでどおり計算で描く。
     地球: NASA Earth Observatory(Blue Marble 陰影起伏・海底地形、Black Marble)
     月・火星: Solar System Scope(CC BY 4.0)。どちらも正距円筒図法(中央が経度0°、右が東)。 */
  /* 観測にもとづく地図画像。day: 解像度の低い順(近づくと高解像度へ切り替え)、norm: 標高データから作った凹凸、
     bump: 標高データがない天体で、明暗から凹凸を推定する強さ、grade: 色の調整(GLSL)。L は明るさ(0〜1)。
     元画像の多くは白黒なので、探査機のカラー画像で知られている色合いに合わせて着色している */
  const k24 = n => [n + "-2k.jpg", n + "-4k.jpg"];
  const RAMP = (a, b) => `{float L=dot(tc,vec3(.333));tc=mix(vec3${a},vec3${b},L);}`;
  const TEXSET = {
    earth: { day: ["earth-day-2k.jpg", "earth-day-4k.jpg", "earth-day-8k.jpg"], night: ["earth-night-2k.jpg", "earth-night-4k.jpg"], cloud: ["earth-clouds-2k.jpg", "earth-clouds-4k.jpg"] },
    moon: { day: ["moon-2k.jpg", "moon-4k.jpg", "moon-8k.jpg"], norm: "moon-n-4k.jpg", grade: "tc=pow(tc,vec3(1.15))*1.02;" },
    mars: { day: ["mars-2k.jpg", "mars-4k.jpg", "mars-8k.jpg"], norm: "mars-n-4k.jpg",
      grade: "{float lm=dot(tc,vec3(.3,.59,.11));tc=mix(vec3(lm)*vec3(1.14,.66,.42)*1.22,tc*vec3(1.05,.88,.76),.28);}" },
    mercury: { day: k24("mercury"), bump: 2.4, grade: "tc=pow(tc,vec3(1.1))*vec3(1.,.97,.93);" },
    venus: { day: k24("venus"), grade: "tc=mix(vec3(.9,.8,.6),tc,.7)*.88;" },
    jupiter: { day: k24("jupiter") }, saturn: { day: k24("saturn") },
    uranus: { day: ["uranus-2k.jpg"], grade: "tc*=vec3(.8,.86,.88);" }, neptune: { day: ["neptune-2k.jpg"] },
    phobos: { day: k24("phobos"), bump: 3, grade: "tc*=vec3(.62,.56,.5);" },
    io: { day: k24("io"), bump: 1.5 }, ganymede: { day: k24("ganymede"), bump: 2 }, triton: { day: k24("triton"), bump: 1.5, grade: "{float L=dot(tc,vec3(.333));tc=mix(vec3(L)*vec3(1.,.93,.9),tc,.35)*1.05;}" },
    europa: { day: k24("europa"), bump: 1.5, grade: RAMP("(.42,.27,.17)", "(1.,.97,.9)") },
    callisto: { day: k24("callisto"), bump: 2.5, grade: "{float L=dot(tc,vec3(.333));tc=mix(vec3(.17,.15,.12),vec3(.95,.93,.88),pow(L,.9));}" },
    enceladus: { day: k24("enceladus"), bump: 2.5, grade: RAMP("(.6,.64,.68)", "(1.,1.,1.)") },
    titan: { day: ["titan-2k.jpg"], grade: "{float L=dot(tc,vec3(.333));tc=vec3(.82,.55,.25)*(.86+.24*L);}" }, // 厚いもやごしに、地表の模様がうっすら透ける
    iapetus: { day: k24("iapetus"), bump: 2, grade: RAMP("(.1,.07,.045)", "(.92,.88,.8)") },
    ceres: { day: k24("ceres"), bump: 3, grade: "tc=tc*vec3(.5,.49,.47)+vec3(.02);" },
    pluto: { day: k24("pluto"), bump: 1.5, grade: "{float L=dot(tc,vec3(.333));tc=mix(mix(vec3(.22,.1,.05),vec3(.74,.55,.38),smoothstep(0.,.55,L)),vec3(.98,.94,.87),smoothstep(.5,.95,L));}" },
    charon: { day: k24("charon"), bump: 2, grade: "{float L=dot(tc,vec3(.333));tc=mix(vec3(.3,.2,.15),vec3(.78,.77,.75),L);}" }
  };
  const SSS = "Solar System Scope(CC BY 4.0、色と明暗を調整)", USGS = m => `USGS Astrogeology Science Center(${m}の観測による全球モザイク、パブリックドメイン。白黒の画像に色をつけています)`;
  G.TEXCREDIT = {
    earth: "NASA Earth Observatory「Blue Marble」「Black Marble」/雲: " + SSS, moon: "NASA Scientific Visualization Studio「CGI Moon Kit」(月探査機LROのカメラLROCと高度計LOLAによる)",
    mars: SSS + "/起伏: NASA マーズ・グローバル・サーベイヤーのレーザー高度計MOLA(PDS)", mercury: SSS, venus: SSS + "(雲の上面)", jupiter: SSS, saturn: SSS, uranus: SSS, neptune: SSS,
    phobos: USGS("マーズ・エクスプレス"), io: "USGS Astrogeology Science Center(ガリレオ・ボイジャーによるカラーモザイク、パブリックドメイン)",
    europa: USGS("ボイジャー・ガリレオ"), ganymede: "USGS Astrogeology Science Center(ボイジャー・ガリレオによるカラーモザイク、パブリックドメイン)", callisto: USGS("ボイジャー・ガリレオ"),
    enceladus: USGS("カッシーニ"), titan: USGS("カッシーニの近赤外線カメラ。もやの下の地表の模様"), iapetus: USGS("カッシーニ・ボイジャー"),
    triton: "USGS Astrogeology Science Center(ボイジャー2号によるカラーモザイク、パブリックドメイン)", ceres: USGS("ドーン(DLR作成)"), pluto: USGS("ニュー・ホライズンズ"), charon: USGS("ニュー・ホライズンズ")
  };
  G.texOK = /^https?:$/.test(location.protocol) && !/[?&]notex\b/.test(location.search);
  const texCache = {};
  function loadTex(name, cb) {
    const e = texCache[name];
    if (e) { if (e.tex) cb(e.tex); else e.cbs.push(cb); return; }
    const n = texCache[name] = { cbs: [cb] };
    new T.TextureLoader().load("tex/" + name, tex => {
      tex.flipY = false; tex.wrapS = T.RepeatWrapping; tex.anisotropy = G.maxAniso || 4; tex.needsUpdate = true;
      n.tex = tex; n.cbs.forEach(f => f(tex)); n.cbs = [];
    }, undefined, () => console.warn("地図画像を読み込めませんでした: " + name));
  }

  function makePlanet(o, q) {
    const v = o.v, s = v.s;
    const gas = ["jupiter", "saturn", "uranus", "neptune"].includes(s);
    const defines = {};
    defines["S_" + s.toUpperCase()] = 1; if (gas) defines.S_GAS = 1;
    if (v.ring === "saturn") defines.RINGS = 1;
    const ft = featUniform(s);
    const turb = { jupiter: 1, saturn: 0.45, uranus: 0.12, neptune: 0.55 }[s] || 0;
    const stretch = { jupiter: [3, 20], saturn: [2.5, 16], uranus: [2, 10], neptune: [3, 18] }[s] || [1, 1];
    const shear = { jupiter: 0.01, saturn: 0.008, uranus: 0.002, neptune: 0.01 }[s] || 0;
    const U = {
      uL: { value: new T.Vector3(1, 0, 0) }, uCam: { value: new T.Vector3(3, 0, 0) }, uAx: { value: new T.Vector3(1, 1, 1) },
      uT: { value: 0 }, uA: { value: 0 }, uMask: { value: s === "earth" ? G.maskTexture() : null }, uBand: { value: gas ? G.bandTexture(s) : null },
      uFeat: { value: ft.v }, uFeatT: { value: ft.t }, uNF: { value: ft.n }, uTint: { value: new T.Vector3().fromArray(v.tint || [0.8, 0.8, 0.8]) }, uSeed: { value: [...o.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) / 37 },
      uTurb: { value: turb }, uStretch: { value: new T.Vector2(stretch[0], stretch[1]) }, uShear: { value: shear }, uRingIn: { value: 0 }, uRingOut: { value: 0 }
    };
    const ts = G.texOK && TEXSET[o.id];
    if (ts) { defines.TEXMAP = 1; defines.TEXBUMP = (ts.bump || 0).toFixed(2); if (ts.grade) defines.TEXGRADE = ts.grade;
      Object.assign(U, { uDay: { value: null }, uNight: { value: null }, uNorm: { value: null }, uTexOn: { value: 0 }, uNormOn: { value: 0 }, uTexSize: { value: new T.Vector2(1, 1) } }); }
    const mat = SMat({ vertexShader: PLANET_VS, fragmentShader: PLANET_FS, uniforms: U, defines, extensions: { derivatives: true, shaderTextureLOD: true } });
    const seg = q.hi ? [192, 112] : [112, 64];
    const surf = new T.Mesh(sphereGeo(seg[0], seg[1]), mat);
    const root = new T.Group(); root.add(surf);
    const ax = o.tri ? [o.tri[0] / o.tri[0], o.tri[1] / o.tri[0], o.tri[2] / o.tri[0]] : [1, 1, 1 - (o.flat || 0)];
    surf.scale.set(ax[0], ax[1], ax[2]); U.uAx.value.set(ax[0], ax[1], ax[2]);
    const parts = { surf, U };
    if (ts) { // 最初は小さい画像、大きく映るほど高い解像度の画像に切り替える
      const got = { day: -1, night: -1 }, asked = { day: -1, night: -1 };
      const want = (kind, i) => { const list = ts[kind]; if (!list) return; i = Math.min(i, list.length - 1); if (i <= asked[kind]) return; asked[kind] = i;
        loadTex(list[i], tex => { if (i < got[kind]) return; got[kind] = i;
          if (kind === "day") { U.uDay.value = tex; U.uTexSize.value.set(tex.image.width, tex.image.height); U.uTexOn.value = 1; } else U.uNight.value = tex; }); };
      want("day", 0); want("night", 0);
      if (ts.norm) loadTex(ts.norm, tex => { U.uNorm.value = tex; U.uNormOn.value = 1; });
      parts.texLOD = need => { const i = need > 6000 ? 2 : need > 2600 ? 1 : 0; want("day", i); want("night", i); if (parts.cloudLOD) parts.cloudLOD(i); };
    }
    if (v.clouds) {
      const cu = { uL: { value: new T.Vector3() }, uT: { value: 0 }, uCloud: { value: null }, uCOn: { value: 0 } };
      const cd = ts && ts.cloud ? { CLOUDTEX: 1 } : {};
      const cm = SMat({ vertexShader: PLANET_VS, fragmentShader: CLOUD_FS, uniforms: cu, defines: cd, transparent: true, depthWrite: false, extensions: { derivatives: true, shaderTextureLOD: true } });
      if (ts && ts.cloud) { let got = -1, asked = -1; const wantC = i => { i = Math.min(i, ts.cloud.length - 1); if (i <= asked) return; asked = i; loadTex(ts.cloud[i], tex => { if (i < got) return; got = i; cu.uCloud.value = tex; cu.uCOn.value = 1; }); };
        wantC(0); parts.cloudLOD = wantC; }
      const cl = new T.Mesh(sphereGeo(seg[0], seg[1]), cm); cl.scale.set(1.006, 1.006, 1.006 * ax[2]); cl.renderOrder = 1; root.add(cl); parts.cloud = cu;
    }
    if (v.atm) {
      const au = { uL: { value: new T.Vector3() }, uCam: { value: new T.Vector3() }, uColor: { value: new T.Vector3().fromArray(v.atm.c) }, uH: { value: v.atm.h }, uK: { value: v.atm.k } };
      const am = SMat({ vertexShader: PLANET_VS, fragmentShader: ATM_FS, uniforms: au, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
      const at = new T.Mesh(sphereGeo(96, 48), am); at.scale.setScalar(v.atm.h); at.renderOrder = 2; root.add(at); parts.atm = au;
    }
    if (v.ring) {
      let rin, rout, rk = [], rc = [0.5, 0.5, 0.5], sat = v.ring === "saturn", km = o.R / 1000;
      if (sat) { rin = 66000 / 60268; rout = 141000 / 60268; }
      else if (v.ring === "uranus") { rk = [[41837, 8, .25], [42234, 8, .25], [42571, 8, .3], [44718, 25, .4], [45661, 25, .35], [47176, 6, .2], [47627, 8, .3], [48300, 12, .35], [51149, 60, .75]]; rc = [0.32, 0.31, 0.3]; }
      else if (v.ring === "neptune") { rk = [[41900, 900, .05], [53200, 60, .12], [57200, 1800, .03], [62932, 50, .18]]; rc = [0.4, 0.38, 0.36]; }
      else if (v.ring === "jupiter") { rk = [[126000, 3500, .05], [110000, 9000, .015]]; rc = [0.55, 0.45, 0.38]; }
      else if (v.ring === "haumea") { rk = [[2287, 35, .5]]; rc = [0.7, 0.7, 0.72]; }
      if (!sat) { rin = (rk[0][0] - rk[0][1] * 4) / km; rout = (rk[rk.length - 1][0] + rk[rk.length - 1][1] * 4) / km; }
      const ru = { uL: { value: new T.Vector3() }, uCam: { value: new T.Vector3() }, uRK: { value: [] }, uNR: { value: rk.length }, uRC: { value: new T.Vector3().fromArray(rc) }, uScaleKm: { value: km } };
      for (let i = 0; i < 12; i++) ru.uRK.value.push(new T.Vector3().fromArray(rk[i] ? [rk[i][0] / km, Math.max(rk[i][1] / km, (rout - rin) * 0.0015), rk[i][2]] : [0, 1, 0]));
      const rm = SMat({ vertexShader: RING_VS, fragmentShader: RING_FS, uniforms: ru, defines: sat ? { SATURN: 1 } : {}, transparent: true, depthWrite: false, side: T.DoubleSide, extensions: { derivatives: true } });
      const ring = new T.Mesh(new T.RingGeometry(rin, rout, 384, 1), rm); ring.renderOrder = 3; root.add(ring); parts.ring = ru;
      U.uRingIn.value = rin; U.uRingOut.value = rout;
    }
    const inv = new T.Matrix4(), tmp = new T.Vector3();
    return {
      root, kind: "planet", glowR: v.atm ? v.atm.h : 1,
      update(fr) {
        root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
        const camL = tmp.copy(fr.cam).applyMatrix4(inv);
        U.uCam.value.copy(camL);
        const L = new T.Vector3(); if (fr.sun) L.copy(fr.sun).applyMatrix4(inv).normalize(); else L.set(0.6, 0.5, 0.6).normalize();
        U.uL.value.copy(L); U.uT.value = fr.days % 20000; U.uA.value = fr.anim;
        if (parts.texLOD) parts.texLOD(2 * Math.PI * fr.px / Math.max(1e-3, camL.length() - 1)); // 1画素に1テクセルを割り当てるのに必要な横の画素数
        if (parts.cloud) { parts.cloud.uL.value.copy(L); parts.cloud.uT.value = fr.days % 20000; }
        if (parts.atm) { parts.atm.uL.value.copy(L); parts.atm.uCam.value.copy(camL); }
        if (parts.ring) { parts.ring.uL.value.copy(L); parts.ring.uCam.value.copy(camL); }
      }
    };
  }

  /* ---------- 恒星(太陽を含む) ---------- */
  const STAR_FS = `
uniform vec3 uColor;uniform float uGran;uniform float uA;uniform float uSpots;uniform vec3 uCam;uniform vec3 uAx;uniform float uBright;uniform float uGD;
varying vec3 vP;
void main(){
  #include <logdepthbuf_fragment>
  vec3 s=normalize(vP);vec3 n=normalize(vP/uAx);vec3 pos=vP*uAx;vec3 V=normalize(uCam-pos);float mu=clamp(dot(n,V),0.,1.);
  vec2 w=worley(s*uGran,uA*.25);float g=clamp(w.y-w.x,0.,1.);
  vec2 w2=worley(s*uGran*2.7+5.,uA*.4);float g2=clamp(w2.y-w2.x,0.,1.);
  float gran=.72+.3*sm(0.,.35,g)+.1*sm(0.,.3,g2);
  float big=fbm(s*2.5+uA*.004,4);
  float spot=0.;if(uSpots>0.){float sp=fbm(s*4.+vec3(17.,3.,uA*.002),4)+.25*fbm(s*16.,3);float band=sm(.62,.12,abs(s.z));spot=sm(.42,.55,sp*band*uSpots+.08*uSpots);}
  float limb=1.-.6*(1.-mu)-.22*(1.-mu)*(1.-mu);
  vec3 col=uColor*gran*(.9+.14*big)*limb;
  float pen=sm(.3,.45,(fbm(s*4.+vec3(17.,3.,uA*.002),4)+.25*fbm(s*16.,3))*sm(.62,.12,abs(s.z))*uSpots+.08*uSpots);
  col*=1.-pen*.35;col=mix(col,col*vec3(.9,.5,.3)*.18,spot);
  col*=mix(vec3(1.),vec3(1.,.72,.5),(1.-mu)*.55);
  col*=1.+uGD*(abs(n.z)-.55);
  gl_FragColor=vec4(col*uBright,1.);
}`;
  const GLOW_VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);\n#include <logdepthbuf_vertex>\n}`;
  const GLOW_FS = `
uniform vec3 uColor;uniform float uK;uniform float uA;uniform float uStream;uniform float uStrength;uniform float uSeed;varying vec2 vUv;
void main(){
  #include <logdepthbuf_fragment>
  vec2 p=(vUv*2.-1.)*uK;float r=length(p);if(r>uK)discard;float ang=atan(p.y,p.x);
  float glow=exp(-max(r-1.,0.)*2.4)*.9+exp(-max(r-1.,0.)*.55)*.13;
  float st=fbm(vec3(cos(ang)*2.2,sin(ang)*2.2,uSeed+uA*.01)+vec3(0.,0.,r*.15),4);
  glow*=1.+uStream*(st*.9)*sm(1.,1.6,r);
  glow*=sm(.96,1.03,r)*.85+.15;glow*=sm(uK,uK*.7,r);
  gl_FragColor=vec4(uColor*glow*uStrength,1.);
}`;
  function makeGlow(color, K, strength, stream, seed) {
    const u = { uColor: { value: new T.Vector3().fromArray(color) }, uK: { value: K }, uA: { value: 0 }, uStream: { value: stream }, uStrength: { value: strength }, uSeed: { value: seed || 0 } };
    const m = SMat({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const mesh = new T.Mesh(planeGeo(), m); mesh.scale.setScalar(K); mesh.renderOrder = 5; return { mesh, u };
  }
  function starMaterial(temp, v, sun) {
    const c = A.tempColor(temp);
    const U = { uColor: { value: new T.Vector3(c[0], c[1], c[2]) }, uGran: { value: v.wd ? 30 : (v.gran ? 12 * v.gran : (sun ? 26 : 16)) }, uA: { value: 0 }, uSpots: { value: sun ? 1 : (v.spots || 0) }, uCam: { value: new T.Vector3(3, 0, 0) }, uAx: { value: new T.Vector3(1, 1, 1) }, uBright: { value: sun ? 1.25 : 1.15 }, uGD: { value: 0 } };
    return { U, mat: SMat({ vertexShader: PLANET_VS, fragmentShader: STAR_FS, uniforms: U }) };
  }
  function makeStar(o, v, q) {
    const sun = v.sun || o.id === "sun";
    const temp = sun ? 5772 : v.T;
    const root = new T.Group();
    const sm = starMaterial(temp, v, sun);
    const surf = new T.Mesh(sphereGeo(q.hi ? 128 : 80, q.hi ? 72 : 48), sm.mat); root.add(surf);
    const f = o.flat || 0; surf.scale.set(1, 1, 1 - f); sm.U.uAx.value.set(1, 1, 1 - f); sm.U.uGD.value = f * 1.6;
    const col = A.tempColor(temp);
    const glow = makeGlow(col, sun ? 7 : 5, sun ? 1.4 : 1.0, sun ? 1.0 : 0.35, o.id.length); root.add(glow.mesh);
    const extras = [];
    if (v.comp) { // 連星
      const c2 = starMaterial(v.comp.T, {}, false); const m2 = new T.Mesh(sphereGeo(64, 36), c2.mat); m2.scale.setScalar(v.comp.r); root.add(m2);
      extras.push({ m: m2, U: c2.U, comp: v.comp });
    }
    let homu = null;
    if (v.homunculus) { homu = makeRaymarch("HOMUNCULUS", q, 0.9); homu.mesh.scale.setScalar(v.homunculus / o.R); homu.mesh.rotation.x = 0.7; root.add(homu.mesh); }
    const inv = new T.Matrix4(), tmp = new T.Vector3(), qq = new T.Quaternion();
    let base = 1;
    return {
      root, kind: "star", glowR: sun ? 7 : 5, color: col, glow, sU: sm.U,
      update(fr) {
        let pul = 1;
        if (v.puls) { pul = 1 + 0.08 * Math.sin(2 * Math.PI * fr.days / v.puls); surf.scale.set(pul, pul, pul * (1 - f)); }
        root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
        sm.U.uCam.value.copy(tmp.copy(fr.cam).applyMatrix4(inv)); sm.U.uA.value = fr.anim;
        sm.U.uBright.value = (sun ? 1.25 : 1.15) * (v.puls ? (0.75 + 0.35 * (pul - 0.92) / 0.16) : 1);
        glow.u.uA.value = fr.anim;
        root.getWorldQuaternion(qq); glow.mesh.quaternion.copy(qq.invert().multiply(fr.camQ));
        for (const e of extras) {
          const ph = 2 * Math.PI * fr.days / e.comp.P, a = e.comp.a;
          const m1 = 1 / (1 + 0.37), m2 = 1 - m1;
          surf.position.set(-Math.cos(ph) * a * m2 * 0.5, -Math.sin(ph) * a * m2 * 0.5, 0);
          e.m.position.set(Math.cos(ph) * a * m1, Math.sin(ph) * a * m1, 0);
          e.U.uCam.value.copy(tmp.copy(fr.cam).applyMatrix4(inv).sub(e.m.position).divideScalar(e.comp.r)); e.U.uA.value = fr.anim;
        }
        if (homu) homu.update(fr, homu.mesh);
      }
    };
  }

  /* ---------- レイマーチの星雲 ---------- */
  const NEB_FS = `
uniform vec3 uCam;uniform float uA;uniform float uBright;uniform float uAl;varying vec3 vP;
void neb(vec3 p,out vec3 em,out float ab){em=vec3(0.);ab=0.;
#if defined(N_ORION)||defined(N_CARINA)
  vec3 c=p-vec3(.15,.05,-.1);float r=length(c);
  float n=fbm(p*1.8+vec3(0.,0.,uA*.002),4);float n2=fbm(p*4.5+n*1.4,3);
  vec3 ha=vec3(1.,.28,.38),oiii=vec3(.3,.85,.95);
  #ifdef N_CARINA
  float dens=clamp(n*.9+.35-r*.6,0.,1.);dens=dens*dens*dens*(.5+.9*max(n2,0.));ha=vec3(1.,.32,.42);oiii=vec3(1.,.62,.42);
  em=mix(ha,oiii,sm(.2,.6,n2))*dens*1.4+vec3(.6,.75,1.)*exp(-r*r*20.)*.4;
  ab=sm(.3,.6,fbm(p*2.5+11.,3))*1.2*sm(1.,.3,r);
  #else
  float dens=clamp(n*.7+.75-r*.95,0.,1.);dens=dens*dens*(.6+.8*max(n2,0.));
  em=mix(ha,oiii,exp(-r*2.2)*.9)*dens*3.4+vec3(.8,.95,1.)*exp(-r*r*60.)*.9;
  ab=sm(.25,.6,fbm(p*2.5+11.,3))*2.*sm(-.1,.5,p.x+p.y*.4)*sm(1.,.4,r);
  #endif
#elif defined(N_EAGLE)
  float r=length(p);float n=fbm(p*2.2,4);float n2=fbm(p*5.+n,3);float dens=clamp(.62+n*.7-r,0.,1.);
  em=mix(vec3(.3,.78,.7),vec3(1.,.5,.36),sm(-.2,.4,n2))*dens*dens*3.4;ab=sm(.3,.65,fbm(p*3.+3.,3))*.45*sm(1.,.4,r);
#elif defined(N_PILLARS)
  float n=fbm(p*3.,4);vec3 q=p+vec3(fbm(p*4.+5.,2),0.,fbm(p*4.+9.,2))*.08;
  float d=1e3;
  vec2 a1=q.xz-vec2(-.42+.12*(q.y+1.),0.);float h1=sm(.5,.4,q.y);d=min(d,length(a1)/(.13*(1.1-.3*q.y))+(1.-h1)*9.);
  vec2 a2=q.xz-vec2(.05+.05*(q.y+1.),.1);float h2=sm(.05,-.05,q.y);d=min(d,length(a2)/(.09*(1.1-.3*q.y))+(1.-h2)*9.);
  vec2 a3=q.xz-vec2(.45,-.1);float h3=sm(-.35,-.45,q.y);d=min(d,length(a3)/(.08)+(1.-h3)*9.);
  float pil=sm(1.,.7,d+n*.25)*sm(-1.05,-.9,q.y);
  float rim=sm(1.15,.95,d+n*.25)-pil;
  float r=length(p);float bg=max(0.,.6+fbm(p*2.,4)*.5-r)*.9;
  em=vec3(.22,.62,.58)*bg*bg*1.6+vec3(1.,.6,.35)*max(rim,0.)*2.2+vec3(.55,.32,.2)*pil*.25;ab=pil*14.;
#elif defined(N_CRAB)
  vec3 q=p/vec3(1.,.72,.72);float r=length(q);float f=clamp(1.-abs(snoise(p*5.5+vec3(0.,0.,uA*.003))),0.,1.);float f2=clamp(1.-abs(snoise(p*11.+3.)),0.,1.);
  float shell=sm(.3,.65,r)*sm(1.,.82,r);
  em=(vec3(1.,.38,.22)*pow(f,9.)*1.6+vec3(1.,.78,.45)*pow(f2,14.)*.9)*shell*1.5+vec3(.45,.6,1.)*exp(-r*r*3.5)*.32*(.7+.3*fbm(p*4.,3));
  ab=pow(f,6.)*shell*.6;
#elif defined(N_RING)
  float rho=length(p.xy);float z=abs(p.z);float n=fbm(p*6.,3);
  float sh=exp(-pow((rho-.62)/.12,2.))*sm(.8,.45,z);float inner=exp(-pow(rho/.45,2.))*sm(.55,.15,z)*.5;
  vec3 c=mix(vec3(.3,.8,.9),vec3(.95,.92,.45),sm(.35,.6,rho));c=mix(c,vec3(1.,.28,.22),sm(.58,.75,rho));
  em=(c*sh*(.75+.4*n)+vec3(.3,.75,.95)*inner+vec3(1.,.3,.25)*exp(-pow((rho-.9)/.08,2.))*.15*sm(.9,.2,z))*.75;
#elif defined(N_HELIX)
  float rho=length(p.xy);float z=abs(p.z);float ang=atan(p.y,p.x);
  float k=sm(.55,.85,snoise(vec3(ang*28.,rho*5.,1.)));float n=fbm(p*5.,3);
  float sh=exp(-pow((rho-.66)/.17,2.))*sm(.7,.3,z);
  vec3 c=mix(vec3(.25,.75,.85),vec3(1.,.3,.25),sm(.55,.8,rho));
  em=(c*sh*(.7+.45*n)+vec3(1.,.4,.3)*k*sh*.6+vec3(.3,.7,.9)*exp(-pow(rho/.45,2.))*.25*sm(.5,.1,z))*.7;
#elif defined(N_REFLECT)
  float r=length(p);float n=fbm(p*3.+vec3(0.,0.,uA*.002),5);float st=fbm(vec3(p.x*9.,p.y*2.,p.z*3.),3);
  float d=max(0.,n*.6+.25+st*.25-r*.8);em=vec3(.38,.55,1.)*d*d*4.;
#elif defined(N_HOMUNCULUS)
  vec3 q=p;float d1=length(q-vec3(0.,0.,.48))-.4;float d2=length(q+vec3(0.,0.,.48))-.4;float d=min(d1,d2);
  float n=fbm(p*9.,3);float shell=exp(-pow((d+.04)/.1,2.))*(.7+.6*n);float skirt=exp(-pow(q.z/.03,2.))*sm(.7,.2,length(q.xy))*(.5+.5*n);
  em=vec3(1.,.62,.4)*shell*1.1+vec3(1.,.5,.4)*skirt*.5;ab=shell*4.*sm(.0,.45,n);
#endif
}
void main(){
  #include <logdepthbuf_fragment>
  vec3 ro=uCam;vec3 rd=normalize(vP-uCam);float b=dot(ro,rd);float c=dot(ro,ro)-1.;float h=b*b-c;if(h<0.)discard;h=sqrt(h);
  float t0=max(-b-h,0.),t1=-b+h;if(t1<=0.)discard;
  float dt=(t1-t0)/float(STEPS);float t=t0+dt*h13(vec3(gl_FragCoord.xy,uA*13.));
  vec3 acc=vec3(0.);float Tr=1.;
  for(int i=0;i<STEPS;i++){vec3 p=ro+rd*t;vec3 em;float ab;neb(p,em,ab);acc+=Tr*em*dt;Tr*=exp(-ab*dt);if(Tr<.02)break;t+=dt;}
  gl_FragColor=vec4(acc*uBright,1.-Tr)*uAl;
}`;
  function makeRaymarch(kind, q, bright) {
    const u = { uCam: { value: new T.Vector3(3, 0, 0) }, uA: { value: 0 }, uBright: { value: bright || 1 }, uAl: { value: 1 } };
    const d = { STEPS: q.hi ? 40 : 24 }; d["N_" + kind] = 1;
    const m = SMat({ vertexShader: PLANET_VS, fragmentShader: NEB_FS, uniforms: u, defines: d, transparent: true, depthWrite: false, side: T.BackSide, ...PREMUL });
    const mesh = new T.Mesh(sphereGeo(32, 20), m); mesh.renderOrder = 4;
    const inv = new T.Matrix4(), tmp = new T.Vector3();
    return { mesh, u, update(fr, me) { me.updateMatrixWorld(true); inv.copy(me.matrixWorld).invert(); u.uCam.value.copy(tmp.copy(fr.cam).applyMatrix4(inv)); u.uA.value = fr.anim; u.uAl.value = fr.alpha === undefined ? 1 : fr.alpha; } };
  }

  /* ---------- 星の点群(星団・星雲の中の星) ---------- */
  const SP_VS = `attribute vec3 aCol;attribute float aLum;uniform float uS;uniform float uGain;uniform float uPR;uniform float uAl;varying vec3 vC;varying float vA;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float d=max(-mv.z,1e-9)/uS;float f=aLum*uGain/(d*d);
  float px=clamp(1.3+2.6*log(1.+f*2.),1.3,9.)*uPR;vA=clamp(f*3.,.06,1.)*1.6*uAl;vC=aCol;gl_PointSize=mv.z<0.?px:0.;gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`;
  const SP_FS = `varying vec3 vC;varying float vA;void main(){
  #include <logdepthbuf_fragment>
  vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);float g=exp(-r*5.)+exp(-r*1.5)*.15;gl_FragColor=vec4(vC*vA*g,1.);}`;
  function starPoints(pos, col, lum, gain) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("aCol", new T.BufferAttribute(col, 3)); g.setAttribute("aLum", new T.BufferAttribute(lum, 1));
    const u = { uS: { value: 1 }, uGain: { value: gain }, uPR: { value: Math.min(window.devicePixelRatio || 1, 2) }, uAl: { value: 1 } };
    const m = SMat({ vertexShader: SP_VS, fragmentShader: SP_FS, uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = 6; return { p, u };
  }
  function clusterStars(n, seed, conc, Trange, giants) {
    const r = rng(seed), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), lum = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = Math.max(1e-4, r()); let rad = conc / Math.sqrt(Math.pow(u, -2 / 3) - 1); rad = Math.min(rad, 1);
      const ct = 2 * r() - 1, ph = 2 * Math.PI * r(), st = Math.sqrt(1 - ct * ct);
      pos[i * 3] = rad * st * Math.cos(ph); pos[i * 3 + 1] = rad * st * Math.sin(ph); pos[i * 3 + 2] = rad * ct;
      let temp = Trange[0] + (Trange[1] - Trange[0]) * Math.pow(r(), 2.2), L = 0.02 + Math.pow(r(), 9) * 2;
      if (giants && r() < 0.03) { temp = 3900 + r() * 600; L = 1.5 + r() * 3; }
      if (giants && r() < 0.004) { temp = 9000 + r() * 4000; L = 0.8; }
      const c = A.tempColor(temp); col.set(c, i * 3); lum[i] = L;
    }
    return { pos, col, lum };
  }
  function makeCluster(o, q) {
    const v = o.v, root = new T.Group();
    const n = Math.round(v.n * (q.hi ? 1 : 0.6));
    let d;
    if (v.s === "globular") d = clusterStars(n, v.seed, 0.12, v.T, true);
    else d = clusterStars(n, v.seed, 0.32, v.T, false);
    if (v.s === "pleiades") { // 主な明るい星
      const br = [[0, 0, 0], [0.25, 0.1, 0.05], [-0.2, 0.15, -0.1], [0.12, -0.22, 0.1], [-0.3, -0.1, 0.05], [0.33, 0.28, -0.05], [-0.1, 0.32, 0.12], [0.05, 0.42, -0.15], [-0.42, 0.05, -0.1]];
      br.forEach((b, i) => { d.pos.set(b, i * 3); d.lum[i] = 30 + (i === 0 ? 30 : 0); d.col.set(A.tempColor(13000), i * 3); });
    }
    const sp = starPoints(d.pos, d.col, d.lum, v.s === "globular" ? 1.2 : 3);
    root.add(sp.p);
    let neb = null;
    if (v.s === "pleiades") { neb = makeRaymarch("REFLECT", q, 1.2); neb.mesh.scale.setScalar(0.9); root.add(neb.mesh); }
    if (v.s === "globular") { const gl = makeGlow([1, 0.85, 0.65], 1.0, 0.22, 0, 0); gl.mesh.scale.setScalar(0.45); gl.u.uK.value = 1; root.add(gl.mesh); d.core = gl; }
    const qq = new T.Quaternion();
    return {
      root, kind: "cluster",
      update(fr) {
        sp.u.uS.value = root.scale.x; sp.u.uAl.value = fr.alpha === undefined ? 1 : fr.alpha;
        if (neb) neb.update(fr, neb.mesh);
        if (d.core) { root.getWorldQuaternion(qq); d.core.mesh.quaternion.copy(qq.invert().multiply(fr.camQ)); }
      }
    };
  }

  function makeNebula(o, q) {
    const s = o.v.s, root = new T.Group();
    const map = { orion: "ORION", eagle: "EAGLE", crab: "CRAB", ring: "RING", helix: "HELIX", carina: "CARINA" };
    const rm = makeRaymarch(map[s], q, s === "ring" || s === "helix" ? 1.1 : 1.0); root.add(rm.mesh);
    const subs = [rm];
    if (s === "eagle") { const pl = makeRaymarch("PILLARS", q, 1.0); pl.mesh.scale.setScalar(0.13); pl.mesh.position.set(0.05, -0.05, 0.05); root.add(pl.mesh); subs.push(pl); }
    let stars = null, pulsar = null;
    if (s === "orion" || s === "carina" || s === "eagle") {
      const d = clusterStars(q.hi ? 500 : 250, s.length * 7, 0.18, [6000, 30000], false);
      for (let i = 0; i < d.pos.length; i++) d.pos[i] = d.pos[i] * 0.55 + (i % 3 === 0 ? 0.12 : i % 3 === 1 ? 0.06 : -0.05);
      if (s === "orion") [[0.12, 0.06, -0.05], [0.13, 0.065, -0.04], [0.115, 0.07, -0.05], [0.125, 0.055, -0.06]].forEach((b, i) => { d.pos.set(b, i * 3); d.lum[i] = 40; d.col.set(A.tempColor(35000), i * 3); });
      stars = starPoints(d.pos, d.col, d.lum, 0.5); root.add(stars.p);
    }
    if (s === "crab") { pulsar = makePulsar(); pulsar.mesh.scale.setScalar(0.08); root.add(pulsar.mesh); }
    if (s === "ring" || s === "helix") { const d = { pos: new Float32Array([0, 0, 0]), col: new Float32Array(A.tempColor(100000)), lum: new Float32Array([8]) }; stars = starPoints(d.pos, d.col, d.lum, 0.6); root.add(stars.p); }
    const qq = new T.Quaternion();
    return {
      root, kind: "nebula",
      update(fr) {
        subs.forEach(r => r.update(fr, r.mesh));
        if (stars) { stars.u.uS.value = root.scale.x; stars.u.uAl.value = fr.alpha === undefined ? 1 : fr.alpha; }
        if (pulsar) { root.getWorldQuaternion(qq); pulsar.mesh.quaternion.copy(qq.invert().multiply(fr.camQ)); pulsar.u.uA.value = fr.anim; }
      }
    };
  }
  const PULSAR_FS = `uniform float uA;varying vec2 vUv;void main(){
  #include <logdepthbuf_fragment>
  vec2 p=vUv*2.-1.;float r=length(p);float a=uA*2.2;vec2 d=vec2(cos(a),sin(a));float along=dot(p,d);float perp=abs(dot(p,vec2(-d.y,d.x)));
  float beam=exp(-perp/(.03+.12*abs(along)))*sm(1.,.1,abs(along))*.9;float core=exp(-r*r*900.)*6.+exp(-r*18.)*.5;
  float torus=exp(-pow((length(p*vec2(1.,2.6))-.32)/.06,2.))*.35;
  gl_FragColor=vec4(vec3(.7,.82,1.)*(beam+core+torus),1.);}`;
  function makePulsar() {
    const u = { uA: { value: 0 } };
    const m = SMat({ vertexShader: GLOW_VS, fragmentShader: PULSAR_FS, uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const mesh = new T.Mesh(planeGeo(), m); mesh.renderOrder = 7; return { mesh, u };
  }

  /* ---------- 銀河(粒子モデル) ---------- */
  const GAL_VS = `attribute vec3 aCol;attribute float aSize;attribute float aKind;attribute float aAlpha;
uniform float uS;uniform float uPx;uniform float uT;uniform float uV;uniform float uPat;uniform float uBar;uniform float uAlpha;uniform float uMax;uniform float uAnim;uniform float uJet;
varying vec3 vC;varying float vA;
void main(){vec3 p=position;float r=length(p.xy);float om=aKind<.5?uV/sqrt(r*r+.004):(aKind<1.5?uPat:(aKind<2.5?uBar:0.));
  if(aKind>2.5&&aKind<3.5){float f=fract(p.z+uAnim*.04);p=vec3(p.xy*f,f*uJet);}
  float a=-om*uT;float c=cos(a),s=sin(a);p.xy=vec2(c*p.x-s*p.y,s*p.x+c*p.y);
  vec4 mv=modelViewMatrix*vec4(p,1.);float d=-mv.z;float px=aSize*uS*uPx/max(d,1e-12);float al=aAlpha*uAlpha;
  al*=1.-smoothstep(uMax*.35,uMax*1.5,px);if(px<1.5){al*=px*px/2.25;px=1.5;}px=min(px,uMax);
  gl_PointSize=d>0.?px:0.;vC=aCol;vA=al;gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`;
  const GAL_FS = `varying vec3 vC;varying float vA;void main(){
  #include <logdepthbuf_fragment>
  vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;float g=exp(-r*4.2);gl_FragColor=vec4(vC*vA*g,1.);}`;
  const DUST_FS = `varying vec3 vC;varying float vA;void main(){
  #include <logdepthbuf_fragment>
  vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;float g=exp(-r*3.);gl_FragColor=vec4(vC*clamp(vA*g,0.,.9),1.);}`;
  function galMaterial(dust) {
    const u = { uS: { value: 1 }, uPx: { value: 800 }, uT: { value: 0 }, uV: { value: 0 }, uPat: { value: 0 }, uBar: { value: 0 }, uAlpha: { value: 1 }, uMax: { value: 48 }, uAnim: { value: 0 }, uJet: { value: 0.3 } };
    const o = { vertexShader: GAL_VS, fragmentShader: dust ? DUST_FS : GAL_FS, uniforms: u, transparent: true, depthWrite: false };
    if (dust) Object.assign(o, { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.OneMinusSrcColorFactor });
    else o.blending = T.AdditiveBlending;
    return { m: SMat(o), u };
  }
  function Buf() { this.p = []; this.c = []; this.s = []; this.k = []; this.a = []; }
  Buf.prototype.add = function (x, y, z, col, size, kind, alpha) { this.p.push(x, y, z); this.c.push(col[0], col[1], col[2]); this.s.push(size); this.k.push(kind); this.a.push(alpha); };
  Buf.prototype.points = function (dust) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.p, 3)); g.setAttribute("aCol", new T.Float32BufferAttribute(this.c, 3));
    g.setAttribute("aSize", new T.Float32BufferAttribute(this.s, 1)); g.setAttribute("aKind", new T.Float32BufferAttribute(this.k, 1)); g.setAttribute("aAlpha", new T.Float32BufferAttribute(this.a, 1));
    const gm = galMaterial(dust); const pts = new T.Points(g, gm.m); pts.frustumCulled = false; pts.renderOrder = dust ? 9 : 8; return { pts, u: gm.u };
  };
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const OLD = [1.0, 0.8, 0.58], OLD2 = [1.0, 0.88, 0.72], YOUNG = [0.62, 0.76, 1.0], HII = [1.0, 0.32, 0.55], DUSTC = [0.45, 0.58, 0.8];

  function genSpiral(P, r, S, D) {
    const N = P.n, arms = P.arms === undefined ? 2 : P.arms, k = Math.tan((P.pitch || 12) * RAD), bul = P.bulge === undefined ? 0.15 : P.bulge;
    const nb = Math.round(N * (0.08 + bul * 0.45)), nd = Math.round(N * 0.36), na = arms ? Math.round(N * 0.42) : 0;
    for (let i = 0; i < nb; i++) { // バルジ
      const u = r(), rr = Math.min(bul * 0.3 * Math.sqrt(u) / (1 - Math.sqrt(u) + 0.08), bul * 1.4 + 0.04), ct = 2 * r() - 1, ph = 2 * Math.PI * r(), st = Math.sqrt(1 - ct * ct);
      S.add(rr * st * Math.cos(ph), rr * st * Math.sin(ph) * (P.bar ? 0.6 : 0.85), rr * ct * 0.55, mixc(OLD, OLD2, r()), 0.014 + 0.02 * rr, 2, 0.028 + 0.03 * (1 - Math.min(1, rr / (bul + 0.01))));
    }
    if (P.bar) for (let i = 0; i < N * 0.06; i++) S.add(gauss(r) * P.bar * 0.5, gauss(r) * P.bar * 0.14, gauss(r) * 0.02, OLD2, 0.02, 2, 0.06);
    for (let i = 0; i < nd; i++) { // 円盤
      const rr = Math.min(-Math.log(1 - r() * 0.985) * 0.27, 1.25), ph = 2 * Math.PI * r();
      S.add(rr * Math.cos(ph), rr * Math.sin(ph), gauss(r) * (r() < 0.85 ? 0.014 : 0.045), mixc(OLD2, [1, 0.95, 0.9], r()), 0.024, 0, 0.05);
    }
    for (let i = 0; i < na; i++) { // 腕
      const j = i % arms; let rr = 0.12 + Math.pow(r(), 0.75) * 0.95;
      let th = j * 2 * Math.PI / arms + Math.log(rr / 0.15) / k;
      if (P.asym) rr *= 1 + 0.22 * Math.cos(th - 1.0);
      const sc = (0.03 + (P.flocc ? 0.07 : 0)) * rr + 0.012, dr = gauss(r) * sc, dth = gauss(r) * sc / rr;
      if (P.flocc && Math.sin(rr * 30 + j * 2 + th) < -0.2 && r() < 0.6) continue;
      const x = (rr + dr) * Math.cos(th + dth), y = (rr + dr) * Math.sin(th + dth), z = gauss(r) * 0.006;
      const young = r() < 0.75;
      S.add(x, y, z, young ? mixc(YOUNG, [1, 1, 1], r() * 0.5) : OLD2, 0.017, 1, young ? 0.09 : 0.06);
      if (r() < 0.07) { const c = r() < 0.5 ? HII : [1, 0.55, 0.7]; for (let h = 0; h < 4; h++) S.add(x + gauss(r) * 0.008, y + gauss(r) * 0.008, z, c, 0.009, 1, 0.22); }
      if (D && r() < 0.5) { const t2 = th + dth - 0.09; D.add((rr + dr * 0.6) * Math.cos(t2), (rr + dr * 0.6) * Math.sin(t2), gauss(r) * 0.004, DUSTC, 0.028, 1, 0.18); }
    }
    if (P.ringR) { // 円環(アンドロメダ)
      for (let i = 0; i < N * 0.08; i++) { const ph = 2 * Math.PI * r(), rr = P.ringR + gauss(r) * 0.07 + 0.05 * Math.sin(ph * 2 + 1); const x = rr * Math.cos(ph), y = rr * Math.sin(ph) * 0.96 + 0.02;
        S.add(x, y, gauss(r) * 0.008, r() < 0.1 ? HII : mixc(YOUNG, [1, 1, 1], r() * 0.4), 0.016, 1, 0.06); if (D && r() < 0.6) D.add(x * 0.985, y * 0.985, gauss(r) * 0.006, DUSTC, 0.035, 1, 0.16); }
    }
    if (P.sb) for (let i = 0; i < N * 0.04; i++) S.add(gauss(r) * 0.06, gauss(r) * 0.03, gauss(r) * 0.02, r() < 0.5 ? HII : [1, 0.95, 0.9], 0.012, 2, 0.15);
    if (P.wind) for (let i = 0; i < N * 0.12; i++) { const z = (r() < 0.5 ? 1 : -1) * Math.pow(r(), 0.7) * 0.85, rho = Math.abs(z) * 0.5 * Math.sqrt(r()) + 0.02, ph = 2 * Math.PI * r();
      S.add(rho * Math.cos(ph) * 0.8, rho * Math.sin(ph) * 0.5, z, [1, 0.25, 0.32], 0.035, 5, 0.045 * (1 - Math.abs(z))); }
    if (P.wind && D) for (let i = 0; i < N * 0.15; i++) { const rr = Math.pow(r(), 0.6) * 0.8, ph = 2 * Math.PI * r(); D.add(rr * Math.cos(ph), rr * Math.sin(ph), gauss(r) * 0.01, DUSTC, 0.03, 0, 0.28); }
    if (P.companion) { // NGC 5195
      for (let i = 0; i < N * 0.1; i++) { const u = r(), rr = Math.min(0.06 * Math.sqrt(u) / (1 - Math.sqrt(u) + 0.05), 0.3), ct = 2 * r() - 1, ph = 2 * Math.PI * r(), st = Math.sqrt(1 - ct * ct);
        S.add(1.05 + rr * st * Math.cos(ph), 0.35 + rr * st * Math.sin(ph), -0.08 + rr * ct * 0.7, OLD, 0.02, 5, 0.07); }
      for (let i = 0; i < N * 0.03; i++) { const t = r(), a = -0.6 + t * 1.7, rr = 0.85 + 0.25 * t; S.add(rr * Math.cos(a) + 0.15 * t, rr * Math.sin(a) * 0.9 + 0.1 * t, -0.04 * t, mixc(YOUNG, OLD2, t), 0.018, 5, 0.05 * (1 - t * 0.5)); }
    }
  }
  function genElliptical(P, r, S, D) {
    const N = P.n, q = P.q || 0.85;
    for (let i = 0; i < N; i++) {
      const u = r(), rr = Math.min(0.08 * Math.sqrt(u) / (1 - Math.sqrt(u) + 0.02), 1.0), ct = 2 * r() - 1, ph = 2 * Math.PI * r(), st = Math.sqrt(1 - ct * ct);
      S.add(rr * st * Math.cos(ph), rr * st * Math.sin(ph) * (0.5 + q * 0.5), rr * ct * q, mixc(OLD, OLD2, r() * 0.6), 0.02 + 0.04 * rr, 0, (0.02 + 0.04 * Math.exp(-rr * 4)) * (1 - rr * 0.8));
    }
    if (P.gc) for (let i = 0; i < P.gc; i++) { const rr = 0.2 + Math.pow(r(), 1.5) * 1.6, ct = 2 * r() - 1, ph = 2 * Math.PI * r(), st = Math.sqrt(1 - ct * ct); S.add(rr * st * Math.cos(ph), rr * st * Math.sin(ph), rr * ct, [1, 0.92, 0.75], 0.004, 5, 0.45); }
    if (P.dustlane && D) { const ca = Math.cos(1.25), sa = Math.sin(1.25);
      for (let i = 0; i < N * 0.3; i++) { const rr = Math.pow(r(), 0.6) * 0.55, ph = 2 * Math.PI * r(); let x = rr * Math.cos(ph), y = rr * Math.sin(ph) * 0.25 + 0.05 * Math.sin(rr * 9), z = gauss(r) * 0.02;
        const yy = y * ca - z * sa, zz = y * sa + z * ca; D.add(x, yy, zz, [0.55, 0.65, 0.85], 0.03, 5, 0.32); if (r() < 0.2) S.add(x, yy * 1.05, zz, YOUNG, 0.012, 5, 0.06); } }
    if (P.jet) for (let i = 0; i < 4000; i++) { const f = r(); S.add(gauss(r) * 0.02, gauss(r) * 0.02, f, [0.55, 0.72, 1.0], 0.012, 3, 0.12 + 0.2 * Math.exp(-f * 3)); }
  }
  function genIrregular(P, r, S, D) {
    const N = P.n, bar = P.bar || 0.4;
    for (let i = 0; i < N * 0.25; i++) S.add(0.15 + gauss(r) * bar * 0.45, gauss(r) * bar * 0.14, gauss(r) * 0.04, mixc(OLD, OLD2, r()), 0.03, 0, 0.06);
    for (let i = 0; i < N * 0.45; i++) { const rr = Math.min(Math.abs(gauss(r)) * 0.42, 1.1), ph = 2 * Math.PI * r(); S.add(rr * Math.cos(ph) * 1.05, rr * Math.sin(ph), gauss(r) * 0.06, mixc(OLD2, YOUNG, r() * 0.7), 0.03, 0, 0.04); }
    const cl = 40; for (let c = 0; c < cl; c++) { const rr = Math.sqrt(r()) * 0.8, ph = 2 * Math.PI * r(), cx = rr * Math.cos(ph), cy = rr * Math.sin(ph), m = Math.round(N * 0.25 / cl);
      for (let i = 0; i < m; i++) S.add(cx + gauss(r) * 0.05, cy + gauss(r) * 0.05, gauss(r) * 0.03, r() < 0.15 ? HII : YOUNG, 0.016, 0, 0.08); }
    if (P.tar) for (let i = 0; i < N * 0.04; i++) S.add(0.42 + gauss(r) * 0.035, 0.28 + gauss(r) * 0.03, gauss(r) * 0.02, r() < 0.6 ? HII : [1, 0.7, 0.8], 0.02, 0, 0.18);
    if (D) for (let i = 0; i < N * 0.08; i++) { const rr = Math.sqrt(r()) * 0.7, ph = 2 * Math.PI * r(); D.add(rr * Math.cos(ph), rr * Math.sin(ph), gauss(r) * 0.03, DUSTC, 0.04, 0, 0.12); }
  }
  function genSombrero(P, r, S, D) {
    const N = P.n;
    for (let i = 0; i < N * 0.55; i++) { const u = r(), rr = Math.min(0.16 * Math.sqrt(u) / (1 - Math.sqrt(u) + 0.03), 0.8), ct = 2 * r() - 1, ph = 2 * Math.PI * r(), st = Math.sqrt(1 - ct * ct);
      S.add(rr * st * Math.cos(ph), rr * st * Math.sin(ph), rr * ct * 0.6, mixc(OLD, OLD2, r()), 0.022 + 0.03 * rr, 2, (0.024 + 0.04 * Math.exp(-rr * 5)) * (1 - rr)); }
    for (let i = 0; i < N * 0.2; i++) { const rr = 0.45 + Math.abs(gauss(r)) * 0.25, ph = 2 * Math.PI * r(); S.add(rr * Math.cos(ph), rr * Math.sin(ph), gauss(r) * 0.01, mixc(OLD2, YOUNG, r() * 0.5), 0.02, 1, 0.05 * (1.2 - rr)); }
    if (D) for (let i = 0; i < N * 0.3; i++) { const rr = 0.62 + gauss(r) * 0.06, ph = 2 * Math.PI * r(); D.add(rr * Math.cos(ph), rr * Math.sin(ph), gauss(r) * 0.008, [0.6, 0.7, 0.85], 0.03, 1, 0.45); }
  }
  /* 天の川銀河(局所座標: x=太陽→銀河中心, 単位=5万光年) */
  function genMilkyWay(n, r, S, D) {
    const k = Math.tan(12 * RAD), r0 = 33200 / 50000, barA = 153 * RAD;
    const cb = Math.cos(barA), sb = Math.sin(barA);
    for (let i = 0; i < n * 0.14; i++) { const x = gauss(r) * 0.11, y = gauss(r) * 0.045, z = gauss(r) * 0.035; S.add(x * cb - y * sb, x * sb + y * cb, z, mixc(OLD, OLD2, r()), 0.012, 2, 0.03); }
    for (let i = 0; i < n * 0.012; i++) S.add(gauss(r) * 0.012, gauss(r) * 0.012, gauss(r) * 0.008, [1, 0.9, 0.75], 0.006, 2, 0.05);
    for (let i = 0; i < n * 0.32; i++) { const rr = Math.min(-Math.log(1 - r() * 0.99) * 0.2 + 0.03, 1.15), ph = 2 * Math.PI * r();
      S.add(rr * Math.cos(ph), rr * Math.sin(ph), gauss(r) * (r() < 0.85 ? 0.006 : 0.03), mixc(OLD2, [1, 0.95, 0.9], r()), 0.014, 0, 0.045); }
    const W = [1, 0.55, 1, 0.55];
    for (let i = 0; i < n * 0.38; i++) {
      const j = Math.floor(r() * 4); if (r() > W[j]) continue;
      const rr = 0.24 + Math.pow(r(), 0.85) * 0.8, th = Math.PI + Math.log(rr / r0) / k + j * Math.PI / 2;
      const sc = 0.022 * (0.6 + rr), dr = gauss(r) * sc, x = (rr + dr) * Math.cos(th + gauss(r) * sc / rr), y = (rr + dr) * Math.sin(th + gauss(r) * sc / rr), z = gauss(r) * 0.004;
      S.add(x, y, z, r() < 0.8 ? mixc(YOUNG, [1, 1, 1], r() * 0.5) : OLD2, 0.01, 1, 0.08);
      if (r() < 0.05) { const c = r() < 0.6 ? HII : [1, 0.6, 0.7]; for (let h = 0; h < 5; h++) S.add(x + gauss(r) * 0.004, y + gauss(r) * 0.004, z, c, 0.006, 1, 0.25); }
      if (D && r() < 0.55) { const t2 = th - 0.07; D.add((rr + dr * 0.5) * Math.cos(t2), (rr + dr * 0.5) * Math.sin(t2), gauss(r) * 0.003, DUSTC, 0.02, 1, 0.2); }
    }
    for (let i = 0; i < n * 0.03; i++) { // オリオン腕(局所腕)
      const rr = 0.47 + r() * 0.13, th = Math.PI + Math.log(rr / 0.5334) / Math.tan(16 * RAD) * 0.9 + gauss(r) * 0.03, sc = 0.02;
      S.add((rr + gauss(r) * sc) * Math.cos(th), (rr + gauss(r) * sc) * Math.sin(th), gauss(r) * 0.004, mixc(YOUNG, [1, 1, 1], r() * 0.5), 0.009, 1, 0.045);
    }
  }
  function makeGalaxy(o, q) {
    const v = o.v, r = rng(v.seed || 1), S = new Buf(), D = new Buf();
    const f = q.thumb ? 0.35 : (q.hi ? 1 : 0.55);
    const P = Object.assign({}, v, { n: Math.round((v.n || 30000) * f) });
    let vrot = v.vrot || 200, R = o.R / A.LY;
    if (v.g === "mw") { genMilkyWay(Math.round(260000 * f), r, S, D); vrot = 230; }
    else if (v.g === "spiral") genSpiral(P, r, S, D);
    else if (v.g === "elliptical" || v.g === "dwarf") genElliptical(P, r, S, D);
    else if (v.g === "irregular") genIrregular(P, r, S, D);
    else if (v.g === "sombrero") genSombrero(P, r, S, D);
    const root = new T.Group();
    const st = S.points(false); root.add(st.pts);
    const ds = D.p.length ? D.points(true) : null; if (ds) root.add(ds.pts);
    const om = vrot * 3.3356 / R; // ラジアン/100万年(局所単位)
    const us = [st.u]; if (ds) us.push(ds.u);
    us.forEach(u => { u.uV.value = v.g === "elliptical" || v.g === "dwarf" ? om * 0.12 : om; u.uPat.value = v.g === "mw" ? om / 0.5334 : om / 0.6; u.uBar.value = om / 0.3; u.uJet.value = v.g === "elliptical" ? 0.35 : 0.3; });
    if (v.g === "mw") us.forEach(u => { u.uPat.value = om / 0.5334; u.uBar.value = om / 0.36; });
    const coreK = v.g === "mw" ? 0.14 : (v.g === "elliptical" ? 0.25 : 0.14);
    let core = null; if (v.g !== "irregular") { core = makeGlow(v.g === "mw" ? [1, 0.85, 0.6] : OLD2, 1, coreK, 0, 0); core.mesh.scale.setScalar(v.g === "elliptical" ? 0.12 : 0.04); core.u.uK.value = 1; root.add(core.mesh); }
    const qq = new T.Quaternion();
    return {
      root, kind: "galaxy", us,
      update(fr) {
        for (const u of us) { u.uS.value = root.scale.x; u.uPx.value = fr.px; u.uT.value = fr.myr; u.uAnim.value = fr.anim; u.uAlpha.value = fr.alpha === undefined ? 1 : fr.alpha; u.uMax.value = fr.maxPx || 48; }
        if (core) { root.getWorldQuaternion(qq); core.mesh.quaternion.copy(qq.invert().multiply(fr.camQ)); core.u.uStrength.value = coreK * (fr.alpha === undefined ? 1 : fr.alpha); }
      }
    };
  }
  G.makeGalaxy = makeGalaxy;

  /* ---------- 銀河団 ---------- */
  function makeGCluster(o, q) {
    const v = o.v, r = rng(v.seed || 3), S = new Buf(), D = null;
    const n = Math.round(v.n * (q.hi ? 1 : 0.6)), Rly = o.R / A.LY, gs = 45000 / Rly;
    const place = (cx, cy, cz, sc, m) => {
      for (let i = 0; i < m; i++) {
        let x, y, z;
        if (v.wall) { const t = r() * 2 - 1; x = t; y = 0.12 * Math.sin(t * 3) + gauss(r) * 0.05; z = gauss(r) * 0.04 + 0.05 * Math.cos(t * 5); }
        else { const u = Math.max(r(), 1e-3), rr = Math.min(sc * 0.25 * Math.sqrt(Math.pow(u, -2 / 3) - 1), sc), ct = 2 * r() - 1, ph = 2 * Math.PI * r(), s2 = Math.sqrt(1 - ct * ct); x = rr * s2 * Math.cos(ph); y = rr * s2 * Math.sin(ph); z = rr * ct; }
        const rr2 = Math.hypot(x, y, z) / sc, ell = r() < Math.exp(-rr2 * 2.5) * 0.9 + 0.1;
        S.add(cx + x, cy + y, cz + z, ell ? mixc(OLD, OLD2, r()) : mixc(YOUNG, [1, 1, 1], r() * 0.5), gs * (0.35 + r() * 0.8), 5, 0.28);
      }
      S.add(cx, cy, cz, OLD2, gs * 3.5, 5, 0.7);
    };
    if (v.bullet) { place(-0.45, 0, 0, 0.45, n * 0.6); place(0.5, 0.05, 0, 0.3, n * 0.4); }
    else if (v.big) { for (let c = 0; c < 6; c++) place(gauss(r) * 0.45, gauss(r) * 0.3, gauss(r) * 0.3, 0.22, n / 6); }
    else place(0, 0, 0, 1, n);
    const root = new T.Group(), st = S.points(false); root.add(st.pts);
    const glows = [];
    const gas = v.bullet ? [[[1, 0.35, 0.6], 0.32, 0.12, 0, 0.4], [[1, 0.35, 0.6], 0.24, 0.3, 0, 0.35], [[0.3, 0.45, 1], 0.5, -0.45, 0, 0.25], [[0.3, 0.45, 1], 0.38, 0.55, 0, 0.22]] : [[v.gas || [0.75, 0.55, 1], v.wall ? 0.0 : 0.6, 0, 0, 0.12]];
    gas.forEach(g => { if (!g[1]) return; const gl = makeGlow(g[0], 1, g[4], 0, 0); gl.u.uK.value = 1; gl.mesh.scale.setScalar(g[1]); gl.mesh.position.set(g[2], g[3], 0); root.add(gl.mesh); glows.push(gl); });
    const qq = new T.Quaternion();
    return {
      root, kind: "gcluster",
      update(fr) {
        const u = st.u; u.uS.value = root.scale.x; u.uPx.value = fr.px; u.uAlpha.value = fr.alpha === undefined ? 1 : fr.alpha;
        root.getWorldQuaternion(qq); qq.invert().multiply(fr.camQ); glows.forEach(g => g.mesh.quaternion.copy(qq));
      }
    };
  }

  /* ---------- ブラックホール ---------- */
  const BH_FS = `
uniform float uK;uniform float uCI;uniform float uPhi;uniform float uA;uniform float uDisk;uniform float uJet;uniform float uAl;varying vec2 vUv;
vec3 diskCol(float rd,float ph,float t){if(rd<3.||rd>uDisk)return vec3(0.);
  float om=1.6/pow(rd,1.5);float a=ph-t*om*6.;float n=fbm(vec3(cos(a)*rd*.55,sin(a)*rd*.55,rd*.35),4);float n2=fbm(vec3(cos(a)*rd*1.6,sin(a)*rd*1.6,rd),3);
  float I=pow(3./rd,1.4)*(.55+.6*n+.25*n2)*sm(3.,3.6,rd)*sm(uDisk,uDisk*.6,rd)*1.4;
  vec3 c=mix(vec3(1.,.42,.12),vec3(1.,.9,.75),sm(uDisk*.6,4.,rd));c=mix(c,vec3(.85,.9,1.),sm(5.,3.,rd)*.6);return c*I;}
void main(){
  #include <logdepthbuf_fragment>
  vec2 p=(vUv*2.-1.)*uK;float cp=cos(-uPhi),sp=sin(-uPhi);p=vec2(cp*p.x-sp*p.y,sp*p.x+cp*p.y);
  float r=length(p);float ci=max(uCI,.04);float si=sqrt(1.-ci*ci);float t=uA;
  vec3 col=vec3(0.);float a=0.;
  float yd=p.y/ci;float rd=length(vec2(p.x,yd));float ph=atan(yd,p.x);
  float dop=pow(1.+.55*si*cos(ph),3.);
  bool hidden=(r<2.6&&yd>0.);
  if(!hidden)col+=diskCol(rd,ph,t)*dop;
  if(r>2.6){float ps=atan(p.y,p.x);float rl=(r-2.6)*1.5+3.;
    float w=mix(sm(-.15,.7,sin(ps)),1.,ci*ci);float w2=sm(-.1,-.7,sin(ps))*.35*(1.-ci);
    float ang=ps;float dl=pow(1.+.55*si*cos(ang),3.);
    col+=diskCol(rl,ang,t)*dl*w*exp(-(r-2.6)*.25)*1.1;col+=diskCol((r-2.6)*3.+3.,-ang,t)*dl*w2;}
  col+=vec3(1.,.85,.7)*exp(-pow((r-2.62)/.045,2.))*.9;
  if(uJet>0.){float jy=abs(p.y);float jet=exp(-abs(p.x)/(.35+.05*jy))*sm(2.5,4.,jy)*exp(-jy/(uK*.6))*(.6+.4*sin(jy*.9-t*4.));col+=vec3(.55,.7,1.)*jet*si*.9;}
  if(r<2.6)a=1.;
  gl_FragColor=vec4(col,a)*uAl;
}`;
  function makeBH(o, q) {
    const v = o.v, K = (v.disk || 12) * 1.5;
    const u = { uK: { value: K }, uCI: { value: 0.3 }, uPhi: { value: 0 }, uA: { value: 0 }, uDisk: { value: v.disk || 12 }, uJet: { value: v.jet ? 1 : 0 }, uAl: { value: 1 } };
    const m = SMat({ vertexShader: GLOW_VS, fragmentShader: BH_FS, uniforms: u, transparent: true, depthWrite: false, ...PREMUL });
    const mesh = new T.Mesh(planeGeo(), m); mesh.renderOrder = 7;
    const root = new T.Group(); mesh.scale.setScalar(K); root.add(mesh);
    const normal = new T.Vector3(0.3, 0.2, 1).normalize();
    const vtmp = new T.Vector3(), ntmp = new T.Vector3(), wp = new T.Vector3(), qq = new T.Quaternion(), qi = new T.Quaternion();
    return {
      root, kind: "bh", normal,
      update(fr) {
        root.getWorldPosition(wp); vtmp.copy(fr.cam).sub(wp).normalize();
        ntmp.copy(normal); const ci = Math.abs(ntmp.dot(vtmp)); u.uCI.value = ci;
        qi.copy(fr.camQ).invert(); const nc = ntmp.clone().applyQuaternion(qi);
        u.uPhi.value = Math.atan2(-nc.x, nc.y); u.uA.value = fr.anim * 0.5; u.uAl.value = fr.alpha === undefined ? 1 : fr.alpha;
        root.getWorldQuaternion(qq); mesh.quaternion.copy(qq.invert().multiply(fr.camQ));
      }
    };
  }
  /* はくちょう座X-1: 青色超巨星 + ガスの流れ + 降着円盤 */
  function makeXBin(o, q) {
    const root = new T.Group();
    const s = makeStar({ id: "hde", R: o.R }, { T: 31000, gran: 0.5 }, q); root.add(s.root);
    const bh = makeBH({ v: { disk: 14 } }, q); bh.root.scale.setScalar(0.035); root.add(bh.root);
    const n = 3000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), lum = new Float32Array(n), r = rng(77);
    for (let i = 0; i < n; i++) { const t = r(); lum[i] = 0.2; col.set([0.7, 0.8, 1.0], i * 3); pos[i * 3] = t; pos[i * 3 + 1] = Math.sin(t * Math.PI) * 0.3; }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("aCol", new T.BufferAttribute(col, 3)); g.setAttribute("aLum", new T.BufferAttribute(lum, 1));
    const sp = starPoints(pos, col, lum, 0.02); root.add(sp.p);
    const sep = 2.15;
    return {
      root, kind: "xbin", normal: bh.normal,
      update(fr) {
        const ph = 2 * Math.PI * fr.days / 5.6, c = Math.cos(ph), sn = Math.sin(ph);
        s.root.position.set(-c * sep * 0.33, -sn * sep * 0.33, 0); bh.root.position.set(c * sep * 0.67, sn * sep * 0.67, 0);
        bh.normal.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new T.Quaternion()));
        for (let i = 0; i < n; i++) { const t = (i / n + fr.anim * 0.02) % 1, a = ph + 0.9 * t * t, rr = (1 - t) * 1.0 + t * 0.1 + Math.sin(i * 12.9898) * 0.03 * (1 - t);
          const sx = -c * sep * 0.33 + c * 1.0, sy = -sn * sep * 0.33 + sn * 1.0;
          pos[i * 3] = sx * (1 - t) + (c * sep * 0.67 + Math.cos(a + 1.6) * rr * 0.3) * t; pos[i * 3 + 1] = sy * (1 - t) + (sn * sep * 0.67 + Math.sin(a + 1.6) * rr * 0.3) * t; pos[i * 3 + 2] = Math.sin(i * 78.233) * 0.02; }
        sp.p.geometry.attributes.position.needsUpdate = true; sp.u.uS.value = root.scale.x;
        s.update(fr); bh.update(fr);
      }
    };
  }
  /* クエーサー: 明るい中心核と両側のジェット */
  const QSO_FS = `uniform float uA;varying vec2 vUv;void main(){
  #include <logdepthbuf_fragment>
  vec2 p=vUv*2.-1.;float r=length(p);float core=exp(-r*r*400.)*4.+exp(-r*22.)*.8+exp(-r*5.)*.15;
  float disk=exp(-pow(p.y/.02,2.))*exp(-abs(p.x)*9.)*.8;float jy=abs(p.y);
  float jet=exp(-abs(p.x)/(.006+.03*jy))*sm(.02,.08,jy)*sm(1.,.6,jy)*(.6+.4*sin(jy*40.-uA*3.));
  gl_FragColor=vec4(vec3(.8,.88,1.)*core+vec3(1.,.8,.6)*disk+vec3(.5,.65,1.)*jet*.7,1.);}`;
  function makeQuasar(o, q) {
    const u = { uA: { value: 0 } }, K = 60;
    const m = SMat({ vertexShader: GLOW_VS, fragmentShader: QSO_FS, uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const mesh = new T.Mesh(planeGeo(), m); mesh.scale.setScalar(K); mesh.renderOrder = 7; const root = new T.Group(); root.add(mesh);
    const qq = new T.Quaternion();
    return { root, kind: "quasar", update(fr) { u.uA.value = fr.anim; root.getWorldQuaternion(qq); mesh.quaternion.copy(qq.invert().multiply(fr.camQ)); } };
  }

  /* ---------- 領域の殻・太陽圏・CMB・宇宙の果て ---------- */
  const SHELL_VS = `varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){vP=position;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`;
  const SHELL_FS = `uniform vec3 uColor;uniform float uOp;uniform float uA;varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){
  #include <logdepthbuf_fragment>
  float f=1.-abs(dot(normalize(vN),normalize(vV)));float g=pow(f,4.)*.7+pow(f,14.)*.9;
  float n=fbm(vP*3.+vec3(0.,0.,uA*.01),3)*.5+.5;gl_FragColor=vec4(uColor*g*uOp*(.7+.6*n),1.);}`;
  function makeShell(o, q, geo) {
    const v = o.v || {}, base = v.void ? 0.25 : 0.3, u = { uColor: { value: new T.Vector3().fromArray(v.c || [0.6, 0.7, 1]) }, uOp: { value: base }, uA: { value: 0 } };
    const m = SMat({ vertexShader: SHELL_VS, fragmentShader: SHELL_FS, uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const mesh = new T.Mesh(geo || new T.SphereGeometry(1, 64, 32), m); mesh.renderOrder = 3; const root = new T.Group(); root.add(mesh);
    return { root, kind: "shell", update(fr) { u.uA.value = fr.anim; u.uOp.value = base * (fr.alpha === undefined ? 1 : fr.alpha); } };
  }
  function makeHelio(o, q) {
    const g = new T.SphereGeometry(1, 96, 48), p = g.attributes.position, nose = new T.Vector3(0, 0, 1);
    for (let i = 0; i < p.count; i++) { const d = new T.Vector3().fromBufferAttribute(p, i).normalize(); const c = d.dot(nose); const r = c > 0 ? 1 : 1 + 1.9 * Math.pow(-c, 1.6); d.multiplyScalar(r); d.x *= 1 + 0.1 * c; p.setXYZ(i, d.x, d.y, d.z); }
    g.computeVertexNormals();
    const sh = makeShell({ v: { c: [0.45, 0.75, 1.0] } }, q, g);
    const ts = makeShell({ v: { c: [0.9, 0.6, 1.0] } }, q, g); ts.root.scale.setScalar(0.75); sh.root.add(ts.root);
    return { root: sh.root, kind: "helio", update(fr) { sh.update(fr); ts.update(fr); } };
  }
  const CMB_FS = `uniform float uOpF;uniform float uOpB;varying vec3 vP;
vec3 planck(float v){vec3 a=vec3(0.,.08,.45),b=vec3(.25,.6,.95),c=vec3(.98,.96,.9),d=vec3(1.,.55,.15),e=vec3(.75,.1,.05);
  if(v<.25)return mix(a,b,v/.25);if(v<.5)return mix(b,c,(v-.25)/.25);if(v<.75)return mix(c,d,(v-.5)/.25);return mix(d,e,(v-.75)/.25);}
void main(){
  #include <logdepthbuf_fragment>
  vec3 d=normalize(vP);float v=.32*snoise(d*3.)+.42*snoise(d*9.+4.)+.38*snoise(d*24.+8.)+.26*snoise(d*60.+2.)+.12*snoise(d*130.);
  v=clamp(v*.55+.5,0.,1.);float op=gl_FrontFacing?uOpF:uOpB;gl_FragColor=vec4(planck(v)*op,op);}`;
  function makeCMB(o, q) {
    const u = { uOpF: { value: 0.2 }, uOpB: { value: 0.92 } };
    const mk = side => SMat({ vertexShader: PLANET_VS, fragmentShader: CMB_FS, uniforms: u, transparent: true, depthWrite: false, side, ...PREMUL });
    const g = new T.SphereGeometry(1, 160, 96);
    const back = new T.Mesh(g, mk(T.BackSide)); back.renderOrder = -50;
    const front = new T.Mesh(g, mk(T.FrontSide)); front.renderOrder = 50;
    const root = new T.Group(); root.add(back); root.add(front);
    return { root, kind: "cmb", update(fr) { const a = fr.alpha === undefined ? 1 : fr.alpha; u.uOpF.value = 0.18 * a; u.uOpB.value = 0.92 * a; } };
  }
  function makeHorizon(o, q) {
    const pts = [];
    for (let la = -75; la <= 75; la += 15) { const z = Math.sin(la * RAD), c = Math.cos(la * RAD); for (let i = 0; i < 96; i++) { const a = i / 96 * 2 * Math.PI, b = (i + 1) / 96 * 2 * Math.PI; pts.push(c * Math.cos(a), c * Math.sin(a), z, c * Math.cos(b), c * Math.sin(b), z); } }
    for (let lo = 0; lo < 180; lo += 15) { const a = lo * RAD; for (let i = 0; i < 96; i++) { const t1 = i / 96 * 2 * Math.PI, t2 = (i + 1) / 96 * 2 * Math.PI; pts.push(Math.cos(t1) * Math.cos(a), Math.cos(t1) * Math.sin(a), Math.sin(t1), Math.cos(t2) * Math.cos(a), Math.cos(t2) * Math.sin(a), Math.sin(t2)); } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    const m = new T.LineBasicMaterial({ color: 0xe8c890, transparent: true, opacity: 0.16, depthWrite: false, blending: T.AdditiveBlending });
    const ls = new T.LineSegments(g, m); const root = new T.Group(); root.add(ls);
    const sh = makeShell({ v: { c: [1.0, 0.82, 0.55] } }, q); root.add(sh.root);
    return { root, kind: "horizon", update(fr) { const a = fr.alpha === undefined ? 1 : fr.alpha; m.opacity = 0.16 * a; sh.update(fr); } };
  }
  function makeOrbitRing(o, q) {
    const pts = []; for (let i = 0; i <= 256; i++) { const a = i / 256 * 2 * Math.PI; pts.push(Math.cos(a), Math.sin(a), 0); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    const m = new T.LineDashedMaterial({ color: new T.Color().fromArray(o.v.c), dashSize: 0.02, gapSize: 0.02, transparent: true, opacity: 0.7, depthWrite: false });
    const l = new T.Line(g, m); l.computeLineDistances(); const root = new T.Group(); root.add(l);
    return { root, kind: "orbitring", update() { } };
  }

  G.makeBody = function (o, q) {
    const v = o.v || {};
    switch (v.t) {
      case "planet": return makePlanet(o, q);
      case "sun": return makeStar(o, { sun: 1 }, q);
      case "star": return makeStar(o, v, q);
      case "galaxy": return makeGalaxy(o, q);
      case "nebula": return makeNebula(o, q);
      case "cluster": return makeCluster(o, q);
      case "gcluster": return makeGCluster(o, q);
      case "bh": return makeBH(o, q);
      case "xbin": return makeXBin(o, q);
      case "quasar": return makeQuasar(o, q);
      case "shell": return makeShell(o, q);
      case "helio": return makeHelio(o, q);
      case "cmb": return makeCMB(o, q);
      case "horizon": return makeHorizon(o, q);
      case "orbitring": return makeOrbitRing(o, q);
      default: return null;
    }
  };

  /* ---------- 小惑星帯・カイパーベルト(シェーダー内でケプラー運動) ---------- */
  const BELT_VS = `attribute vec4 aEl;attribute vec2 aEl2;attribute vec3 aCol;attribute float aSz;
uniform float uDays;uniform float uScale;uniform vec3 uOff;uniform float uAlpha;uniform float uPR;varying vec3 vC;varying float vA;
void main(){float a=aEl.x,e=aEl.y,inc=aEl.z,O=aEl.w,w=aEl2.x;float n=.01720209895/pow(a,1.5);float M=mod(aEl2.y+n*uDays,6.2831853);
  float E=M+.85*e*sign(sin(M)+1e-9);for(int i=0;i<10;i++)E=E-clamp((E-e*sin(E)-M)/(1.-e*cos(E)),-.5,.5);
  float x=a*(cos(E)-e),y=a*sqrt(1.-e*e)*sin(E);
  float cw=cos(w),sw=sin(w),cO=cos(O),sO=sin(O),ci=cos(inc),si=sin(inc);
  vec3 P=vec3(cw*cO-sw*sO*ci,cw*sO+sw*cO*ci,sw*si),Q=vec3(-sw*cO-cw*sO*ci,-sw*sO+cw*cO*ci,cw*si);
  vec3 pos=uOff+(P*x+Q*y)*uScale;vec4 mv=modelViewMatrix*vec4(pos,1.);
  gl_PointSize=mv.z<0.?aSz*uPR:0.;vC=aCol;vA=uAlpha;gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`;
  const BELT_FS = `varying vec3 vC;varying float vA;void main(){
  #include <logdepthbuf_fragment>
  vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;gl_FragColor=vec4(vC*vA*exp(-r*3.),1.);}`;
  G.makeBelts = function (q, jupiterM0) {
    const r = rng(2024), el = [], el2 = [], col = [], sz = [];
    const push = (a, e, i, O, w, M, c, s) => { el.push(a, e, i, O); el2.push(w, M); col.push(c[0], c[1], c[2]); sz.push(s); };
    const gaps = [[2.502, 0.025], [2.825, 0.015], [2.958, 0.012], [3.279, 0.03]];
    const nA = q.hi ? 14000 : 7000;
    for (let k = 0; k < nA; k++) {
      let a; do { a = 2.1 + r() * 1.25; } while (gaps.some(g => Math.abs(a - g[0]) < g[1] * (0.7 + r() * 0.6)) || r() > Math.exp(-Math.pow((a - 2.75) / 0.45, 2)) + 0.25);
      const c = r() < 0.45 ? [0.62, 0.55, 0.48] : (r() < 0.5 ? [0.5, 0.48, 0.46] : [0.66, 0.62, 0.55]);
      push(a, Math.abs(gauss(r)) * 0.09, Math.abs(gauss(r)) * 8 * RAD, r() * 6.283, r() * 6.283, r() * 6.283, c, 1.3 + r() * 1.2);
    }
    for (let k = 0; k < (q.hi ? 800 : 400); k++) push(3.97 + gauss(r) * 0.03, 0.15 + r() * 0.1, r() * 15 * RAD, r() * 6.283, r() * 6.283, r() * 6.283, [0.55, 0.5, 0.45], 1.3);
    const lamJ = (34.40 + 3034.746 * 0 / 36525) * RAD;
    for (let k = 0; k < (q.hi ? 3000 : 1500); k++) { const side = r() < 0.55 ? 1 : -1, O = r() * 6.283, w = r() * 6.283, lam = lamJ + side * Math.PI / 3 + gauss(r) * 0.25;
      push(5.2026 + gauss(r) * 0.03, Math.abs(gauss(r)) * 0.06, Math.abs(gauss(r)) * 12 * RAD, O, w, lam - O - w, [0.5, 0.45, 0.42], 1.4); }
    const nK = q.hi ? 9000 : 4500;
    for (let k = 0; k < nK; k++) {
      const t = r(); let a, e, i;
      if (t < 0.55) { a = 42 + r() * 5.5; e = Math.abs(gauss(r)) * 0.05; i = Math.abs(gauss(r)) * 3; }
      else if (t < 0.75) { a = 39.4 + gauss(r) * 0.15; e = 0.1 + r() * 0.2; i = Math.abs(gauss(r)) * 10; }
      else { a = 50 + Math.pow(r(), 2) * 80; e = 0.25 + r() * 0.35; i = Math.abs(gauss(r)) * 15; }
      push(a, e, i * RAD, r() * 6.283, r() * 6.283, r() * 6.283, r() < 0.5 ? [0.62, 0.7, 0.85] : [0.75, 0.62, 0.55], 1.3 + r());
    }
    const g = new T.BufferGeometry(), N = el.length / 4;
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute("aEl", new T.Float32BufferAttribute(el, 4)); g.setAttribute("aEl2", new T.Float32BufferAttribute(el2, 2));
    g.setAttribute("aCol", new T.Float32BufferAttribute(col, 3)); g.setAttribute("aSz", new T.Float32BufferAttribute(sz, 1));
    const u = { uDays: { value: 0 }, uScale: { value: 1 }, uOff: { value: new T.Vector3() }, uAlpha: { value: 1 }, uPR: { value: Math.min(window.devicePixelRatio || 1, 2) } };
    const m = SMat({ vertexShader: BELT_VS, fragmentShader: BELT_FS, uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const pts = new T.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 2;
    // オールトの雲(静止)
    const no = q.hi ? 16000 : 8000, op = new Float32Array(no * 3), oc = new Float32Array(no * 3), ol = new Float32Array(no);
    for (let k = 0; k < no; k++) { const rr = 2000 * Math.pow(50, Math.pow(r(), 0.7)), ct = 2 * r() - 1, ph = 2 * Math.PI * r(), st = Math.sqrt(1 - ct * ct);
      const flat = rr < 20000 ? 0.5 : 1; op[k * 3] = rr * st * Math.cos(ph); op[k * 3 + 1] = rr * st * Math.sin(ph); op[k * 3 + 2] = rr * ct * flat; oc.set([0.6, 0.72, 0.95], k * 3); ol[k] = 1; }
    const og = new T.BufferGeometry(); og.setAttribute("position", new T.BufferAttribute(op, 3)); og.setAttribute("aCol", new T.BufferAttribute(oc, 3));
    const om = SMat({ vertexShader: `attribute vec3 aCol;uniform float uAlpha;uniform float uPR;varying vec3 vC;varying float vA;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=mv.z<0.?1.6*uPR:0.;vC=aCol;vA=uAlpha;gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`, fragmentShader: BELT_FS, uniforms: { uAlpha: { value: 1 }, uPR: { value: Math.min(window.devicePixelRatio || 1, 2) } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const oort = new T.Points(og, om); oort.frustumCulled = false;
    return { pts, u, oort, ou: om.uniforms };
  };

  /* ---------- 背景の星空(地球から見た全天、HYG) と天の川の帯 ---------- */
  const SKY_VS = `attribute vec3 aCol;attribute float aMag;uniform float uFade;uniform float uPR;varying vec3 vC;varying float vA;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float b=pow(10.,-.4*(aMag-6.5));
  float px=clamp(1.1+1.35*log(1.+b*.6),1.1,7.5);vA=clamp(.28+b*.05,0.,2.6)*uFade;gl_PointSize=px*uPR;vC=aCol;gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`;
  const SKY_FS = `varying vec3 vC;varying float vA;void main(){
  #include <logdepthbuf_fragment>
  vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;gl_FragColor=vec4(vC*vA*(exp(-r*6.)+exp(-r*1.6)*.12),1.);}`;
  const BAND_FS = `uniform vec3 uGX;uniform vec3 uGY;uniform vec3 uGZ;uniform float uFade;uniform vec3 uM31;uniform vec3 uLMC;uniform vec3 uSMC;uniform sampler2D uMW;uniform float uMWOn;varying vec3 vP;
void main(){
  #include <logdepthbuf_fragment>
  vec3 d=normalize(vP);float b=asin(clamp(dot(d,uGZ),-1.,1.));float l=atan(dot(d,uGY),dot(d,uGX));
  float w=.13+.05*cos(l);float band=exp(-pow(b/w,2.))*(.55+.45*cos(l*.5)*cos(l*.5));
  float bulge=exp(-(l*l/.18+b*b/.03))*1.3;float n=fbm(d*7.,5)*.5+.5;float n2=fbm(d*22.,3)*.5+.5;
  float rift=exp(-pow((b-.035-.02*sin(l*3.))/.025,2.))*sm(1.5,.6,l)*sm(-.4,0.,l)*.85;
  float I=(band*(.45+.8*n)*(.7+.4*n2)+bulge*(.6+.5*n))*(1.-rift*.9);
  vec3 col=mix(vec3(.62,.68,.95),vec3(1.,.85,.66),sm(1.2,0.,abs(l))*.85)*I*.085;
  col+=vec3(.95,.9,.85)*exp(-pow(acos(clamp(dot(d,uM31),-1.,1.))/.03,2.))*.12;
  col+=vec3(.85,.85,.95)*(exp(-pow(acos(clamp(dot(d,uLMC),-1.,1.))/.07,2.))*.12+exp(-pow(acos(clamp(dot(d,uSMC),-1.,1.))/.04,2.))*.08);
  col+=vec3(.006,.006,.016)*(.6+.4*fbm(d*2.,3));
  #ifdef MWTEX
  if(uMWOn>.5){ // 実際に撮影された天の川の全天写真(銀河座標。中央が銀河中心、左へ向かって銀経が増える)
    vec2 uv=vec2(fract(.5-l/(2.*PI)),.5-b/PI),uv2=vec2(fract(uv.x+.5),uv.y);vec2 dx=dFdx(uv),dy=dFdy(uv),dx2=dFdx(uv2),dy2=dFdy(uv2);
    if(abs(dx.x)+abs(dy.x)>abs(dx2.x)+abs(dy2.x)){dx.x=dx2.x;dy.x=dy2.x;}
    vec3 t=texture2DGradEXT(uMW,uv,dx,dy).rgb;col=pow(t,vec3(1.45))*.62+vec3(.002,.002,.005);
  }
  #endif
  gl_FragColor=vec4(col*uFade,1.);
}`;
  /* ---------- 深宇宙天体の実写真(地球から見た向きに置く板) ---------- */
  const PHOTO_FS = `uniform sampler2D uMap;uniform float uAl;varying vec2 vUv;void main(){
  #include <logdepthbuf_fragment>
  vec3 c=texture2D(uMap,vec2(vUv.x,1.-vUv.y)).rgb;gl_FragColor=vec4(c*uAl,1.);}`;
  G.makePhoto = function (ph) {
    const u = { uMap: { value: null }, uAl: { value: 0 } };
    const mesh = new T.Mesh(planeGeo(), SMat({ vertexShader: GLOW_VS, fragmentShader: PHOTO_FS, uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    mesh.renderOrder = 8; mesh.frustumCulled = false; mesh.visible = false;
    const P = { mesh, u, ready: false };
    loadTex(ph.f, tex => { tex.wrapS = T.ClampToEdgeWrapping; u.uMap.value = tex; P.ready = true; });
    return P;
  };

  G.makeSky = function () {
    const S = window.STARDATA, bin = atob(S.sky), n = S.skyN, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), mag = new Float32Array(n);
    const dv = new DataView(new ArrayBuffer(bin.length)); for (let i = 0; i < bin.length; i++) dv.setUint8(i, bin.charCodeAt(i));
    for (let i = 0; i < n; i++) {
      const ra = dv.getUint16(i * 6, true) / 65535 * 24, dec = dv.getInt16(i * 6 + 2, true) / 32767 * 90, m = dv.getUint8(i * 6 + 4) / 25 - 2, ci = dv.getUint8(i * 6 + 5) / 80 - 0.5;
      const d = A.radecDir(ra, dec); pos[i * 3] = d[0] * 1e7; pos[i * 3 + 1] = d[1] * 1e7; pos[i * 3 + 2] = d[2] * 1e7;
      const c = A.tempColor(A.bvTemp(ci)); col.set([c[0] * 0.85 + 0.15, c[1] * 0.85 + 0.15, c[2] * 0.85 + 0.15], i * 3); mag[i] = m;
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("aCol", new T.BufferAttribute(col, 3)); g.setAttribute("aMag", new T.BufferAttribute(mag, 1));
    const u = { uFade: { value: 1 }, uPR: { value: Math.min(window.devicePixelRatio || 1, 2) } };
    const pts = new T.Points(g, SMat({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    pts.frustumCulled = false; pts.renderOrder = -90;
    const bu = { uGX: { value: new T.Vector3().fromArray(A.GX) }, uGY: { value: new T.Vector3().fromArray(A.GY) }, uGZ: { value: new T.Vector3().fromArray(A.GZ) }, uFade: { value: 1 },
      uM31: { value: new T.Vector3().fromArray(A.radecDir(0.7123, 41.2692)) }, uLMC: { value: new T.Vector3().fromArray(A.radecDir(5.3928, -69.7561)) }, uSMC: { value: new T.Vector3().fromArray(A.radecDir(0.8791, -72.8286)) } };
    bu.uMW = { value: null }; bu.uMWOn = { value: 0 };
    const band = new T.Mesh(sphereGeo(96, 48), SMat({ vertexShader: PLANET_VS, fragmentShader: BAND_FS, uniforms: bu, defines: G.texOK ? { MWTEX: 1 } : {}, extensions: { derivatives: true, shaderTextureLOD: true }, side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    if (G.texOK) { loadTex("milkyway-2k.jpg", tex => { if (bu.uMWOn.value < 2) { bu.uMW.value = tex; bu.uMWOn.value = 1; } });
      loadTex("milkyway-4k.jpg", tex => { bu.uMW.value = tex; bu.uMWOn.value = 2; }); }
    band.scale.setScalar(2e7); band.renderOrder = -100; band.frustumCulled = false;
    const root = new T.Group(); root.add(band); root.add(pts);
    return { root, setFade(f) { u.uFade.value = f; bu.uFade.value = f; } };
  };

  /* ---------- 太陽近傍の恒星(3D, HYG) ---------- */
  const NEAR_VS = `attribute float aM;attribute vec3 aCol;uniform vec3 uCam;uniform float uSc;uniform float uLim;uniform float uFade;uniform float uPR;varying vec3 vC;varying float vA;
void main(){vec3 rel=position-uCam;float dly=max(length(rel),1e-6);vec3 dir=rel/dly;float sd=min(dly*uSc,1e6);
  float m=aM+5.*log(max(dly/3.2616,1e-7))/log(10.)-5.;float k=uLim-m;
  float px=1.2+clamp(k*.42,0.,5.);vA=sm(-.4,.6,k)*clamp(.1+k*.16,0.,1.1)*uFade;
  vec4 mv=viewMatrix*vec4(dir*sd,1.);gl_PointSize=mv.z<0.?px*uPR:0.;vC=aCol;gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`;
  G.makeNearStars = function (exclude) {
    const S = window.STARDATA, bin = atob(S.near), n = S.nearN, sc = S.nearScale;
    const dv = new DataView(new ArrayBuffer(bin.length)); for (let i = 0; i < bin.length; i++) dv.setUint8(i, bin.charCodeAt(i));
    const pos = [], col = [], mag = [];
    for (let i = 0; i < n; i++) {
      const x = dv.getInt16(i * 8, true) * sc, y = dv.getInt16(i * 8 + 2, true) * sc, z = dv.getInt16(i * 8 + 4, true) * sc, M = dv.getUint8(i * 8 + 6) / 10 - 12, ci = dv.getUint8(i * 8 + 7) / 80 - 0.5;
      if (exclude && exclude.some(e => Math.hypot(e[0] - x, e[1] - y, e[2] - z) < 0.03 * e[3] + 0.2)) continue;
      pos.push(x, y, z); const c = A.tempColor(A.bvTemp(ci)); col.push(c[0] * 0.85 + 0.15, c[1] * 0.85 + 0.15, c[2] * 0.85 + 0.15); mag.push(M);
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("aCol", new T.Float32BufferAttribute(col, 3)); g.setAttribute("aM", new T.Float32BufferAttribute(mag, 1));
    const u = { uCam: { value: new T.Vector3() }, uSc: { value: 1 }, uLim: { value: 6.5 }, uFade: { value: 1 }, uPR: { value: Math.min(window.devicePixelRatio || 1, 2) } };
    const pts = new T.Points(g, SMat({ vn: true, vertexShader: NEAR_VS, fragmentShader: SKY_FS, uniforms: u, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    pts.frustumCulled = false; pts.renderOrder = -80; pts.matrixAutoUpdate = false;
    return { pts, u, count: pos.length / 3 };
  };

  /* ---------- 宇宙の大規模構造(模式) ---------- */
  G.makeWeb = function (q, anchors) {
    const r = rng(1234), S = new Buf(), GLYm = 1; // 単位: 10億光年
    const nodes = anchors.map(a => a.slice()), Rloc = 1.6;
    const nn = q.hi ? 520 : 320;
    for (let i = 0; i < nn; i++) { let x, y, z; do { x = (r() * 2 - 1) * Rloc; y = (r() * 2 - 1) * Rloc; z = (r() * 2 - 1) * Rloc; } while (x * x + y * y + z * z > Rloc * Rloc); nodes.push([x, y, z]); }
    const voidC = A.radec(14.8333, 46, 0.7), voidR = 0.165;
    const inVoid = (x, y, z) => Math.hypot(x - voidC[0], y - voidC[1], z - voidC[2]) < voidR * (0.8 + r() * 0.3);
    const per = q.hi ? 70 : 40;
    const col = d => { const t = Math.min(1, d / 1.6); return mixc([0.75, 0.82, 1.0], [1.0, 0.88, 0.7], t); };
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i], ds = nodes.map((b, j) => [j, (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2]).sort((x, y) => x[1] - y[1]).slice(1, 4);
      for (const [j] of ds) { if (j < i && r() < 0.5) continue; const b = nodes[j], L = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); const m = Math.round(per * Math.min(L / 0.15, 2.5));
        for (let k = 0; k < m; k++) { const t = r(), sc = 0.006 + 0.03 * L * Math.sin(t * Math.PI) * 0.4; const x = a[0] + (b[0] - a[0]) * t + gauss(r) * sc, y = a[1] + (b[1] - a[1]) * t + gauss(r) * sc, z = a[2] + (b[2] - a[2]) * t + gauss(r) * sc;
          if (inVoid(x, y, z)) continue; const d = Math.hypot(x, y, z); S.add(x, y, z, col(d), 0.0035, 5, 0.32); } }
      for (let k = 0; k < per * 0.6; k++) { const sc = 0.01; S.add(a[0] + gauss(r) * sc, a[1] + gauss(r) * sc, a[2] + gauss(r) * sc, [1, 0.92, 0.8], 0.004, 5, 0.45); }
    }
    // 遠方(赤方偏移で色が変わる)
    const nd = q.hi ? 2600 : 1500;
    for (let i = 0; i < nd; i++) {
      const d = 1.6 + Math.pow(r(), 0.75) * 33, ct = 2 * r() - 1, ph = 2 * Math.PI * r(), st = Math.sqrt(1 - ct * ct), cx = d * st * Math.cos(ph), cy = d * st * Math.sin(ph), cz = d * ct;
      const t = Math.min(1, (d - 1.6) / 32), c = mixc(mixc([1, 0.9, 0.75], [1, 0.62, 0.35], Math.min(1, t * 1.6)), [0.9, 0.3, 0.2], Math.max(0, t * 1.6 - 0.6));
      const m = 22, sc = 0.04 + d * 0.004;
      for (let k = 0; k < m; k++) { const ax = gauss(r), ay = gauss(r), az = gauss(r); const f = r(); S.add(cx + ax * sc * (0.3 + f), cy + ay * sc * 0.3, cz + az * sc * (0.3 + (1 - f)), c, 0.02 + d * 0.0015, 5, 0.3 * (1 - t * 0.6)); }
    }
    const st = S.points(false);
    return { pts: st.pts, u: st.u };
  };

  /* ---------- 遠方天体などの点マーカー ---------- */
  const MK_VS = `attribute vec3 aCol;attribute float aSz;attribute float aA;attribute float aKind;varying vec3 vC;varying float vA;varying float vK;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=mv.z<0.?aSz:0.;vC=aCol;vA=aA;vK=aKind;gl_Position=projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}`;
  const MK_FS = `varying vec3 vC;varying float vA;varying float vK;void main(){
  #include <logdepthbuf_fragment>
  vec2 p=gl_PointCoord*2.-1.;float r=length(p);float v=0.;
  if(vK<.5){v=exp(-r*r*40.)*2.2+exp(-r*6.)*.35+(exp(-abs(p.x)*60.)*exp(-abs(p.y)*4.)+exp(-abs(p.y)*60.)*exp(-abs(p.x)*4.))*.35;}
  else if(vK<1.5){v=exp(-r*r*8.)*1.2+exp(-r*3.)*.2;}
  else if(vK<2.5){float d=abs(p.x)+abs(p.y);v=sm(.62,.5,d)*sm(.32,.44,d)*1.6+exp(-r*r*60.)*1.5;}
  else{v=exp(-r*r*14.)*1.6;}
  gl_FragColor=vec4(vC*v*vA,1.);}`;
  G.makeMarkers = function (max) {
    const g = new T.BufferGeometry();
    const P = new Float32Array(max * 3), C = new Float32Array(max * 3), S = new Float32Array(max), Al = new Float32Array(max), K = new Float32Array(max);
    g.setAttribute("position", new T.BufferAttribute(P, 3)); g.setAttribute("aCol", new T.BufferAttribute(C, 3)); g.setAttribute("aSz", new T.BufferAttribute(S, 1)); g.setAttribute("aA", new T.BufferAttribute(Al, 1)); g.setAttribute("aKind", new T.BufferAttribute(K, 1));
    const pts = new T.Points(g, SMat({ vertexShader: MK_VS, fragmentShader: MK_FS, uniforms: {}, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    pts.frustumCulled = false; pts.renderOrder = 20;
    let n = 0;
    return {
      pts, reset() { n = 0; },
      add(x, y, z, c, size, a, kind) { if (n >= max) return; P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z; C[n * 3] = c[0]; C[n * 3 + 1] = c[1]; C[n * 3 + 2] = c[2]; S[n] = size; Al[n] = a; K[n] = kind; n++; },
      commit() { g.setDrawRange(0, n); for (const k of ["position", "aCol", "aSz", "aA", "aKind"]) g.attributes[k].needsUpdate = true; }
    };
  };

  /* ---------- ブルームと色調整 ---------- */
  const Q_VS = "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}";
  G.Post = function (renderer, hi) {
    const gl = renderer.getContext();
    const half = renderer.capabilities.isWebGL2 || renderer.extensions.has("OES_texture_half_float");
    const type = half && (renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float")) ? T.HalfFloatType : T.UnsignedByteType;
    const mk = (w, h, ms) => { const t = new T.WebGLRenderTarget(w, h, { type, depthBuffer: !!ms, samples: ms && hi && renderer.capabilities.isWebGL2 ? 4 : 0 }); t.texture.minFilter = T.LinearFilter; t.texture.magFilter = T.LinearFilter; return t; };
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); qs.add(quad); quad.frustumCulled = false;
    const bright = new T.ShaderMaterial({ vertexShader: Q_VS, uniforms: { t: { value: null } }, fragmentShader: "uniform sampler2D t;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb;float l=max(max(c.r,c.g),c.b);gl_FragColor=vec4(c*max(l-.75,0.)/max(l,1e-4),1.);}" });
    const blur = new T.ShaderMaterial({ vertexShader: Q_VS, uniforms: { t: { value: null }, dir: { value: new T.Vector2() } }, fragmentShader: "uniform sampler2D t;uniform vec2 dir;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb*.227027;c+=texture2D(t,vUv+dir*1.3846).rgb*.316216;c+=texture2D(t,vUv-dir*1.3846).rgb*.316216;c+=texture2D(t,vUv+dir*3.2308).rgb*.070270;c+=texture2D(t,vUv-dir*3.2308).rgb*.070270;gl_FragColor=vec4(c,1.);}" });
    const comp = new T.ShaderMaterial({ vertexShader: Q_VS, uniforms: { s: { value: null }, b1: { value: null }, b2: { value: null }, b3: { value: null }, k: { value: 1 }, seed: { value: 0 } },
      fragmentShader: `uniform sampler2D s,b1,b2,b3;uniform float k;uniform float seed;varying vec2 vUv;
float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453);}
void main(){vec3 c=texture2D(s,vUv).rgb;vec3 b=texture2D(b1,vUv).rgb*.55+texture2D(b2,vUv).rgb*.55+texture2D(b3,vUv).rgb*.7;c+=b*k;
  vec3 o=c/(1.+max(c-vec3(.85),0.)*1.2);float l=max(max(o.r,o.g),o.b);if(l>1.)o=mix(o/l,vec3(1.),clamp((l-1.)*.4,0.,1.));
  float lum=dot(o,vec3(.299,.587,.114));o+=vec3(.007,.005,.018)*(1.-sm(0.,.25,lum));
  vec2 q=vUv-.5;o*=1.-.28*pow(length(q)*1.35,2.6);o+=(hh(vUv*1000.)-.5)/255.;gl_FragColor=vec4(o,1.);}`.replace("uniform sampler2D s,b1,b2,b3;", "uniform sampler2D s,b1,b2,b3;float sm(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}") });
    let rt, a1, c1, a2, c2, a3, c3, W = 0, H = 0;
    const self = {
      enabled: true, strength: 1,
      setSize(w, h) {
        if (w === W && h === H) return; W = w; H = h; [rt, a1, c1, a2, c2, a3, c3].forEach(t => t && t.dispose());
        rt = mk(w, h, true); const s = hi ? 2 : 4;
        a1 = mk(w / s | 0, h / s | 0); c1 = mk(w / s | 0, h / s | 0); a2 = mk(w / s / 2 | 0, h / s / 2 | 0); c2 = mk(w / s / 2 | 0, h / s / 2 | 0); a3 = mk(w / s / 4 | 0, h / s / 4 | 0); c3 = mk(w / s / 4 | 0, h / s / 4 | 0);
      },
      pass(m, target) { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, qc); },
      blurInto(src, tmp, dst) {
        blur.uniforms.t.value = src.texture; blur.uniforms.dir.value.set(1 / src.width, 0); this.pass(blur, tmp);
        blur.uniforms.t.value = tmp.texture; blur.uniforms.dir.value.set(0, 1 / src.height); this.pass(blur, dst);
      },
      render(scene, camera) {
        if (!this.enabled) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
        renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
        bright.uniforms.t.value = rt.texture; this.pass(bright, a1);
        this.blurInto(a1, c1, a1);
        blur.uniforms.t.value = a1.texture; blur.uniforms.dir.value.set(0, 0); this.pass(blur, a2); this.blurInto(a2, c2, a2);
        blur.uniforms.t.value = a2.texture; blur.uniforms.dir.value.set(0, 0); this.pass(blur, a3); this.blurInto(a3, c3, a3); this.blurInto(a3, c3, a3);
        comp.uniforms.s.value = rt.texture; comp.uniforms.b1.value = a1.texture; comp.uniforms.b2.value = a2.texture; comp.uniforms.b3.value = a3.texture; comp.uniforms.k.value = this.strength; comp.uniforms.seed.value = (comp.uniforms.seed.value + 1.37) % 100;
        this.pass(comp, null);
      }
    };
    return self;
  };

  window.GFX = G;
})();
