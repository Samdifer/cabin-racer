import * as THREE from "three";
import { lamps, shared, SUN } from "./light";
export interface ViewFx { indoor?: boolean; rect: [number, number, number, number]; cam: THREE.PerspectiveCamera; rush: number; heat: number; flash: number; /** Snow on the glass, 0 to 1, and which pattern. */ splash: number; seed: number; sonic: number; /** What is drawn over the haze. */ air: THREE.Scene; wake: THREE.Object3D }
const VERT = "varying vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy,0.,1.); }";
/** Own small pipeline: scene in HDR, haze and sky from depth, bloom, then grade with speed blur. Runs per view so two cameras share one frame. */
export class Post {
  scene: THREE.WebGLRenderTarget; private hazed: THREE.WebGLRenderTarget; private mips: THREE.WebGLRenderTarget[] = []; private quad: THREE.Mesh; private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private world = new THREE.Scene();
  private haze: THREE.ShaderMaterial; private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private grade: THREE.ShaderMaterial;
  get depth() { return this.scene.depthTexture as THREE.DepthTexture; }
  constructor(private r: THREE.WebGLRenderer, samples: number) {
    // The post passes only sample RGB. Pack HDR into four bytes on capable GPUs.
    const hdr = r.extensions.has("EXT_color_buffer_float")
      ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } as const
      : { type: THREE.HalfFloatType } as const;
    const t = () => new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: false });
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...hdr, samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) }); this.hazed = t(); for (let i = 0; i < 4; i++) this.mips.push(t());
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    this.haze = mat(`varying vec2 uv0; uniform sampler2D tC; uniform highp sampler2D tD; uniform vec4 rect; uniform mat4 inv; uniform vec3 eye, sun; uniform float night, time, clear, storm; uniform bool indoor; uniform vec4 lampPos[2], lampDir[2];
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ return n2(p)*.5+n2(p*2.1+3.)*.27+n2(p*4.3+9.)*.15+n2(p*8.7)*.08; }
      float fbm3(vec2 p){ return n2(p)*.55+n2(p*2.1+3.)*.30+n2(p*4.3+9.)*.15; }
      vec3 sky(vec3 d){ float y = max(d.y,0.), s = max(dot(d,sun),0.);
        vec3 day = vec3(0.);
        if(night<.999){
          day = mix(vec3(.98,.60,.36),vec3(.62,.58,.70),smoothstep(0.,.16,y)); day = mix(day,vec3(.16,.31,.60),smoothstep(.08,.65,y)); day = mix(mix(day,vec3(.46,.50,.72),.55*(1.-smoothstep(-.6,.5,dot(d.xz,sun.xz)))),day,smoothstep(.0,.5,y));
          day += vec3(1.,.52,.20)*pow(s,7.)*.5+vec3(1.,.75,.42)*pow(s,60.)*1.1+vec3(1.,.9,.7)*smoothstep(.9990,.9994,s)*26.;
          vec3 blue = mix(vec3(.66,.80,.98),vec3(.10,.27,.68),smoothstep(0.,.55,y))+vec3(1.,.93,.80)*(pow(s,9.)*.22+pow(s,90.)*.9+smoothstep(.9990,.9994,s)*26.); day = mix(day,blue,clear);
          if(d.y>.015){ vec2 q = d.xz/(d.y+.16); float c = smoothstep(.50,.82,fbm(q*1.3+vec2(time*.004,0.)))*smoothstep(.015,.14,d.y); day = mix(day, mix(mix(vec3(.62,.50,.62),vec3(1.25,.74,.48),pow(s,2.)*.8+.2),vec3(1.05,1.08,1.15),clear), c*mix(.75,.5,clear)); }
        }
        vec3 nt = vec3(0.);
        if(night>.001){
          nt = mix(vec3(.055,.085,.17),vec3(.008,.014,.045),smoothstep(0.,.5,y)); nt += vec3(.6,.7,1.)*(pow(s,40.)*.12+smoothstep(.9993,.9996,s)*7.);
          if(d.y>.02){ vec2 q = floor(d.xz/(d.y+.35)*230.); nt += step(.9972,h(q))*h(q+4.)*vec3(.8,.9,1.)*smoothstep(.02,.25,d.y); float a = d.x*3.+n2(vec2(d.x*4.,time*.05))*1.4; float curtain = pow(max(0.,1.-abs(d.y-.30-.09*sin(a*1.7+time*.09))*5.),2.)*(1.-smoothstep(-.5,.2,d.z));
            nt += (mix(vec3(.05,.9,.45),vec3(.45,.15,.8),smoothstep(.25,.5,d.y)))*curtain*(.35+.65*n2(vec2(a*7.,d.y*1.5-time*.12)))*.55; }
        }
        return mix(day,nt,night); }
      // A storm: grey from a few sled lengths on, thicker in gusts. Lamps shine through it, and light it up in front of them.
      vec3 blizzard(vec3 c, vec3 d, float l){ vec3 grey = mix(mix(vec3(.27,.34,.45),vec3(.40,.48,.60),smoothstep(-.1,.5,d.y)),vec3(.022,.032,.06),night); vec2 q = vec2(atan(d.x,d.z)*5.,d.y*9.); float gust = .75+.6*fbm3(q+vec2(-time*1.7,time*.5));
        float a = (1.-exp(-pow(l*gust/52.,1.5)))*storm, lit = smoothstep(1.3,3.,max(c.r,max(c.g,c.b))); c = mix(c,grey*(.88+.2*gust),a*(1.-lit*exp(-l/300.)));
        if(lampPos[0].w<=0. && lampPos[1].w<=0.) return c;
        float far = min(l,45.), j = fract(52.9829189*fract(dot(gl_FragCoord.xy+time*17.,vec2(.06711056,.00583715)))); vec3 glow = vec3(0.); for(int i=0;i<2;i++){ if(lampPos[i].w<=0.) continue; for(int k=0;k<5;k++){ vec3 p = eye+d*far*(float(k)+j)/5.-lampPos[i].xyz; float m = length(p); glow += smoothstep(.86,.985,dot(p/max(m,.01),lampDir[i].xyz))/(1.+m*.16+m*m*.012); } } return c+glow*vec3(1.,.88,.66)*far*.012*storm*(.7+.5*gust); }
      void main(){ vec3 c = texture2D(tC,uv0).rgb; if(indoor){ gl_FragColor=vec4(c,1.); return; } float z = texture2D(tD,uv0).r; vec2 q = (uv0-rect.xy)/rect.zw*2.-1.;
        if(z>=1.){ vec4 f = inv*vec4(q,1.,1.); vec3 d = normalize(f.xyz/f.w-eye); c += sky(d); if(storm>0.) c = blizzard(min(c,mix(vec3(40.),vec3(1.2),storm)),d,9000.);
          float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
          c *= 1.+grain*vec3(1./64.,1./64.,1./32.);
          gl_FragColor = vec4(c,1.); return; }
        vec4 w = inv*vec4(q,z*2.-1.,1.); vec3 wp = w.xyz/w.w, diff = wp-eye; float l = length(diff); vec3 d = diff/max(l,1e-4);
        if(l>60.){ float y1 = wp.y, s = max(dot(d,sun),0.); float thick = mix(.9,.25,clamp((max(eye.y,y1))/500.,0.,1.)); float a = (1.-exp(-(l-60.)*.00022*thick))*.96;
          vec3 fog = mix(vec3(.46,.52,.76),vec3(1.0,.58,.34),pow(s,3.)*.85); fog = mix(fog,mix(vec3(.52,.68,.95),vec3(1.,.95,.86),pow(s,4.)*.6),clear); fog = mix(fog,vec3(.035,.055,.115)+vec3(.05,.06,.09)*pow(s,4.),night); c = mix(c,fog,a); }
        if(storm>0.) c = blizzard(c,d,l); gl_FragColor = vec4(c,1.); }`,
      { tC: { value: null }, tD: { value: null }, rect: { value: new THREE.Vector4() }, inv: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, sun: { value: SUN }, night: { value: 0 }, clear: shared.clear, storm: shared.storm, indoor: { value: false }, lampPos: { value: lamps.pos }, lampDir: { value: lamps.dir }, time: { value: 0 } });
    this.down = mat(`varying vec2 uv0; uniform sampler2D tC; uniform vec2 px; uniform float cut; void main(){ vec3 s = vec3(0.); for(int i=0;i<4;i++){ vec2 o = vec2(i%2,i/2)*2.-1.; vec3 c = min(texture2D(tC,uv0+o*px).rgb,vec3(18.)); if(cut>0.){ float b = max(c.r,max(c.g,c.b)); c *= smoothstep(cut,cut*2.2,b); } s += c; } gl_FragColor = vec4(s*.25,1.); }`, { tC: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } });
    this.up = mat(`varying vec2 uv0; uniform sampler2D tC; uniform vec2 px; void main(){ vec3 s = texture2D(tC,uv0).rgb*4.; for(int i=0;i<4;i++){ vec2 o = vec2(i%2,i/2)*2.-1.; s += texture2D(tC,uv0+o*px).rgb*2.; } gl_FragColor = vec4(s/12.*.85,1.); }`, { tC: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending });
    this.grade = mat(`varying vec2 uv0; uniform sampler2D tC, tB; uniform highp sampler2D tD; uniform vec4 rect; uniform vec3 lens; uniform vec2 px; uniform float rush, heat, flash, sonic, time, night, storm, aspect; uniform vec2 splash;
      vec2 h2(vec2 p){ p = vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
      // Clods of snow on the glass, one to a cell at most. As it clears they shrink and slip down. The middle stays free.
      vec4 clods(vec2 q, float shift, float n, float open){ vec2 p = (q+shift)*vec2(aspect,1.)*n; p.x += .5*mod(floor(p.y),2.); vec2 i = floor(p), a = h2(i+splash.y), b = h2(i+splash.y+17.); float live = smoothstep(0.,.3,splash.x-a.x*.8-open); if(live<=0.) return vec4(0.);
        vec2 e = fract(p)-.5-(b-.5)*.24+vec2(0.,(1.-live)*.08), o = q-vec2(.5,.52); o /= max(length(o),.001); float out1 = dot(e,o), size = (.05+.12*a.y*a.y)*live; e -= o*(out1-out1/(1.+.7*b.x)); /* thrown outwards */ float l = length(e); if(l>size*1.26) return vec4(0.); float t = atan(e.y,abs(e.x)<1e-6?1e-6:e.x); size *= 1.+.12*sin(t*2.+a.x*40.)+.08*sin(t*5.+b.x*40.)+.05*sin(t*9.+b.y*40.); return vec4(e/max(size,.001), 1.-smoothstep(size*.72,max(size,.001),l), 1.); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      vec3 grab(vec2 q){ return texture2D(tC, rect.xy+clamp(q,.002,.998)*rect.zw).rgb; }
      vec3 squash(vec3 c){ c = min(c,vec3(1000.)); return c/(1.+c); }
      float lum(vec3 c){ return dot(squash(c), vec3(.299,.587,.114)); }
      float viewDepth(float z){ return lens.z*lens.y/((z-1.)*2.+lens.x); }
      float depthAt(vec2 uv){ return viewDepth(texture2D(tD,uv).r); }
      float riderMask(float dist, float r){ return (1.-smoothstep(22.,40.,dist))*(1.-smoothstep(.26,.46,r)); }
      vec3 filterDetail(vec2 uv, float near, float far){ vec2 lo = rect.xy+px*.5, hi = rect.xy+rect.zw-px*.5;
        vec3 m = texture2D(tC, uv).rgb;
        vec2 o = px*(1.-.5*smoothstep(0.,.08,far)), a = clamp(uv-o,lo,hi), b = clamp(uv+o,lo,hi);
        vec3 nw = texture2D(tC, a).rgb, ne = texture2D(tC, vec2(b.x,a.y)).rgb, sw = texture2D(tC, vec2(a.x,b.y)).rgb, se = texture2D(tC, b).rgb;
        float lm = lum(m), lnw = lum(nw), lne = lum(ne), lsw = lum(sw), lse = lum(se);
        float lMin = min(lm, min(min(lnw,lne),min(lsw,lse))), lMax = max(lm, max(max(lnw,lne),max(lsw,lse)));
        vec3 c = m;
        if(lMax-lMin >= max(.045, lMax*.125)){
          vec2 dir = vec2(-((lnw+lne)-(lsw+lse)), (lnw+lsw)-(lne+lse));
          float rcp = 1./(min(abs(dir.x),abs(dir.y))+max((lnw+lne+lsw+lse)*.03125,.0078125));
          dir = clamp(dir*rcp, vec2(-4.), vec2(4.))*px;
          c = .5*(texture2D(tC, clamp(uv+dir*(1./3.-.5),lo,hi)).rgb + texture2D(tC, clamp(uv+dir*(2./3.-.5),lo,hi)).rgb);
        }
        if(near+far <= 0.) return c;
        vec3 s = squash(c); m = squash(m); nw = squash(nw); ne = squash(ne); sw = squash(sw); se = squash(se);
        if(near > 0.){
          float faint = 1.-smoothstep(.04,.20,lMax-lMin);
          vec3 low = min(min(s,m),min(min(nw,ne),min(sw,se))), high = max(max(s,m),max(max(nw,ne),max(sw,se))), spare = (high-low)*.15*faint;
          s = clamp(s+(s-.25*(nw+ne+sw+se))*near*(.4+1.2*faint), max(low-spare,0.), min(high+spare,.999));
        } else {
          a = clamp(uv-px,lo,hi); b = clamp(uv+px,lo,hi);
          vec4 w = smoothstep(45.,60.,vec4(depthAt(a),depthAt(vec2(b.x,a.y)),depthAt(vec2(a.x,b.y)),depthAt(b)));
          s = mix(s, (s*.25+nw*w.x+ne*w.y+sw*w.z+se*w.w)/(.25+dot(w,vec4(1.))), far);
        }
        return s/(1.-s); }
      void main(){ vec2 q = (uv0-rect.xy)/rect.zw, d = q-vec2(.5,.52); float r = length(d*vec2(rect.z>rect.w*1.2?1.:1.15,1.)); float k = rush*smoothstep(.16,.75,r)*.085; vec3 c = vec3(0.);
        float z = texture2D(tD,uv0).r, dist = viewDepth(z), on = step(1e-4,lens.z), blur = smoothstep(.0003,.003,k)*(1.-riderMask(dist,r)*on);
        if(blur<1.) c = filterDetail(uv0, on*(1.-smoothstep(24.,45.,dist)), on*(1.-step(1.,z))*(1.-storm)*smoothstep(60.,320.,dist));
        if(blur>0.){ float j = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec4 sum = vec4(0.);
          for(int i=0;i<4;i++){ float t = (float(i)+j)/4., hue = .14*(float(i)-1.5), w = 1.; vec2 p = q-d*k*t;
            if(r<.54) w = 1.001-riderMask(depthAt(rect.xy+clamp(p,.002,.998)*rect.zw), r*(1.-k*t));
            sum += vec4(grab(p)*vec3(1.+hue,1.,1.-hue),1.)*w; }
          c = mix(c,sum.rgb/sum.a,blur); }
        c += texture2D(tB,uv0).rgb*(.16+.06*rush); c = aces(c*.92); c = pow(c,vec3(1./2.2)); c = mix(c,c*c*(3.-2.*c),.28); c = mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.22); c *= 1.-.32*smoothstep(.42,.95,r);
        // Wind past the glass at 500 mph: thin streaks running outwards, only near the edges.
        if(sonic>.01&&r>.34){ float a = atan(d.y,d.x)*13.369, i = floor(a), n = h2(vec2(i,7.)).x, m = h2(vec2(i,3.)).y, run = fract(n*5.+time*(1.1+m)-r*.9); c += (1.-c)*sonic*.42*step(.45,m)*smoothstep(.36,.72,r)*(1.-smoothstep(.12,.42,abs(fract(a)-.5)))*smoothstep(.0,.5,run)*(1.-smoothstep(.5,.9,run)); }
        c = mix(c,vec3(1.,.22,.05),heat*heat*.42*smoothstep(.30,.80,r)*(.75+.25*sin(time*17.))); if(splash.x>.01){ float open = 1.-smoothstep(.20,.52,r), gone = splash.x; vec3 dim = mix(vec3(1.),vec3(.30,.38,.60),night); c = mix(c,vec3(.90,.95,1.)*dim,gone*.30*smoothstep(.40,.95,r)); if(gone>open) for(int i=0;i<3;i++){ vec4 s = clods(q,float(i)*.37,i==0?2.4:i==1?5.:9.,open); vec3 snow = mix(vec3(.62,.74,.92),vec3(.98,.99,1.),clamp(.62+.4*dot(s.xy,vec2(-.45,.8)),0.,1.)); c = mix(c,snow*dim,s.z*.93); } }
        c = mix(c,vec3(1.),flash); gl_FragColor = vec4(c,1.); }`,
      { tC: { value: null }, tB: { value: null }, tD: { value: null }, rect: { value: new THREE.Vector4() }, lens: { value: new THREE.Vector3() }, px: { value: new THREE.Vector2() }, rush: { value: 0 }, heat: { value: 0 }, flash: { value: 0 }, sonic: { value: 0 }, splash: { value: new THREE.Vector2() }, night: shared.night, storm: shared.storm, aspect: { value: 1 }, time: { value: 0 } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.haze); this.quad.frustumCulled = false; this.world.add(this.quad);
  }
  resize(w: number, h: number) { this.scene.setSize(w, h); this.hazed.setSize(w, h); this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2)))); }
  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.world, this.cam); }
  finish(views: ViewFx[], night: number, time: number) {
    const { r } = this, W = this.scene.width, H = this.scene.height, auto = r.autoClear, multi = views.length > 1; r.autoClear = false; const h = this.haze.uniforms; h.tC.value = this.scene.texture; h.tD.value = this.scene.depthTexture; h.night.value = night; h.time.value = time;
    const portion = (t: THREE.WebGLRenderTarget | null, v: ViewFx, f: () => void) => { const [x, y, w, k] = v.rect; if (multi) { if (t) { t.scissorTest = true; t.scissor.set(x * W, y * H, w * W, k * H); } else { const d = r.getPixelRatio(); r.setScissorTest(true); r.setScissor((x * W) / d, (y * H) / d, (w * W) / d, (k * H) / d); } } f(); if (multi) { if (t) t.scissorTest = false; else r.setScissorTest(false); } };
    for (const v of views) {
      h.indoor.value = !!v.indoor;
      h.rect.value.set(...v.rect);
      if (v.indoor) {
        portion(this.hazed, v, () => this.draw(this.haze, this.hazed));
        continue;
      }
      v.air.add(v.wake); h.inv.value.multiplyMatrices(v.cam.matrixWorld, v.cam.projectionMatrixInverse); h.eye.value.setFromMatrixPosition(v.cam.matrixWorld); portion(this.hazed, v, () => { this.draw(this.haze, this.hazed); const [x, y, w, k] = v.rect, p = this.hazed.viewport; p.set(x * W, y * H, w * W, k * H); r.setRenderTarget(this.hazed); r.render(v.air, v.cam); p.set(0, 0, W, H); }); }
    let src: THREE.WebGLRenderTarget = this.hazed; this.mips.forEach((m, i) => { const u = this.down.uniforms; u.tC.value = src.texture; u.px.value.set((i ? 0.5 : 1) / src.width, (i ? 0.5 : 1) / src.height); u.cut.value = i ? 0 : 1.05; this.draw(this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const u = this.up.uniforms; u.tC.value = this.mips[i].texture; u.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.draw(this.up, this.mips[i - 1]); }
    const g = this.grade.uniforms; g.tC.value = this.hazed.texture; g.tB.value = this.mips[0].texture; g.tD.value = this.depth; g.px.value.set(1 / W, 1 / H); g.time.value = time;
    for (const v of views) { const e = v.cam.projectionMatrix.elements; g.lens.value.set(1 + e[10], e[14], v.indoor ? 0 : Math.min(1, 1.8 / e[5])); g.rect.value.set(...v.rect); g.rush.value = v.rush; g.heat.value = v.heat; g.flash.value = v.flash; g.sonic.value = v.sonic; g.splash.value.set(v.splash, v.seed); g.aspect.value = v.cam.aspect; portion(null, v, () => this.draw(this.grade, null)); }
    r.autoClear = auto;
  }
}
