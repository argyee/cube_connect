// Cube Connect: the 3D table. Draws the board, cubes, trays and candles and
// animates them; it knows nothing about turns or rules (followGame.js turns the
// game's state into calls here, Board3D.jsx handles pointers and React).
// Players are numbers here: their cube design's place in CUBE_LOOKS.
// Every surface is generated here, so there are no image files to load.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { CUBE_LOOKS, drawEmblem } from './emblems.js';
import { createFx } from './tableFx.js';

const CUBE = 0.84;
const WELL = -0.1; // floor of a square, below the top of the board
const REST = WELL + CUBE / 2;
const TABLE = -0.95;
const TRAY_REST = TABLE + 0.1 + CUBE / 2;

/* ---------- small helpers ---------- */

const rand = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const canvasOf = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
const ease = {
  out: (t) => 1 - (1 - t) ** 4,
  inOut: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  in: (t) => t * t
};

/* ---------- textures made on the graphics card ---------- */

const NOISE = /* glsl */ `
  float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }`;

// Wood with the grain along x. rgb is the colour, alpha the height of the surface.
const WOOD = /* glsl */ `
  uniform vec3 cDark,cMid,cLight; uniform float span,planks,fine;
  void main(){
    vec2 p=vUv*span; float seam=1.; 
    if(planks>0.){
      float row=floor(p.y/planks); float fy=fract(p.y/planks);
      p.x+=h21(vec2(row,3.))*40.; p.y+=row*31.7;
      float len=planks*4.5, fx=fract(p.x/len), col=floor(p.x/len);
      p.y+=col*13.1; 
      seam=smoothstep(0.,.012,min(fy,1.-fy))*smoothstep(0.,.003,min(fx,1.-fx));
      p.x+=h21(vec2(row,col))*9.;
    }
    float warp=fbm(p*vec2(.14,.7)+3.)*2.6+fbm(p*vec2(.5,2.6))*.55;
    float ring=.5+.5*sin((p.y*1.15+warp*2.1)*6.2831);
    ring=pow(ring,1.6);
    float fiber=fbm(vec2(p.x*.8,p.y*(planks>0.?15.:34.)));
    fiber=mix(fiber,fbm(vec2(p.x*7.,p.y*64.)+4.)*.8+fiber*.2,fine); // short fibres, for wood seen from close by
    float pore=smoothstep(.62,.9,vn(vec2(p.x*(1.6+fine*2.6),p.y*(planks>0.?30.:70.))))*smoothstep(.35,.7,fbm(p*vec2(.8,5.)+9.));
    float tone=fbm(p*vec2(.25,.5)+40.);
    vec3 c=mix(cDark,cMid,clamp(ring*(.55-.33*fine)+fiber*(.75+.4*fine)-.12,0.,1.));
    c=mix(c,cLight,pow(clamp(fiber*.9+tone*.55-.42,0.,1.),1.5)*.9);
    c*=1.-pore*.55; c*=mix(.12,1.,seam);
    gl_FragColor=vec4(c,(.55+fiber*.35-pore*.5)*seam);
  }`;
const NORMAL = /* glsl */ `
  uniform sampler2D src; uniform vec2 px; uniform float strength; uniform vec4 pick;
  float H(vec2 o){ return dot(texture2D(src,vUv+o*px),pick); }
  void main(){
    float x=(H(vec2(-1,0))-H(vec2(1,0)))*2.+H(vec2(-1,1))-H(vec2(1,1))+H(vec2(-1,-1))-H(vec2(1,-1));
    float y=(H(vec2(0,-1))-H(vec2(0,1)))*2.+H(vec2(1,-1))-H(vec2(1,1))+H(vec2(-1,-1))-H(vec2(-1,1));
    gl_FragColor=vec4(normalize(vec3(x*strength,y*strength,1.))*.5+.5,1.);
  }`;
const ROUGH = /* glsl */ `
  uniform sampler2D src; uniform float lo,hi;
  void main(){ float h=texture2D(src,vUv).a; float s=fbm(vUv*14.);
    gl_FragColor=vec4(1.,clamp(mix(hi,lo,smoothstep(.2,.9,h))+(s-.5)*.22,0.,1.),0.,1.); }`;
const METAL = /* glsl */ `
  void main(){ float s=fbm(vUv*9.), k=smoothstep(.72,.8,vn(vUv*vec2(9.,420.)))*.07+smoothstep(.75,.82,vn(vUv.yx*vec2(7.,390.)+5.))*.05;
    gl_FragColor=vec4(1.,clamp(.24+s*.42+k,0.,1.),1.,1.); }`;

// Felt: a mat of short fibres lying every way.
const FELT = /* glsl */ `
  void main(){ float s=0.; for(int i=0;i<7;i++){ float a=float(i)*.9; mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a)); s+=vn(m*vUv*vec2(46.,230.)+float(i)*7.); }
    float v=.55+(s/7.-.5)*1.9+(fbm(vUv*5.)-.5)*.35; gl_FragColor=vec4(vec3(v),1.); }`;

// The room round the table, seen far out of focus. x is the compass direction
// (0 is straight ahead), y the height above the horizon, both in radians.
// rgb is the room by its own dim light, alpha is how much firelight lands there.
const ROOM = /* glsl */ `
  float sBox(vec2 p,vec2 c,vec2 h,float b){ vec2 d=abs(p-c)-h; return smoothstep(b,-b,d.x)*smoothstep(b,-b,d.y); }
  void main(){
    float a=(vUv.x-.5)*6.2831, e=(vUv.y-.5)*3.1416+.12; vec2 p=vec2(a,e);
    float floorY=-.33, wall=smoothstep(floorY-.02,floorY+.02,e);
    // stone wall, faintly coursed
    vec2 s=vec2(a*13.,e*24.); s.x+=.5*mod(floor(s.y),2.); vec2 f=abs(fract(s)-.5);
    float course=1.-.22*smoothstep(.25,.5,max(f.x,f.y));
    vec3 c=vec3(.024,.0125,.0062)*(.65+.7*fbm(vec2(a*3.,e*4.)+7.))*course;
    // floorboards running away from the table
    vec3 boards=vec3(.022,.013,.008)*(.7+.6*vn(vec2(a*16.,3.)))*(1.-.45*smoothstep(-.4,-1.2,e));
    c=mix(boards,c,wall);
    // timber: posts, a rail and the ceiling beams
    vec3 timber=vec3(.010,.006,.004);
    float t=0.;
    for(int i=0;i<9;i++){ float x=-2.9+float(i)*.725; t=max(t,sBox(p,vec2(x,.1),vec2(.045,.43),.018)); }
    t=max(t,sBox(p,vec2(0.,.30),vec2(4.,.035),.018)); t=max(t,smoothstep(.50,.56,e));
    c=mix(c,timber,t*.9);
    // shelf of bottles and jars on the wall behind
    for(int i=0;i<12;i++){ float x=-.62+float(i)*.052, h=.03+.045*h21(vec2(float(i),2.));
      c=mix(c,mix(vec3(.03,.014,.006),vec3(.012,.02,.012),h21(vec2(float(i),5.)))*.9,sBox(p,vec2(x,-.03+h),vec2(.013+.008*h21(vec2(float(i),8.)),h),.012)); }
    c=mix(c,timber,sBox(p,vec2(-.33,-.045),vec2(.34,.014),.01));
    // moonlit window
    vec2 w=p-vec2(.31,.08); float arch=sBox(w,vec2(0.,-.03),vec2(.075,.15),.016);
    arch=max(arch,smoothstep(.09,.06,length((w-vec2(0.,.11))*vec2(1.,.9))));
    float bars=max(smoothstep(.012,.0,abs(w.x)),smoothstep(.012,.0,abs(mod(w.y+.04,.1)-.05)));
    c+=vec3(.020,.031,.054)*arch*(1.-.7*bars)*(.7+.5*smoothstep(-.15,.2,w.y));
    c+=vec3(.003,.005,.009)*exp(-dot(w,w)*30.);
    // hearth: dark surround, bright mouth, light spilling over wall and floor
    vec2 q=p-vec2(.60,.04);
    c=mix(c,vec3(.016,.010,.007),sBox(q,vec2(0.,.02),vec2(.19,.17),.02));
    c=mix(c,timber,sBox(q,vec2(0.,.20),vec2(.23,.018),.012));
    float mouth=sBox(q,vec2(0.,-.045),vec2(.105,.085),.03);
    float glowW=exp(-dot(q*vec2(1.,1.25),q*vec2(1.,1.25))*5.);
    vec2 r=p-vec2(.60,-.62); float spill=exp(-dot(r*vec2(1.1,1.5),r*vec2(1.1,1.5))*3.)*(1.-wall);
    float shade=1.-.75*max(t*wall,sBox(q,vec2(0.,.20),vec2(.23,.018),.012));
    float fire=glowW*.062*shade*(wall>.5?course:1.)+spill*.075*(.75+.5*vn(vec2(a*16.,3.)))+mouth*(.35+.65*fbm(vec2(a*20.,e*14.)))*.5*smoothstep(.06,-.12,q.y);
    // barrels and a stool as soft shapes in front of the light
    float dark=smoothstep(.085,.06,length((p-vec2(.90,-.28))*vec2(1.,.8)));
    dark=max(dark,smoothstep(.07,.045,length((p-vec2(1.02,-.31))*vec2(1.,.85))));
    dark=max(dark,max(sBox(p,vec2(1.32,-.30),vec2(.07,.014),.012),max(sBox(p,vec2(1.27,-.38),vec2(.010,.08),.01),sBox(p,vec2(1.37,-.38),vec2(.010,.08),.01))));
    c=mix(c,vec3(.007,.004,.003),dark*.9); fire*=1.-dark*.85;
    gl_FragColor=vec4(c,fire);
  }`;

const makeBaker = (renderer) => {
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);
  return (fragment, uniforms, size, half = false, wrap = THREE.MirroredRepeatWrapping) => {
    const rt = new THREE.WebGLRenderTarget(size, size, {
      type: half ? THREE.HalfFloatType : THREE.UnsignedByteType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      depthBuffer: false,
      wrapS: wrap,
      wrapT: wrap,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy())
    });
    quad.material = new THREE.ShaderMaterial({
      uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: 'varying vec2 vUv;\n' + NOISE + fragment,
      toneMapped: false
    });
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    quad.material.dispose();
    return rt.texture;
  };
};

const linear = (hex) => new THREE.Color(hex); // three converts hex to linear for us

const makeWood = (bake, { dark, mid, light, span, planks = 0, fine = 0, lo, hi, size, strength }) => {
  const map = bake(WOOD, { cDark: linear(dark), cMid: linear(mid), cLight: linear(light), span, planks, fine }, size, true);
  const px = new THREE.Vector2(1 / size, 1 / size);
  return {
    map,
    normalMap: bake(NORMAL, { src: map, px, strength, pick: new THREE.Vector4(0, 0, 0, 1) }, size),
    roughnessMap: bake(ROUGH, { src: map, lo, hi }, size)
  };
};

/** Colour, height and metal/roughness maps for one player's cubes. */
const makeCubeMaps = (bake, player, S, index, bold) => {
  const r = rand(77 + index);
  const [mask, mx] = canvasOf(S);
  if (bold) {
    // small screens: a bigger emblem with heavier lines
    const w = S * (player.emblem === 'rose' ? 0.001 : 0.011); // the rose closes up if its lines get heavier
    for (let i = 0; i < 8; i++) {
      mx.setTransform(1, 0, 0, 1, S * 0.11 + Math.cos(i * 0.785) * w, S * 0.11 + Math.sin(i * 0.785) * w);
      drawEmblem(mx, player.emblem, S * 0.78);
    }
    mx.resetTransform();
  } else {
    mx.translate(S * 0.17, S * 0.17);
    drawEmblem(mx, player.emblem, S * 0.66);
  }
  const [caps, cx] = canvasOf(S);
  cx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) {
    cx.save();
    cx.translate(S / 2, S / 2);
    cx.rotate((i * Math.PI) / 2);
    cx.translate(-S / 2, -S / 2);
    const a = S * (bold ? 0.2 : 0.26);
    const k = S * (bold ? 0.066 : 0.085);
    cx.beginPath();
    cx.moveTo(-2, -2);
    cx.lineTo(a, -2);
    cx.lineTo(a, S * 0.035);
    cx.quadraticCurveTo(k * 1.5, k * 1.5, S * 0.035, a);
    cx.lineTo(-2, a);
    cx.fill();
    cx.restore();
  }
  const tint = (layer, color) => {
    const [c, x] = canvasOf(S);
    x.drawImage(layer, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, S, S);
    return c;
  };
  // hairline chips in the enamel, kept near the edges
  const cracks = Array.from({ length: 7 }, () => {
    const side = Math.floor(r() * 4) * (Math.PI / 2);
    let x = (r() - 0.5) * 0.5;
    let y = -0.5;
    const pts = [[x, y]];
    for (let i = 0; i < 3; i++) pts.push([(x += (r() - 0.5) * 0.07), (y += 0.02 + r() * 0.035)]);
    return pts.map(([u, v]) => [
      (0.5 + u * Math.cos(side) - v * Math.sin(side)) * S,
      (0.5 + u * Math.sin(side) + v * Math.cos(side)) * S
    ]);
  });
  const drawCracks = (x, style) => {
    x.strokeStyle = style;
    x.lineJoin = 'round';
    cracks.forEach((p) => {
      for (let i = 1; i < p.length; i++) {
        x.lineWidth = (S / 512) * (5 - i * 1.4);
        x.beginPath();
        x.moveTo(...p[i - 1]);
        x.lineTo(...p[i]);
        x.stroke();
      }
    });
  };
  const speckle = (x, n, max, tone) => {
    for (let i = 0; i < n; i++) {
      x.fillStyle = tone(r());
      x.beginPath();
      x.ellipse(r() * S, r() * S, r() * max * S, r() * max * S * 0.6, r() * 3, 0, 7);
      x.fill();
    }
  };

  // colour
  const [col, x] = canvasOf(S);
  x.fillStyle = player.body;
  x.fillRect(0, 0, S, S);
  speckle(x, 160, 0.09, (t) => (t < 0.5 ? 'rgba(0,0,0,.022)' : 'rgba(255,255,255,.02)'));
  let g = x.createRadialGradient(S / 2, S / 2, S * 0.2, S / 2, S / 2, S * 0.72);
  g.addColorStop(0, 'rgba(255,255,255,.07)');
  g.addColorStop(0.55, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.3)');
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  drawCracks(x, 'rgba(0,0,0,.55)');
  x.shadowColor = player.ink ? 'rgba(60,25,0,.5)' : 'rgba(0,0,0,.85)';
  x.shadowBlur = S * 0.022;
  for (let i = 0; i < 2; i++) {
    x.drawImage(tint(caps, '#d3d6dc'), 0, 0);
    x.drawImage(tint(mask, player.ink || '#fff3d2'), 0, 0);
  }
  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;

  // height
  const [hgt, h] = canvasOf(S);
  h.fillStyle = '#707070';
  h.fillRect(0, 0, S, S);
  speckle(h, 260, 0.03, (t) => (t < 0.5 ? 'rgba(0,0,0,.03)' : 'rgba(255,255,255,.03)'));
  drawCracks(h, '#3a3a3a');
  h.shadowColor = '#000';
  h.shadowBlur = S * 0.016;
  h.drawImage(tint(caps, '#d8d8d8'), 0, 0);
  h.drawImage(tint(mask, '#c4c4c4'), 0, 0);
  h.shadowColor = 'transparent';
  h.filter = `blur(${S / 340}px)`;
  h.drawImage(hgt, 0, 0);
  h.filter = 'none';
  const height = new THREE.CanvasTexture(hgt);
  const normalMap = bake(
    NORMAL,
    { src: height, px: new THREE.Vector2(1 / S, 1 / S), strength: 0.95 * (S / 512), pick: new THREE.Vector4(1, 0, 0, 0) },
    S,
    false,
    THREE.ClampToEdgeWrapping
  );
  height.dispose();

  // green: roughness, blue: metalness
  const [orm, o] = canvasOf(S);
  o.fillStyle = 'rgb(255,92,0)';
  o.fillRect(0, 0, S, S);
  speckle(o, 120, 0.05, (t) => `rgba(255,${t < 0.5 ? 60 : 150},0,.12)`);
  o.drawImage(tint(caps, 'rgb(255,92,235)'), 0, 0);
  o.drawImage(tint(mask, player.ink ? 'rgb(255,150,0)' : 'rgb(255,96,95)'), 0, 0);
  const mr = new THREE.CanvasTexture(orm);

  // the metal alone, in gold, for cubes in a winning line
  const [glowC, w] = canvasOf(S / 2);
  w.fillRect(0, 0, S / 2, S / 2);
  w.drawImage(tint(caps, '#7a4a12'), 0, 0, S / 2, S / 2);
  w.drawImage(tint(mask, '#ffc45c'), 0, 0, S / 2, S / 2);
  const gold = new THREE.CanvasTexture(glowC);
  gold.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, mr]) t.anisotropy = 8;
  return { map, normalMap, mr, gold };
};

/* ---------- shapes ---------- */

/** Rounded cube whose six faces each show the whole texture, the right way up. */
const makeCubeGeometry = () => {
  const geo = new RoundedBoxGeometry(CUBE, CUBE, CUBE, 5, 0.085);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  const faces = [
    (x, y, z) => [-z, y], (x, y, z) => [z, y],
    (x, y, z) => [x, -z], (x, y, z) => [x, z],
    (x, y) => [x, y], (x, y) => [-x, y]
  ];
  geo.groups.forEach((group, side) => {
    for (let i = group.start; i < group.start + group.count; i++) {
      const [u, v] = faces[side](p.getX(i) / CUBE, p.getY(i) / CUBE, p.getZ(i) / CUBE);
      uv.setXY(i, u + 0.5, v + 0.5);
    }
  });
  geo.clearGroups();
  return geo;
};

/**
 * Runs a moulding profile round a rectangle with mitred corners.
 * profile: [distance outwards, height] from the inside out. With `arm`, only
 * that length is drawn each way from every corner (for the brass brackets).
 */
const sweep = (hx, hz, profile, { arm = 0, scale = 12 } = {}) => {
  const pos = [];
  const nor = [];
  const uvs = [];
  const segN = profile.slice(1).map(([d, y], i) => {
    const [d0, y0] = profile[i];
    const l = Math.hypot(d - d0, y - y0) || 1;
    return [-(y - y0) / l, (d - d0) / l];
  });
  const smooth = (i, j) => {
    const a = segN[i];
    const b = segN[j];
    if (!b || a[0] * b[0] + a[1] * b[1] < 0.8) return a;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  const dMax = Math.max(...profile.map((p) => p[0]));
  for (let side = 0; side < 4; side++) {
    const along = side % 2 ? hz : hx;
    const out = side % 2 ? hx : hz;
    const put = (s, d, y, n, v) => {
      const o = out + d;
      const [x, z] = [[s, o], [o, -s], [-s, -o], [-o, s]][side];
      const [nx, nz] = [[0, n[0]], [n[0], 0], [0, -n[0]], [-n[0], 0]][side];
      pos.push(x, y, z);
      nor.push(nx, n[1], nz);
      uvs.push((s + side * 7.3) / scale, (v + side * 3.1) / scale);
    };
    let v = 0;
    for (let i = 0; i < segN.length; i++) {
      const [d0, y0] = profile[i];
      const [d1, y1] = profile[i + 1];
      const v1 = v + Math.hypot(d1 - d0, y1 - y0);
      const n0 = smooth(i, i - 1);
      const n1 = smooth(i, i + 1);
      const reach = along + dMax - arm;
      const spans = arm
        ? [[-(along + d0), -(along + d1), -reach, -reach], [reach, reach, along + d0, along + d1]]
        : [[-(along + d0), -(along + d1), along + d0, along + d1]];
      for (const [a0, a1, b0, b1] of spans) {
        if (arm && (a0 >= b0 || a1 >= b1)) continue;
        put(a0, d0, y0, n0, v);
        put(a1, d1, y1, n1, v1);
        put(b1, d1, y1, n1, v1);
        put(a0, d0, y0, n0, v);
        put(b1, d1, y1, n1, v1);
        put(b0, d0, y0, n0, v);
      }
      v = v1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
};

/** All the squares: a rail grid with a bevelled, sunken inlay in each one. */
const makeWells = (N) => {
  const ring = (h, r, y) => {
    const pts = [];
    [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sz, q]) => {
      for (let i = 0; i <= 4; i++) {
        const a = (q + i / 4) * (Math.PI / 2);
        pts.push([sx * (h - r) + Math.cos(a) * r, y, sz * (h - r) + Math.sin(a) * r]);
      }
    });
    return pts;
  };
  const rim = ring(0.452, 0.1, 0);
  const square = rim.map(([x, , z]) => {
    const k = 0.5 / Math.max(Math.abs(x), Math.abs(z));
    return Math.abs(Math.abs(x) - Math.abs(z)) < 0.01 ? [x * k, 0, z * k] : Math.abs(x) > Math.abs(z) ? [0.5 * Math.sign(x), 0, z] : [x, 0, 0.5 * Math.sign(z)];
  });
  const rings = [
    [square, 1], [rim, 1], [ring(0.438, 0.09, -0.016), 1],
    [ring(0.432, 0.085, WELL + 0.02), 0.5], [ring(0.418, 0.075, WELL), 0.45], [ring(0.33, 0.05, WELL), 0.9]
  ];
  const pos = [];
  const shade = [];
  const floor = [];
  const edge = []; // the bevel, tinted like a worn gilt line
  const across = []; // which way this bit of rail runs
  let k = 0;
  const tri = (list, isFloor) => {
    const upDown = Math.abs(list.reduce((t, [p]) => t + p[0], 0)) > Math.abs(list.reduce((t, [p]) => t + p[2], 0));
    list.forEach(([p, s]) => (pos.push(...p), shade.push(s), floor.push(isFloor), edge.push(k === 1), across.push(upDown)));
  };
  const n = rim.length;
  for (k = 0; k < rings.length - 1; k++) {
    const [A, a] = rings[k];
    const [B, b] = rings[k + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri([[A[i], a], [B[i], b], [B[j], b], [A[i], a], [B[j], b], [A[j], a]], k === rings.length - 2);
    }
  }
  const [last, s] = rings[rings.length - 1];
  for (let i = 0; i < n; i++) tri([[last[(i + 1) % n], s], [last[i], s], [[0, WELL, 0], 1]], true);
  let cell = new THREE.BufferGeometry();
  cell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cell = toCreasedNormals(cell, 0.7);
  const cp = cell.attributes.position.array;
  const cn = cell.attributes.normal.array;
  const count = cp.length / 3;
  const P = new Float32Array(count * 3 * N * N);
  const Nn = new Float32Array(count * 3 * N * N);
  const C = new Float32Array(count * 3 * N * N);
  const U = new Float32Array(count * 2 * N * N);
  const r = rand(5);
  let v = 0;
  for (let row = 0; row < N; row++) {
    for (let col = 0; col < N; col++) {
      const ox = col - (N - 1) / 2;
      const oz = row - (N - 1) / 2;
      const du = r() * 9;
      const dv = r() * 9;
      const turn = (row + col) % 2;
      const tone = (turn ? 0.62 : 0.42) * (0.88 + r() * 0.24);
      for (let i = 0; i < count; i++, v++) {
        const x = cp[i * 3];
        const z = cp[i * 3 + 2];
        P.set([x + ox, cp[i * 3 + 1], z + oz], v * 3);
        Nn.set([cn[i * 3], cn[i * 3 + 1], cn[i * 3 + 2]], v * 3);
        const c = shade[i] * (floor[i] ? tone : 1);
        C.set(floor[i] ? [c, c * 0.95, c * 0.9] : edge[i] ? [2.6, 1.95, 1.15] : [c * 0.8, c * 0.76, c * 0.72], v * 3);
        // the inlays run their grain in alternating directions, like parquet
        U.set(floor[i] ? (turn ? [z / 5 + du, x / 5 + dv] : [x / 5 + du, z / 5 + dv]) : across[i] ? [(z + oz) / 12, (x + ox) / 12 + 0.31] : [(x + ox) / 12, (z + oz) / 12], v * 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  return geo;
};

const arc = (cx, cy, rx, ry, from, to, steps = 8) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });

const BAND = 0.95; // width of the lettered border
const FRAME = [
  [BAND + 0.1, 0], [BAND + 0.14, -0.05], [BAND + 0.2, -0.05], [BAND + 0.2, 0.03],
  ...arc(BAND + 0.62, 0.05, 0.4, 0.2, 180, 0, 16),
  [BAND + 1.04, 0], [BAND + 1.04, -0.32],
  ...arc(BAND + 1.3, -0.32, 0.24, 0.26, 180, 270, 8),
  [BAND + 1.34, -0.62], ...arc(BAND + 1.34, -0.74, 0.1, 0.1, 90, 0, 5), [BAND + 1.44, TABLE]
];
const FRAME_OUT = BAND + 1.44;

/* ---------- the board ---------- */

/**
 * lite: a phone or tablet (fewer pixels and particles). bold: heavier emblems, for small squares.
 * still: reduced motion. onStruggle: called once if the device can't keep up even at the lowest quality.
 */
export function createTable(canvas, { lite = false, bold = lite, still = false, onStruggle, onDraw } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let ratio = Math.min(window.devicePixelRatio || 1, lite ? 1.75 : 2);
  renderer.setPixelRatio(ratio);
  let dead = false;
  let raf = 0;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#000');
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 160);

  const bake = makeBaker(renderer);
  const T = lite ? 1024 : 2048;
  const walnut = makeWood(bake, { dark: '#27160d', mid: '#5e3623', light: '#8f6440', span: 12, lo: 0.36, hi: 0.7, size: T, strength: 0.8 });
  const rail = makeWood(bake, { dark: '#27160d', mid: '#553120', light: '#7d5637', span: 8, fine: 1, lo: 0.36, hi: 0.66, size: lite ? 1024 : 1536, strength: 0.6 });
  const baize = bake(FELT, {}, 512);
  const oak = makeWood(bake, { dark: '#17100b', mid: '#33211a', light: '#4a382b', span: 26, planks: 3.2, lo: 0.42, hi: 0.8, size: T, strength: 0.7 });
  const patina = bake(METAL, {}, 512);

  /* a dim room for the metal and enamel to reflect */
  const room = new THREE.Scene();
  const panel = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  room.background = new THREE.Color('#1d130b');
  panel('#ffd7a0', 9, 9, 5, -9, 11, 2);
  panel('#ffb766', 6, 3, 7, 11, 5, -7);
  panel('#ffe2c0', 3.4, 18, 5, -3, 6, 14);
  panel('#9fb4d8', 1.1, 8, 8, 12, 9, 8);
  panel('#ff9a3c', 30, 0.8, 1.6, -9, 3, -10);
  panel('#ff9a3c', 30, 0.8, 1.6, 9, 3, -10);
  panel('#3a2413', 1, 30, 30, 0, -9, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.03).texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();

  /* light: one warm lamp above the players' left shoulder, plus the candles */
  const lamp = new THREE.DirectionalLight('#ffe0b8', 6.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.setScalar(lite ? 2048 : 4096);
  lamp.shadow.radius = lite ? 2 : 3.2;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.02;
  scene.add(lamp, lamp.target);

  /* what sits on each square, so surfaces can darken and pick up colour from
     neighbouring cubes. rgb: cube colour, a: how much of a cube is there */
  const shared = {
    occ: { value: null },
    gridN: { value: 20 },
    boardOut: { value: 12 }
  };
  const withOcclusion = (material, kind) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vWp=(modelMatrix*vec4(transformed,1.)).xyz; vWn=mat3(modelMatrix)*objectNormal;`);
      const body = {
        cube: `vec3 wn=normalize(vWn); float side=1.-abs(wn.y);
          vec4 near=occAt(vWp.xz+wn.xz*.6); float deep=1.-smoothstep(-.1,.78,vWp.y);
          ao=1.-side*near.a*(.3+.62*deep); 
          ao*=mix(1.,mix(.42,1.,smoothstep(-.1,.3,vWp.y)),side*step(max(abs(vWp.x),abs(vWp.z)),gridN*.5));
          bounce=near.rgb*side*deep*.10;`,
        board: `vec4 n=vec4(0.);
          for(int i=0;i<6;i++){ float a=float(i)*1.0472; n+=occAt(vWp.xz+vec2(cos(a),sin(a))*.42); } n/=6.;
          vec4 self=occAt(vWp.xz); ao=1.-.72*max(n.a,self.a*.8); bounce=n.rgb*(1.-self.a)*.16;`,
        table: `vec2 q=abs(vWp.xz)-boardOut; float d=length(max(q,0.))+min(max(q.x,q.y),0.);
          ao=mix(.18,1.,smoothstep(-.1,2.6,d));
          float far=1.-.72*smoothstep(2.,13.,d); ao*=far; reflectedLight.directDiffuse*=far;`
      }[kind];
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWp; varying vec3 vWn; uniform sampler2D occ; uniform float gridN,boardOut;
          vec4 occAt(vec2 p){ vec2 u=(p+gridN*.5+1.)/(gridN+2.); return texture2D(occ,clamp(u,0.,1.)); }`)
        .replace('#include <aomap_fragment>', `
          float ao=1.; vec3 bounce=vec3(0.); { ${body} }
          reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao*ao;
          reflectedLight.directDiffuse*=mix(.45,1.,ao); reflectedLight.directSpecular*=ao;
          ${kind === 'cube' ? `// candlelight is orange: let the paint keep most of its own colour, and tame the glare on top
          { vec3 lit=reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(.004)); float lum=dot(lit,vec3(.3,.5,.2));
            reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,diffuseColor.rgb*lum,.85);
            float matte=1.-metalnessFactor; reflectedLight.directSpecular*=1.-.75*matte;
            #ifdef USE_CLEARCOAT
              clearcoatSpecularDirect*=1.-.75*matte;
            #endif
          }` : ''}
          reflectedLight.indirectDiffuse+=bounce*(diffuseColor.rgb+.04)*3.;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect*=ao; clearcoatSpecularDirect*=ao;
          #endif`);
    };
    material.customProgramCacheKey = () => 'occ-' + kind;
    return material;
  };

  const wood = (tint, extra = {}) =>
    new THREE.MeshPhysicalMaterial({
      ...walnut, color: tint, normalScale: new THREE.Vector2(0.55, 0.55),
      clearcoat: 0.35, clearcoatRoughness: 0.38, ...extra
    });
  const mats = {
    wells: withOcclusion(wood('#ffffff', { vertexColors: true, clearcoat: 0.15, clearcoatRoughness: 0.5 }), 'board'),
    band: withOcclusion(wood('#75665c'), 'board'),
    frame: wood('#d8c8bb', rail),
    tray: wood('#b09a8c', rail),
    felt: new THREE.MeshPhysicalMaterial({ color: '#33191a', map: baize, bumpMap: baize, bumpScale: 1.2, roughness: 1, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color('#5a3530') }),
    brass: new THREE.MeshStandardMaterial({ color: '#e0ad55', metalness: 1, roughness: 0.62, roughnessMap: patina }),
    table: withOcclusion(new THREE.MeshStandardMaterial({ ...oak, color: '#c9b3a2', normalScale: new THREE.Vector2(0.4, 0.4) }), 'table'),
    tableEdge: new THREE.MeshStandardMaterial({ ...oak, color: '#8b7768' }),
    pewter: new THREE.MeshStandardMaterial({ color: '#8f8a80', metalness: 1, roughness: 0.75, roughnessMap: patina }),
    ale: new THREE.MeshStandardMaterial({ color: '#2a1204', roughness: 0.12 }),
    parchment: new THREE.MeshStandardMaterial({ color: '#a98d5e', roughness: 0.9, side: THREE.DoubleSide }),
    ribbon: new THREE.MeshStandardMaterial({ color: '#4d1410', roughness: 0.6, side: THREE.DoubleSide }),
    wax: new THREE.MeshPhysicalMaterial({ color: '#f1dcb4', roughness: 0.5, emissive: '#ff8a2a', emissiveIntensity: 0.16, sheen: 0.4 }),
    wick: new THREE.MeshBasicMaterial({ color: '#1a0c05' })
  };
  walnut.map.repeat.set(1, 1);

  const cubeGeo = makeCubeGeometry();
  const cubeMats = CUBE_LOOKS.map((p, i) => {
    const { map, normalMap, mr, gold } = makeCubeMaps(bake, p, lite ? 384 : 512, i, bold);
    const m = withOcclusion(
      new THREE.MeshPhysicalMaterial({
        map, normalMap, roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: 1,
        clearcoat: 0.45, clearcoatRoughness: 0.2, envMapIntensity: 1.1
      }),
      'cube'
    );
    m.userData.gold = gold;
    return m;
  });

  /* the tavern beyond the table: always far away, so it moves with the camera */
  const backdrop = new THREE.Mesh(
    new THREE.SphereGeometry(10, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { room: { value: bake(ROOM, {}, 1024, true, THREE.ClampToEdgeWrapping) }, time: { value: 0 }, fire: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vD; uniform sampler2D room; uniform float time,fire; ${NOISE}
        void main(){ vec3 d=normalize(vD); float a=atan(d.x,-d.z), e=asin(clamp(d.y,-1.,1.));
          vec4 t=texture2D(room,vec2(a/6.2831+.5,e/3.1416+.5));
          vec3 c=t.rgb+t.a*fire*vec3(1.,.36,.085);
          // distant candles: a small soft flame and the light it throws on the wall
          for(int i=0;i<11;i++){ float k=float(i); 
            vec2 at=vec2(-2.75+k*.52+h21(vec2(k,1.))*.3,-.15+h21(vec2(k,4.))*.22);
            vec2 o=(vec2(a,e)-at)*vec2(cos(e),1.); float size=.8+.5*h21(vec2(k,9.)); float r=length(o)/size;
            float slow=.8+.2*sin(time*(.5+h21(vec2(k,6.))*.6)+k*2.4);
            float flame=exp(-dot(o*vec2(1.7,1.),o*vec2(1.7,1.))/(size*size*.00007));
            c+=slow*(.6+.4*h21(vec2(k,3.)))*(vec3(1.,.55,.2)*flame*.42+vec3(1.,.42,.12)*(.045*exp(-r*r*900.)+.028*exp(-r*22.))); }
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
          gl_FragColor.rgb+=(h21(gl_FragCoord.xy*.013+fract(time))-.5)/170.; // hides banding in the dark
        }`
    })
  );
  backdrop.renderOrder = -10;
  backdrop.frustumCulled = false;
  scene.add(backdrop);

  /* table */
  const addTable = (hx, hz) => {
    const top = new THREE.PlaneGeometry(hx * 2, hz * 2).rotateX(-Math.PI / 2);
    const uv = top.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ((hx * 2) / 26), uv.getY(i) * ((hz * 2) / 26));
    const m = new THREE.Mesh(top, mats.table);
    m.position.y = TABLE;
    m.receiveShadow = true;
    const edge = new THREE.Mesh(sweep(hx, hz, [...arc(0, TABLE - 0.35, 0.35, 0.35, 90, 0, 8), [0.35, TABLE - 1.1], [0.2, TABLE - 1.25], [0.2, TABLE - 2.2]], { scale: 26 }), mats.tableEdge);
    fixed.add(m, edge);
  };

  // the floorboards, for the 2D view, which looks straight past the table's edge
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: oak.map, color: '#3a2c22', roughness: 1 }));
  for (let i = 0; i < 4; i++) ground.geometry.attributes.uv.setXY(i, (i % 2) * 6, (i >> 1) * 6);
  ground.position.y = TABLE - 9;
  ground.visible = false;
  scene.add(ground);

  /* a few things left on the table, well clear of the board */
  const turned = (pts, mat) => new THREE.Mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 48), mat);
  const setDown = (parts, x, z, turn = 0) => {
    const g = new THREE.Group();
    parts.forEach((m) => {
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    });
    g.position.set(x, TABLE, z);
    g.rotation.y = turn;
    fixed.add(g);
  };
  const addTankard = (x, z) => {
    const body = turned([[0, 0], [1.02, 0], [1.08, 0.08], [1.04, 0.2], [0.93, 0.32], [0.9, 1.1], [0.94, 1.16], [0.94, 1.26], [0.89, 1.32], [0.84, 2.25], [0.9, 2.33], [0.88, 2.4], [0.8, 2.36], [0.79, 1.9]], mats.pewter);
    const ale = new THREE.Mesh(new THREE.CircleGeometry(0.8, 40).rotateX(-Math.PI / 2), mats.ale);
    ale.position.y = 2.05;
    const curve = new THREE.CatmullRomCurve3([[0.84, 2.05], [1.35, 2.12], [1.68, 1.7], [1.6, 1.05], [1.25, 0.6], [0.9, 0.55]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
    setDown([body, ale, new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.11, 10), mats.pewter)], x, z, -0.7);
  };
  const addMap = (x, z, turn) => {
    // a sheet rolled up: a spiral seen from its ends
    const spiral = [];
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 6.4;
      const r = 0.2 + (i / 90) * 0.24;
      spiral.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const pos = [];
    const idx = [];
    spiral.forEach(([y, w], i) => {
      pos.push(-2.5, y, w, 2.5, y, w);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const roll = new THREE.Mesh(geo, mats.parchment);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.455, 0.455, 0.3, 32, 1, true).rotateZ(Math.PI / 2), mats.ribbon);
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.07, 20), mats.ribbon);
    seal.position.y = 0.47;
    [roll, band, seal].forEach((m) => (m.position.y += 0.45));
    setDown([roll, band, seal], x, z, turn);
  };
  const addCoins = (x, z) => {
    const r = rand(12);
    const coin = turned([[0, 0.035], [0.2, 0.035], [0.23, 0.05], [0.27, 0.05], [0.285, 0.035], [0.285, 0], [0, 0]].reverse(), mats.brass).geometry;
    const at = [];
    for (let i = 0; i < 6; i++) at.push([(r() - 0.5) * 0.05, i * 0.05, (r() - 0.5) * 0.05, 0]);
    for (let i = 0; i < 3; i++) at.push([0.62 + (r() - 0.5) * 0.05, i * 0.05, 0.22 + (r() - 0.5) * 0.05, 0]);
    at.push([-0.55, 0, 0.35, 0], [0.2, 0, 0.75, 0], [-0.35, 0, -0.45, 0], [1.15, 0, -0.15, 0], [0.75, 0, -0.55, 0]);
    setDown(at.map(([cx, y, cz, lean]) => {
      const m = new THREE.Mesh(coin, mats.brass);
      m.position.set(cx, y, cz);
      m.rotation.z = lean;
      return m;
    }), x, z);
  };

  /* candles */
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { time: { value: 0 }, seed: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);
      vec3 up=normalize(mat3(viewMatrix)*vec3(0.,1.,0.)); vec3 right=normalize(cross(up,vec3(0.,0.,1.)));
      vec3 u2=normalize(mix(vec3(0.,1.,0.),up,.75));
      vec2 s=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
      gl_Position=projectionMatrix*vec4(c.xyz+right*position.x*s.x+u2*(position.y+.5)*s.y,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float time,seed; ${NOISE}
      void main(){ vec2 p=vUv; float sway=(vn(vec2(time*1.7+seed*9.,p.y*1.4-time*1.3))-.5)*.34*p.y*p.y;
        float x=(p.x-.5-sway)*2.; float y=p.y;
        float w=.42*pow(max(y,0.),.42)*pow(max(1.-y,0.),.85)*1.75; 
        float body=smoothstep(w,w*.35,abs(x)); float core=smoothstep(w*.62,0.,abs(x))*smoothstep(.95,.25,y);
        vec3 c=mix(vec3(1.,.36,.06),vec3(1.,.64,.2),body*smoothstep(1.,.2,y)); c=mix(c,vec3(1.,.95,.78),core);
        c=mix(vec3(.12,.22,.8),c,smoothstep(.0,.16,y));
        float a=body*smoothstep(0.,.05,y); gl_FragColor=vec4(c*a*1.25,a); }`
  });
  const [haloC, hx] = canvasOf(128);
  {
    const g = hx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,170,80,.5)');
    g.addColorStop(0.18, 'rgba(255,150,60,.26)');
    g.addColorStop(0.5, 'rgba(255,120,40,.06)');
    g.addColorStop(1, 'rgba(255,110,30,0)');
    hx.fillStyle = g;
    hx.fillRect(0, 0, 128, 128);
  }
  const haloTex = new THREE.CanvasTexture(haloC);
  haloTex.colorSpace = THREE.SRGBColorSpace;
  const candles = [];
  const addCandle = (group, x, z, h, r) => {
    const g = new THREE.Group();
    g.position.set(x, TABLE, z);
    const lathe = (pts, mat) => {
      const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 40), mat);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const w = r + 0.75;
    lathe([[0, 0.16], [w * 0.9, 0.16], [w, 0.34], [w + 0.07, 0.34], [w + 0.05, 0.2], [w * 0.86, 0.02], [w * 0.8, 0], [0, 0]].reverse(), mats.brass);
    lathe([[r + 0.14, 0.16], [r + 0.14, 0.5], [r + 0.2, 0.55], [r + 0.13, 0.6], [r * 0.9, 0.6]], mats.brass);
    const wax = lathe([[r, 0.4], [r * 1.02, h * 0.5], [r, h - 0.12], [r * 1.05, h - 0.02], [r * 0.96, h + 0.04], [r * 0.8, h - 0.03], [r * 0.4, h - 0.12], [0, h - 0.13]], mats.wax);
    wax.castShadow = false;
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4 + x;
      const len = 0.4 + ((i * 37) % 10) / 9;
      const drip = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, len, 4, 10), mats.wax);
      drip.position.set(Math.cos(a) * r, h - len / 2 - 0.06, Math.sin(a) * r);
      g.add(drip);
    }
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.34, 6), mats.wick);
    wick.position.y = h - 0.0;
    g.add(wick);
    const mat = flameMat.clone();
    mat.uniforms.seed.value = candles.length * 3.7;
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    flame.position.y = h + 0.06;
    flame.scale.set(0.82, 1.35, 1);
    flame.frustumCulled = false;
    flame.renderOrder = 3;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.y = h + 0.6;
    halo.scale.setScalar(7);
    g.add(flame, halo);
    group.add(g);
    candles.push({ mat, halo, flame, top: new THREE.Vector3(x, TABLE + h + 0.7, z), seed: candles.length * 3.7 });
  };
  const candleLights = [0, 1].map(() => {
    const l = new THREE.PointLight('#ff9d45', 0, 40, 1.7);
    scene.add(l);
    return l;
  });

  /* dust in the lamplight */
  const dust = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.PointsMaterial({ size: 0.075, map: haloTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  {
    const r = rand(9);
    dust.geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 90 * 3 }, (_, i) => (i % 3 === 1 ? 1 + r() * 9 : (r() - 0.5) * 30)), 3));
    dust.visible = !still;
    scene.add(dust);
  }

  /* ---------- things that change with the game ---------- */

  let N = 20;
  let fixed = new THREE.Group(); // board, trays, candles
  scene.add(fixed);
  const cubes = new Map(); // "row,col" -> mesh
  const pools = []; // per player, meshes waiting in the tray
  const cubeLayer = new THREE.Group();
  scene.add(cubeLayer);
  let traySlots = [];
  let occData;

  const cellPos = (key, y = REST) => {
    const [r, c] = key.split(',').map(Number);
    return new THREE.Vector3(c - (N - 1) / 2, y, r - (N - 1) / 2);
  };

  /* tweens */
  const tweens = new Set();
  const tween = (ms, step, { delay = 0, curve = ease.out, quiet = false } = {}) =>
    new Promise((done) => {
      if (still) {
        step(1);
        dirty = shadowsDirty = true;
        return done();
      }
      tweens.add({ start: performance.now() + delay, ms, step, curve, done, quiet }); // quiet: nothing that casts a shadow moves
    });
  let dirty = true;
  let shadowsDirty = true;

  /* the candles answer big moments, and heavy things shake the table a little */
  const mood = { flare: 0, hush: 0, shake: 0 };
  const flare = (power, ms) => tween(ms, (t) => (mood.flare = power * Math.sin(Math.min(1, t * 1.02) * Math.PI)), { curve: (t) => t, quiet: true });
  const shake = (amount) => still || (mood.shake = Math.max(mood.shake, amount));
  const fx = createFx({ scene, still, lite, tween, noise: NOISE, size: CUBE, floor: WELL, rest: REST, cubeGeo, flare, shake });

  const setOcc = (key, player, amount) => {
    const [r, c] = key.split(',').map(Number);
    const i = ((r + 1) * (N + 2) + c + 1) * 4;
    const col = player == null ? null : cubeTint[player];
    for (let k = 0; k < 3; k++) occData[i + k] = col ? col[k] * amount * 255 : 0;
    occData[i + 3] = amount * 255;
    shared.occ.value.needsUpdate = true;
  };
  const cubeTint = CUBE_LOOKS.map((p) => linear(p.body).toArray());

  const strip = (labels, vertical) => {
    const px = lite ? 72 : 112;
    const [c, x] = canvasOf(vertical ? px : px * N, vertical ? px * N : px);
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = vertical ? `800 ${px * 0.5}px Alegreya, Georgia, serif` : `700 ${px * 0.46}px Cinzel, Georgia, serif`;
    labels.forEach((t, i) => {
      const at = (i + 0.5) * px;
      if (vertical) x.fillText(t, px / 2, at);
      else x.fillText(t, at, px / 2 + px * 0.03);
    });
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    return tex;
  };

  const mesh = (geo, mat, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    fixed.add(m);
    return m;
  };

  const addTray = (cx, cz, hx, hz) => {
    const t = new THREE.Group();
    const add = (geo, mat, cast) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      t.add(m);
      return m;
    };
    const lining = new THREE.PlaneGeometry(hx * 2, hz * 2).rotateX(-Math.PI / 2);
    const uv = lining.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * hx * 0.7, uv.getY(i) * hz * 0.7);
    add(lining, mats.felt, false).position.y = 0.1;
    add(sweep(hx, hz, [[0, 0.1], [0, 0.28], ...arc(0.13, 0.28, 0.13, 0.09, 180, 0, 8), [0.27, 0.12], ...arc(0.27, 0.05, 0.07, 0.07, 90, 0, 4), [0.34, 0]], { scale: 8 }), mats.tray, true);
    add(sweep(hx, hz, [[-0.02, 0.27], [0, 0.3], ...arc(0.13, 0.285, 0.145, 0.105, 180, 0, 8), [0.29, 0.14]], { arm: 0.75 }), mats.brass, false);
    t.position.set(cx, TABLE, cz);
    fixed.add(t);
  };

  let portrait = false;
  /** Stops everything that is moving. */
  const quiet = () => {
    tweens.clear();
    fx.clear();
    Object.assign(mood, { flare: 0, hush: 0, shake: 0 });
    statuses.clear();
    hasted = 0;
    selected = null;
    held = null;
    wonMat?.dispose();
    wonMat = null;
  };
  /** Builds the table for a board size and a set of players. */
  const build = ({ size, players, perPlayer }) => {
    N = size;
    quiet();
    fixed.traverse((o) => o.geometry && o.geometry.dispose());
    scene.remove(fixed);
    fixed = new THREE.Group();
    scene.add(fixed);
    cubeLayer.clear();
    cubes.clear();
    pools.length = 0;
    clearMarks();

    occData = new Uint8Array((N + 2) * (N + 2) * 4);
    shared.occ.value?.dispose();
    shared.occ.value = new THREE.DataTexture(occData, N + 2, N + 2);
    shared.occ.value.magFilter = shared.occ.value.minFilter = THREE.LinearFilter;
    shared.occ.value.needsUpdate = true;
    shared.gridN.value = N;
    const H = N / 2;
    shared.boardOut.value = H + FRAME_OUT;

    mesh(makeWells(N), mats.wells, false);
    mesh(sweep(H, H, [[0, 0], [BAND, 0]]), mats.band, false);
    mesh(sweep(H, H, FRAME, { scale: 8 }), mats.frame);
    // two brass lines let into the wood: one round the squares, one round the letters
    mesh(sweep(H, H, [[0.03, 0], [0.04, 0.012], [0.075, 0.012], [0.085, 0]]), mats.brass, false);
    mesh(sweep(H, H, [[BAND, 0], [BAND + 0.01, 0.022], [BAND + 0.09, 0.022], [BAND + 0.1, 0]]), mats.brass, false);
    // corner brackets hug the moulding
    const hug = FRAME.slice(3, -9).map(([d, y]) => [d + (d > BAND + 1 ? 0.022 : 0), y + 0.022]);
    mesh(sweep(H, H, hug, { arm: 1.9 }), mats.brass);
    const rivets = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const o = H + BAND + 0.62;
        rivets.push([sx * o, 0.275, sz * o, 1.7], [sx * (o - 0.82), 0.262, sz * o, 1], [sx * o, 0.262, sz * (o - 0.82), 1]);
      }
    }
    // small brass studs every few squares help you count across a big board
    const step = N === 20 ? 5 : N === 12 ? 4 : 5;
    const studs = [];
    for (let a = step; a < N; a += step) for (let b = step; b < N; b += step) studs.push([a - H, 0.0, b - H, 0.62]);
    const all = [...rivets, ...studs];
    const dome = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.brass, all.length);
    all.forEach(([x, y, z, s], i) => dome.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.6, s))));
    dome.receiveShadow = true;
    fixed.add(dome);

    // letters and numbers, inlaid in brass
    const letters = strip(Array.from({ length: N }, (_, i) => String.fromCharCode(65 + i)), false);
    const numbers = strip(Array.from({ length: N }, (_, i) => String(i + 1)), true);
    const inlay = (tex) => new THREE.MeshStandardMaterial({ color: '#f0c26a', alphaMap: tex, transparent: true, metalness: 0.75, roughness: 0.36, emissive: '#7a5320', emissiveIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    const mid = H + BAND / 2 + 0.04;
    for (const s of [-1, 1]) {
      const a = mesh(new THREE.PlaneGeometry(N, 1).rotateX(-Math.PI / 2), inlay(letters), false);
      a.position.set(0, 0.004, s * mid);
      const b = mesh(new THREE.PlaneGeometry(1, N).rotateX(-Math.PI / 2), inlay(numbers), false);
      b.position.set(s * mid, 0.004, 0);
    }

    // a tray of waiting cubes per player: beside the board, or above and below it on a tall screen
    const across = Math.ceil(players.length / 2);
    // long rows would run past the board: such a tray shows as many as fit, and stays full until the rest are used
    const cols = Math.min(Math.ceil(perPlayer / 2), Math.max(2, Math.floor((N + 3 - (across - 1) * 1.15) / across / 0.98)));
    const len = cols * 0.98;
    const off = H + FRAME_OUT + 1.75;
    const sides = [[], []];
    players.forEach((p, i) => sides[i % 2].push(p));
    traySlots = [];
    sides.forEach((list, side) => {
      const gap = 1.15;
      const total = list.length * len + (list.length - 1) * gap;
      list.forEach((p, i) => {
        const s = -total / 2 + len / 2 + i * (len + gap);
        const dir = side ? 1 : -1;
        const at = (u, v) => (portrait ? [s + u, dir * off + v] : [dir * off + v, s + u]);
        addTray(...at(0, 0), ...(portrait ? [len / 2 + 0.08, 1.06] : [1.06, len / 2 + 0.08]));
        traySlots[p] = Array.from({ length: cols * 2 }, (_, k) => {
          const [x, z] = at((Math.floor(k / 2) - (cols - 1) / 2) * 0.98, (k % 2 ? 0.49 : -0.49) * -dir);
          return new THREE.Vector3(x, TRAY_REST, z);
        });
      });
    });

    // candles at the back corners
    candles.length = 0;
    const cz = -(H + FRAME_OUT + (portrait ? 5.4 : 1.6));
    const cxx = portrait ? H + 0.5 : H + FRAME_OUT + 4.6;
    addCandle(fixed, -cxx, cz, 4.4, 0.62);
    addCandle(fixed, -cxx + 2.5, cz - 1.9, 2.9, 0.72);
    addCandle(fixed, cxx, cz - 0.4, 3.5, 0.7);
    candleLights[0].position.set(-cxx + 0.8, 4.6, cz + 0.3);
    candleLights[1].position.set(cxx, 3.7, cz + 0.2);

    if (portrait) {
      addTable(H + 9, H + 13);
      addTankard(0.4, cz - 0.6);
      addMap(-H * 0.35, off + 4.4, 0.22);
      addCoins(H * 0.55, off + 3.6);
    } else {
      addTable(H + FRAME_OUT + 10, H + FRAME_OUT + 7);
      addTankard(H + FRAME_OUT + 7.6, -H + 1.6);
      addMap(-H * 1.12, H + FRAME_OUT + 2.7, 0.2);
      addCoins(H * 0.98, H + FRAME_OUT + 2.3);
    }

    lamp.position.set(-13, 10.5, -5.4);
    const reach = H + (lite ? 8 : 10);
    Object.assign(lamp.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 });
    lamp.shadow.camera.updateProjectionMatrix();
    dirty = shadowsDirty = true;
  };

  /* cubes */
  const newCube = (player) => {
    const m = new THREE.Mesh(cubeGeo, cubeMats[player]);
    m.castShadow = m.receiveShadow = true;
    m.userData.player = player;
    // quarter turns so a crowd of cubes doesn't look stamped out; the top stays upright
    cubeLayer.add(m);
    return m;
  };
  const jitter = (m, r) => (m.rotation.y = (r() - 0.5) * 0.05);

  /** Puts every cube where the game says it is. With `drop`, they rain in. */
  const setCubes = (board, left, { drop = false } = {}) => {
    quiet();
    dim(1);
    markLast(null);
    cubeLayer.clear();
    cubes.clear();
    occData.fill(0);
    shared.occ.value.needsUpdate = true;
    const r = rand(3);
    Object.entries(board).forEach(([key, player], i) => {
      const m = newCube(player);
      jitter(m, r);
      m.position.copy(cellPos(key));
      cubes.set(key, m);
      if (drop && !still) {
        m.visible = false;
        const y0 = 7 + r() * 2;
        const tilt = (r() - 0.5) * 1.6;
        tween(620, (t) => {
          m.visible = true;
          const f = Math.min(1, t / 0.72);
          const b = t > 0.72 ? Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.1 : 0;
          m.position.y = REST + (y0 - REST) * (1 - f * f) + b;
          m.rotation.z = tilt * (1 - f);
          setOcc(key, player, Math.max(0, f * 3 - 2));
        }, { delay: 500 + i * 42, curve: (t) => t });
      } else setOcc(key, player, 1);
    });
    traySlots.forEach((slots, player) => {
      pools[player] = [];
      for (let k = 0; k < Math.min(slots.length, left[player] || 0); k++) {
        const m = newCube(player);
        jitter(m, r);
        m.rotation.y *= 3;
        m.position.copy(slots[k]);
        pools[player].push(m);
      }
    });
    dirty = shadowsDirty = true;
  };

  // up and over, a short hang above the square, then a proper drop
  const hop = (m, from, to, height, ms, streak) => {
    const job = (m.userData.job = {}); // a newer move of the same cube takes over
    const spin = m.rotation.y;
    const over = to.clone().setY(Math.max(to.y + 1.15, from.y + height * 0.35));
    let landed = false;
    return tween(ms, (t) => {
      if (m.userData.job !== job) return;
      const e = ease.inOut(Math.min(1, t / 0.62));
      if (t < 0.62) {
        m.position.lerpVectors(from, over, e);
        m.position.y += Math.sin(e * Math.PI) * height * 0.7;
      } else {
        const f = Math.min(1, (t - 0.62) / 0.16);
        const b = t > 0.78 ? (t - 0.78) / 0.22 : 0;
        m.position.copy(to);
        m.position.y += (over.y - to.y) * (1 - f * f) + Math.sin(b * Math.PI) * 0.07 * (1 - b);
        m.rotation.z = b ? Math.sin(b * 9) * 0.035 * (1 - b) : 0;
      }
      m.rotation.x = Math.sin(e * Math.PI) * 0.3;
      m.rotation.y = spin * (1 - e);
      if (streak && t < 0.78) fx.trail(m.position);
      if (t >= 0.78 && !landed) {
        landed = true;
        thud(m, to);
      }
      if (t === 1) m.userData.job = null;
    }, { curve: (t) => t });
  };

  /** The board feels a cube land: dust, a small knock, and its neighbours jump. */
  const thud = (m, at) => {
    if (still) return;
    fx.puff(at);
    shake(0.035);
    cubes.forEach((o) => {
      const d = o.position.distanceTo(at);
      if (o === m || d > 1.6 || o === cubes.get(selected) || o.userData.job) return;
      tween(200, (t) => o.userData.job || o === cubes.get(selected) || (o.position.y = REST + Math.sin(t * Math.PI) * 0.045 * (1.7 - d)), { curve: (t) => t });
    });
  };

  /** left: how many cubes the player still has after this one. */
  const place = async (key, player, left = 0) => {
    const pool = pools[player];
    let m = pool.length > left ? pool.pop() : null;
    if (!m) {
      m = newCube(player);
      m.position.copy(pool[pool.length - 1]?.position || new THREE.Vector3(0, 6, 0)).y += CUBE;
    }
    cubes.set(key, m);
    const to = cellPos(key);
    const dist = m.position.distanceTo(to);
    tween(200, (t) => cubes.get(key) === m && setOcc(key, player, t), { delay: 520 });
    await hop(m, m.position.clone(), to, 2 + dist * 0.12, 820, hasted-- > 0);
    if (cubes.get(key) === m) markLast(key);
  };
  const move = async (from, to) => {
    const m = cubes.get(from);
    const player = m.userData.player;
    if (selected === from) selected = null;
    if (held?.m === m) held = null;
    cubes.delete(from);
    cubes.set(to, m);
    if (statuses.has(from)) {
      statuses.set(to, statuses.get(from)); // a ward travels with its cube
      statuses.delete(from);
    }
    tween(200, (t) => !cubes.has(from) && setOcc(from, player, 1 - t));
    tween(260, (t) => cubes.get(to) === m && setOcc(to, player, t), { delay: 480 });
    const a = m.position.clone();
    const b = cellPos(to);
    await hop(m, a, b, 0.7 + a.distanceTo(b) * 0.12, 760, hasted-- > 0);
    if (cubes.get(to) === m) markLast(to);
  };

  /* picking a cube up */
  let selected = null;
  const LIFT = 0.85;
  const select = (key) => {
    const was = selected;
    selected = key;
    for (const [k, up] of [[was, false], [key, true]]) {
      const m = k && cubes.get(k);
      if (!m) continue;
      const y0 = m.position.y;
      const y1 = up ? REST + LIFT : REST;
      const lean = m.rotation.x;
      if (up) fx.puff(cellPos(k), 0.5);
      const player = m.userData.player;
      tween(up ? 340 : 200, (t) => {
        if (cubes.get(k) !== m || m.userData.job) return;
        m.position.y = y0 + (y1 - y0) * t;
        m.rotation.x = lean + ((up ? 0.16 : 0) - lean) * t;
        if (!up) m.rotation.z *= 1 - t;
        setOcc(k, player, up ? 1 - t * 0.75 : 0.25 + t * 0.75);
      }).then(() => !up && cubes.get(k) === m && !m.userData.job && thud(m, cellPos(k)));
    }
  };

  /* carrying a cube under a finger or the mouse */
  let held = null; // { key, m, to }: its square, the cube, and where it is heading
  const grab = (key) => {
    const m = cubes.get(key);
    if (!m) return;
    m.userData.job = {};
    fx.puff(cellPos(key), 0.5);
    held = { key, m, to: cellPos(key, REST + 1) };
    setOcc(key, m.userData.player, 0.25);
  };
  /** Carries the cube over the square you point at (the same one a tap there would mean) and returns it. */
  const carry = (x, y) => {
    if (!held) return null;
    const key = pick(x, y);
    const hit = new THREE.Vector3();
    if (key && cubes.has(key)) hit.copy(cellPos(key));
    else if (!ray.ray.intersectPlane(plane, hit)) return null;
    const lim = N / 2 + 2;
    held.to.set(THREE.MathUtils.clamp(hit.x, -lim, lim), REST + 1, THREE.MathUtils.clamp(hit.z, -lim, lim));
    return key;
  };
  /** Lets go. With a square, the cube waits above it for the move to be confirmed; without, it goes home. */
  const letGo = (over) => {
    const mine = held;
    if (!mine) return;
    if (over) {
      mine.to = cellPos(over, REST + 0.7);
      tween(1600, () => {}, { quiet: true }).then(() => held === mine && letGo(null));
      return;
    }
    held = null;
    const { m, key } = mine;
    const from = m.position.clone();
    const home = cellPos(key, selected === key ? REST + LIFT : REST);
    const job = (m.userData.job = {});
    tween(260, (t) => {
      if (m.userData.job !== job) return;
      m.position.lerpVectors(from, home, t);
      m.rotation.x *= 1 - t;
      m.rotation.z *= 1 - t;
      if (cubes.get(key) === m) setOcc(key, m.userData.player, selected === key ? 0.25 : 0.25 + t * 0.75);
      if (t === 1) m.userData.job = null;
    });
  };

  /* spells. Statuses live on the cube itself, so they go where it goes. */
  const statuses = new Map(); // "row,col" -> { frozen, warded } groups
  let hasted = 0;
  const setStatus = (key, kind, on, { instant = false } = {}) => {
    const m = cubes.get(key);
    const has = statuses.get(key) || {};
    if (!m || !!has[kind] === !!on) return;
    if (on) {
      has[kind] = kind === 'frozen' ? fx.freeze(instant) : fx.ward(instant);
      m.add(has[kind]);
    } else {
      has[kind].removeFromParent();
      has[kind].userData.end?.();
      delete has[kind];
      if (!instant) (kind === 'frozen' ? fx.thaw : fx.wardEnd)(m.position);
    }
    statuses.set(key, has);
    dirty = shadowsDirty = true;
  };
  /** Plays a spell. target is a square, or for Haste the caster. Resolves when it has landed. */
  const cast = async (spell, target) => {
    if (spell !== 'haste' && !cubes.has(target)) return undefined;
    if (spell === 'haste') {
      hasted = 2;
      return fx.haste(N / 2 + 0.06, [...(pools[target] || [])]);
    }
    const m = cubes.get(target);
    if (spell === 'ward') {
      fx.wardCast(m.position);
      setStatus(target, 'warded', true);
      return tween(700, () => {}, { quiet: true });
    }
    if (spell === 'frost') {
      await fx.frostCast(m.position);
      if (cubes.get(target) === m) setStatus(target, 'frozen', true);
      return tween(700, () => {}, { quiet: true });
    }
    const { player } = m.userData;
    // the square is free as soon as the spell is cast, even while the cube still burns
    cubes.delete(target);
    if (selected === target) selected = null;
    if (held?.m === m) held = null;
    m.userData.job = {};
    const lost = statuses.get(target);
    statuses.delete(target);
    const near = candles.map((c) => c.top).sort((a, b) => a.distanceTo(m.position) - b.distanceTo(m.position))[0];
    const hot = withOcclusion(cubeMats[player].clone(), 'cube');
    m.material = hot;
    await fx.fireball(m, near.clone(), cubeTintOf(player), {
      char: (t) => {
        hot.color.setScalar(1 - 0.93 * t);
        hot.emissive.set('#ff4a0a');
        hot.emissiveIntensity = 0.7 * Math.sin(t * Math.PI);
      },
      gone: () => {
        Object.values(lost || {}).forEach((s) => s.userData.end?.());
        m.removeFromParent();
        hot.dispose();
        if (cubes.has(target)) return;
        setOcc(target, null, 0);
        if (lastMark.visible && lastMark.position.distanceTo(cellPos(target, WELL)) < 0.1) markLast(null);
        dirty = shadowsDirty = true;
      }
    });
  };
  const cubeTintOf = (p) => linear(CUBE_LOOKS[p].body);

  /** A cube that can't be lifted rattles, and the cubes it holds in place glow. */
  const refuse = (key, others = []) => {
    const m = cubes.get(key);
    if (!m || m.userData.job) return;
    const x = cellPos(key).x;
    tween(420, (t) => m.userData.job || (m.position.x = x + Math.sin(t * 26) * 0.05 * (1 - t)), { curve: (t) => t });
    others.forEach((k) => {
      const o = cubes.get(k);
      const base = cubeMats[o.userData.player];
      const hot = withOcclusion(base.clone(), 'cube');
      hot.emissive.set('#ff3300');
      hot.color.setScalar(0.5);
      o.material = hot;
      tween(1500, (t) => (hot.emissiveIntensity = Math.sin(t * Math.PI) * 0.75), { curve: (t) => t }).then(() => {
        if (o.material === hot) o.material = base;
        hot.dispose();
      });
    });
  };

  /* marks in the squares */
  const [ringC, rx] = canvasOf(128);
  // alpha maps are read as brightness, so they need a black ground
  rx.fillRect(0, 0, 128, 128);
  rx.strokeStyle = '#fff';
  rx.lineWidth = 6;
  rx.shadowColor = '#fff';
  rx.shadowBlur = 16;
  rx.beginPath();
  rx.roundRect(17, 17, 94, 94, 18);
  rx.stroke();
  const ringTex = new THREE.CanvasTexture(ringC);
  const [dotC, dx] = canvasOf(64);
  dx.fillRect(0, 0, 64, 64);
  dx.translate(32, 32);
  dx.rotate(Math.PI / 4);
  dx.fillStyle = '#fff';
  dx.shadowColor = '#fff';
  dx.shadowBlur = 5;
  dx.fillRect(-13, -13, 26, 26);
  const dotTex = new THREE.CanvasTexture(dotC);
  const glow = (tex, opacity) =>
    new THREE.MeshBasicMaterial({ alphaMap: tex, color: '#ffcf73', transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 });
  const ringMat = glow(ringTex, 0.9);
  const dotMat = glow(dotTex, 0.6);
  const flat = new THREE.PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2);
  const dotFlat = new THREE.PlaneGeometry(0.32, 0.32).rotateX(-Math.PI / 2);
  const ringMarks = new THREE.InstancedMesh(flat, ringMat, 400);
  const dotMarks = new THREE.InstancedMesh(dotFlat, dotMat, 400);
  // a spell's targets: a bright band round the top of the cube, with a dark edge so it shows on any colour
  const [aimC, ax] = canvasOf(128);
  for (const [w, c] of [[22, 'rgba(20,8,2,.75)'], [13, '#fff']]) {
    ax.lineWidth = w;
    ax.strokeStyle = c;
    ax.beginPath();
    ax.roundRect(13, 13, 102, 102, 20);
    ax.stroke();
  }
  const aimMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(aimC), transparent: true, depthWrite: false, toneMapped: false });
  const aimMarks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2), aimMat, 400);
  const lastMark = new THREE.Mesh(flat, glow(ringTex, 0.5));
  const cursor = new THREE.Mesh(flat, glow(ringTex, 1));
  for (const m of [ringMarks, dotMarks, aimMarks]) {
    m.frustumCulled = false;
    m.count = 0;
  }
  // cubes that would be cut off, other players' picked-up cubes, and the squares they drag over
  const warnMat = aimMat.clone();
  const warnMarks = new THREE.InstancedMesh(aimMarks.geometry, warnMat, 400);
  const peerCubes = new THREE.InstancedMesh(aimMarks.geometry, aimMat.clone(), 6);
  const peerSquares = new THREE.InstancedMesh(flat, glow(ringTex, 1), 6);
  peerSquares.material.color.set('#ffffff');
  for (const m of [warnMarks, peerCubes, peerSquares]) {
    m.frustumCulled = false;
    m.count = 0;
  }
  warnMat.color.set('#ffd21f');
  lastMark.visible = cursor.visible = false;
  scene.add(ringMarks, dotMarks, aimMarks, warnMarks, peerCubes, peerSquares, lastMark, cursor);
  const fill = (inst, keys, y = WELL + 0.008) => {
    const mat4 = new THREE.Matrix4();
    keys.forEach((k, i) => inst.setMatrixAt(i, mat4.setPosition(cellPos(k, y))));
    inst.count = keys.length;
    inst.instanceMatrix.needsUpdate = true;
    dirty = true;
  };
  /** rings: where the lifted cube can go. dots: where a new cube can go. aim: cubes a spell can hit. */
  const setMarks = ({ rings = [], dots = [], aim = [], color = '#ffcf73' }) => {
    aimMat.color.set(color);
    fill(aimMarks, aim, REST + CUBE / 2 + 0.04);
    // cubes the spell can't touch step back
    const hit = new Set(aim);
    cubes.forEach((m, k) => {
      const { player } = m.userData;
      if (m.material === cubeMats[player] && aim.length && !hit.has(k)) m.material = shadeMats[player];
      else if (m.material === shadeMats[player] && (!aim.length || hit.has(k))) m.material = cubeMats[player];
    });
    fill(ringMarks, rings);
    fill(dotMarks, dots);
  };
  const TOP = REST + CUBE / 2 + 0.04;
  const setWarning = (keys) => fill(warnMarks, keys, TOP);
  /** What other players hold and drag: lists of { key, color }. */
  const setPeers = (holding, dragging) => {
    for (const [inst, list, y] of [[peerCubes, holding, TOP + 0.01], [peerSquares, dragging, WELL + 0.02]]) {
      const shown = list.slice(0, 6);
      shown.forEach((p, i) => inst.setColorAt(i, new THREE.Color(p.color)));
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      fill(inst, shown.map((p) => p.key), y);
    }
  };
  /** Another player points at a square. */
  const ping = (key, color) => {
    const at = cellPos(key, cubes.has(key) ? TOP + 0.02 : 0.03);
    const m = new THREE.Mesh(flat, glow(ringTex, 1));
    m.material.color.set(color);
    m.position.copy(at);
    scene.add(m);
    const drop = () => {
      m.removeFromParent();
      m.material.dispose();
      dirty = true;
    };
    if (still) return setTimeout(drop, 1200);
    fx.ripple(at, color, 1.5, 900);
    fx.ripple(at, color, 1.5, 900, 0.8, 220);
    return tween(1200, (t) => (m.material.opacity = Math.min(1, (1 - t) * 2)), { curve: (t) => t, quiet: true }).then(drop);
  };
  const markLast = (key) => {
    lastMark.visible = !!key;
    if (key) lastMark.position.copy(cellPos(key, WELL + 0.012));
    dirty = true;
  };
  const setCursor = (key) => {
    cursor.visible = !!key;
    if (key) cursor.position.copy(cellPos(key, 0.012));
    dirty = true;
  };

  /* the see-through cube under the pointer */
  const ghost = new THREE.Mesh(cubeGeo);
  ghost.visible = false;
  scene.add(ghost);
  const ghostMats = cubeMats.map((m) => {
    const g = withOcclusion(m.clone(), 'cube');
    g.transparent = true;
    g.opacity = 0.5;
    return g;
  });
  const setGhost = (key, player) => {
    ghost.visible = !!key;
    if (key) {
      ghost.material = ghostMats[player];
      ghost.position.copy(cellPos(key, REST + 0.05));
    }
    dirty = true;
  };

  const shadeMats = cubeMats.map((m) => {
    const s = withOcclusion(m.clone(), 'cube');
    s.color.setScalar(0.3);
    s.envMapIntensity = 0.4;
    return s;
  });

  /* winning */
  let wonMat = null;
  const dim = (k) => cubeMats.forEach((m) => m.color.setScalar(k));
  const celebrate = (line) => {
    if (!line.length || line.some((k) => !cubes.has(k))) return;
    const player = cubes.get(line[0]).userData.player;
    clearMarks();
    wonMat = withOcclusion(cubeMats[player].clone(), 'cube');
    wonMat.emissive.set('#ffffff');
    wonMat.emissiveMap = cubeMats[player].userData.gold;
    wonMat.emissiveIntensity = 0;
    line.forEach((k, i) => {
      const m = cubes.get(k);
      m.material = wonMat;
      tween(900, (t) => {
        const e = ease.inOut(t);
        m.position.y = REST + e * 0.95;
        m.rotation.y = e * Math.PI * 2;
        setOcc(k, player, 1 - e * 0.8);
      }, { delay: i * 110, curve: (t) => t });
    });
    tween(1200, (t) => {
      wonMat.emissiveIntensity = t * 1.1;
      dim(1 - t * 0.62); // the rest of the board steps back
    });
    // the candles leap up while the lamp drops back, so the line is what's lit
    tween(900, (t) => (mood.hush = t), { quiet: true });
    if (!still) flare(1.5, 2600);
    fx.winLine(cellPos(line[0]), cellPos(line[line.length - 1]));
  };

  function clearMarks() {
    setMarks({});
    setWarning([]);
    setPeers([], []);
    markLast(null);
    setGhost(null);
    setCursor(null);
  }

  /* ---------- camera ---------- */

  let flight = null;
  let free = true; // false while the lens changes
  let grabbing = false; // a finger is on a cube, so it mustn't turn the camera too
  const setGrabbing = (on) => {
    grabbing = on;
    controls.enabled = free && !on;
  };
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !still;
  controls.dampingFactor = 0.08;
  controls.minPolarAngle = 0.0001;
  controls.maxPolarAngle = 1.46;
  controls.minDistance = 7;
  controls.zoomToCursor = true;
  controls.screenSpacePanning = false;
  controls.addEventListener('change', () => (dirty = true));
  controls.addEventListener('start', () => {
    if (!flight) return;
    const { end } = flight;
    flight = null;
    settle({ ...end, position: camera.position, target: controls.target });
  });

  // flat is the 2D view: straight down through a very long lens, so there is no perspective
  const VIEWS = { table: [-0.3, 0.84], flat: [0, 0.0001], low: [-0.62, 1.3] };
  const LENS = 30;
  const LONG_LENS = 4;
  let inset = { top: 0.12, bottom: 0.16 };
  /** Where the camera has to be for the whole board to fit the screen. */
  const framing = (view) => {
    const fov = view === 'flat' ? LONG_LENS : LENS;
    let [az, polar] = VIEWS[view];
    if (portrait && view === 'table') [az, polar] = [az * 0.4, 0.62]; // squarer and steeper, so it fills a narrow screen
    const dir = new THREE.Vector3().setFromSphericalCoords(1, polar, az);
    const target = new THREE.Vector3(0, 0, 0);
    if (view === 'low') {
      const mean = new THREE.Vector3();
      cubes.forEach((m) => mean.add(m.position));
      if (cubes.size) target.copy(mean.divideScalar(cubes.size)).setY(0);
      // look a little past the cubes, so the room shows above the far edge
      const away = Math.max(13, N * 0.8) * Math.max(1, 1.1 / camera.aspect);
      target.addScaledVector(new THREE.Vector3(dir.x, 0, dir.z).normalize(), -away * 0.22);
      return { fov, target, position: target.clone().addScaledVector(dir, away * 1.2) };
    }
    // 2D trades the frame for bigger squares: the letters stay, the moulding may leave the screen
    const e = N / 2 + (view === 'flat' ? 1.15 : portrait ? 2 : 2.5);
    const box = { x0: -e, x1: e, z0: -e, z1: e };
    if (portrait && N > 12 && cubes.size) {
      // a narrow screen can't show 20 squares at a readable size: frame the cubes and the room to play round them
      const p = [...cubes.keys()].map((k) => cellPos(k));
      const fit = (vals) => {
        const mid = (Math.min(...vals) + Math.max(...vals)) / 2;
        const half = Math.min(e, Math.max(5.5, (Math.max(...vals) - Math.min(...vals)) / 2 + 2));
        const c = THREE.MathUtils.clamp(mid, half - e, e - half);
        return [c - half, c + half];
      };
      [box.x0, box.x1] = fit(p.map((v) => v.x));
      [box.z0, box.z1] = fit(p.map((v) => v.z));
    }
    const centre = new THREE.Vector3((box.x0 + box.x1) / 2, 0, (box.z0 + box.z1) / 2);
    const up = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), az);
    const corners = [[box.x0, box.z0], [box.x1, box.z0], [box.x1, box.z1], [box.x0, box.z1]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const probe = camera.clone();
    probe.fov = fov;
    probe.updateProjectionMatrix();
    let lo = 5;
    let hi = view === 'flat' ? 1200 : 160;
    let shift = 0;
    for (let i = 0; i < 26; i++) {
      const d = i < 25 ? (lo + hi) / 2 : hi;
      let top, bottom, p;
      target.copy(centre);
      shift = 0;
      // slide the target until the board sits midway between the panels
      for (let j = 0; j < 6; j++) {
        target.addScaledVector(up, (shift * Math.tan((fov * Math.PI) / 360) * d) / Math.max(0.35, Math.cos(polar)));
        probe.position.copy(target).addScaledVector(dir, d);
        probe.lookAt(target);
        probe.updateMatrixWorld();
        p = corners.map((c) => c.clone().project(probe));
        top = Math.max(...p.map((q) => q.y));
        bottom = Math.min(...p.map((q) => q.y));
        shift = inset.bottom - inset.top - (top + bottom) / 2;
      }
      const ok = Math.max(...p.map((q) => Math.abs(q.x))) < 0.985 && top - bottom < 2 - 2 * (inset.top + inset.bottom);
      if (ok) hi = d;
      else lo = d;
    }
    return { fov, target, position: target.clone().addScaledVector(dir, hi) };
  };
  const orbitOf = (f) => new THREE.Spherical().setFromVector3(f.position.clone().sub(f.target));
  // changes the lens; the near and far limits follow, to keep depth precise
  const zoomLens = (fov, dist) => {
    camera.fov = fov;
    camera.near = Math.max(0.5, dist - 45);
    camera.far = Math.max(160, dist * 1.3 + 60);
    camera.updateProjectionMatrix();
    ground.visible = fov < 12;
  };
  const settle = (end) => {
    const flatView = end.fov < LENS;
    const d = end.position.distanceTo(end.target);
    controls.enableRotate = !flatView;
    controls.mouseButtons.LEFT = flatView ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    controls.touches.ONE = flatView ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    controls.minDistance = flatView ? d * 0.2 : 7;
    controls.maxDistance = flatView ? d * (portrait ? 2.6 : 1.3) : 75 / Math.min(1, camera.aspect);
    free = true;
    controls.enabled = !grabbing;
    zoomLens(end.fov, d);
    dust.visible = !still && !flatView;
  };
  const fly = (view, ms = 1100, from) => {
    const end = framing(view);
    const b = orbitOf(end);
    // already there: don't take the camera away for nothing
    if (ms && !from && !flight && end.fov === camera.fov && end.position.distanceTo(camera.position) < 0.02 * b.radius && end.target.distanceTo(controls.target) < 0.3) return;
    if (still || !ms) {
      flight = null;
      controls.target.copy(end.target);
      camera.position.copy(end.position);
      settle(end);
      dirty = true;
      return;
    }
    const start = from || { target: controls.target.clone(), position: camera.position.clone() };
    const a = orbitOf(start);
    a.theta = b.theta + Math.atan2(Math.sin(a.theta - b.theta), Math.cos(a.theta - b.theta));
    // changing lens is one move that can't be interrupted halfway
    if (end.fov !== camera.fov) free = controls.enabled = false;
    controls.minDistance = 0;
    controls.maxDistance = Infinity;
    flight = { a, b, t0: start.target.clone(), t1: end.target, start: performance.now(), ms, f0: camera.fov, end };
  };
  const opening = () => {
    const end = framing('table');
    const s = orbitOf(end);
    s.phi = 1.3;
    s.theta -= 0.85;
    s.radius *= 0.62;
    fly('table', 2400, { target: end.target.clone(), position: end.target.clone().add(new THREE.Vector3().setFromSpherical(s)) });
  };

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return false;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const was = portrait;
    portrait = w / h < 0.95;
    dirty = true;
    return was !== portrait;
  };

  /* ---------- pointing ---------- */

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WELL);
  const aimRay = (x, y) => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2), camera);
  };
  const cellAt = (x, z) => {
    const c = Math.floor(x + N / 2);
    const r = Math.floor(z + N / 2);
    return r >= 0 && c >= 0 && r < N && c < N ? `${r},${c}` : null;
  };
  /** The square at a point on the page: the cube drawn there, else the board. */
  const pick = (x, y) => {
    aimRay(x, y);
    let best = null;
    const box = new THREE.Box3();
    const hit = new THREE.Vector3();
    const size = new THREE.Vector3(0.9, 0.86, 0.9);
    cubes.forEach((m, key) => {
      if (!ray.ray.intersectBox(box.setFromCenterAndSize(m === held?.m ? cellPos(key) : m.position, size), hit)) return;
      const d = hit.distanceTo(camera.position);
      if (!best || d < best.d) best = { key, d };
    });
    if (best) return best.key;
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return cellAt(hit.x, hit.z);
  };
  /** Where a square's cube is on the canvas, in CSS pixels, and how wide a square looks there. */
  const locate = (key) => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const at = (p) => (p.project(camera), [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h]);
    const top = cubes.has(key) ? REST + CUBE / 2 : 0;
    const [x, y] = at(cellPos(key, top));
    const [x2, y2] = at(cellPos(key, top).add(new THREE.Vector3(1, 0, 0)));
    return { x, y, size: Math.hypot(x2 - x, y2 - y) };
  };

  /* ---------- frame loop ---------- */

  let slow = 0;
  let crawl = 0;
  let last = 0;
  let drawn = 0;
  let awake = 0;
  let paused = false;
  const frame = (now) => {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const gap = now - last;
    last = now;
    // if the device struggles, draw fewer pixels rather than dropping frames
    if (paused) slow = crawl = 0;
    else if (gap > (lite ? 38 : 26) && gap < 400) slow++;
    else slow = Math.max(0, slow - 0.6);
    if (slow > 45 && ratio > (lite ? 1.25 : 1)) {
      ratio = Math.max(lite ? 1.25 : 1, ratio - 0.25);
      renderer.setPixelRatio(ratio);
      resize();
      slow = 0;
    }
    // and if even that isn't enough, say so once (the game then shows its simple board)
    if (gap > 95 && gap < 1000) crawl += gap;
    else crawl = Math.max(0, crawl - gap * 2);
    if (crawl > 5000 && onStruggle) {
      const tell = onStruggle;
      onStruggle = null;
      tell();
      return;
    }
    if (flight) {
      const t = Math.min(1, (now - flight.start) / flight.ms);
      const e = ease.inOut(Math.max(0, t));
      const { a, b } = flight;
      const half = (f) => Math.tan((f * Math.PI) / 360);
      const fov = flight.f0 + (flight.end.fov - flight.f0) * e;
      // keep the board the same size on screen while the lens changes
      const seen = a.radius * half(flight.f0) + (b.radius * half(flight.end.fov) - a.radius * half(flight.f0)) * e;
      const s = new THREE.Spherical(seen / half(fov), a.phi + (b.phi - a.phi) * e, a.theta + (b.theta - a.theta) * e);
      controls.target.lerpVectors(flight.t0, flight.t1, e);
      camera.position.setFromSpherical(s).add(controls.target);
      zoomLens(fov, s.radius);
      if (t >= 1) {
        settle(flight.end);
        flight = null;
      }
      dirty = true;
    }
    controls.update();
    // keep the board on screen however far it is dragged
    const lim = N / 2;
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -lim, lim);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -lim, lim + 6);
    controls.target.y = 0;
    for (const t of [...tweens]) {
      if (now < t.start) continue;
      const k = Math.min(1, (now - t.start) / t.ms);
      t.step(t.curve(k));
      dirty = true;
      if (!t.quiet) shadowsDirty = true;
      if (k === 1) {
        tweens.delete(t);
        t.done();
      }
    }
    if (held) {
      const { m, to } = held;
      const k = still ? 1 : 1 - Math.exp(-Math.min(50, gap) / 45);
      const dx = to.x - m.position.x;
      const dz = to.z - m.position.z;
      m.position.lerp(to, k);
      m.rotation.z += (THREE.MathUtils.clamp(-dx * 0.5, -0.4, 0.4) - m.rotation.z) * k; // leans into the motion
      m.rotation.x += (THREE.MathUtils.clamp(dz * 0.5, -0.4, 0.4) - m.rotation.x) * k;
      dirty = shadowsDirty = true;
    }
    lamp.intensity = 6.6 * (1 - mood.hush * 0.3);
    if (fx.step(Math.min(0.05, gap / 1000), canvas.height)) dirty = true;
    if (paused) return;
    // with only the candles moving, half the frames are enough, which saves a phone's battery
    if (dirty) awake = now + 500;
    else if (now > awake && now - drawn < 30) return;
    drawn = now;
    const time = now / 1000;
    if (!still) {
      backdrop.material.uniforms.time.value = time % 600;
      backdrop.material.uniforms.fire.value = 0.9 + 0.1 * Math.sin(time * 1.9) * Math.sin(time * 0.83 + 1) + 0.04 * Math.sin(time * 5.3) + mood.flare * 0.5;
      const flick = (s) => 0.88 + 0.12 * Math.sin(time * 7.3 + s) * Math.sin(time * 3.1 + s * 2) + 0.05 * Math.sin(time * 17 + s);
      candles.forEach((c) => {
        c.mat.uniforms.time.value = time;
        c.halo.material.opacity = Math.min(1, flick(c.seed) * (1 + mood.flare * 0.5));
        c.halo.scale.setScalar(7 + mood.flare * 3);
        c.flame.scale.set(0.82 + mood.flare * 0.16, 1.35 + mood.flare * 0.75, 1);
      });
      candleLights[0].intensity = 26 * flick(0) * (1 + mood.flare * 1.5);
      candleLights[1].intensity = 20 * flick(7) * (1 + mood.flare * 1.5);
      statuses.forEach((s) => s.warded && (s.warded.userData.turn.rotation.y = time * 0.9));
      aimMat.opacity = 0.78 + Math.sin(time * 7) * 0.22;
      ringMat.opacity = 0.72 + Math.sin(time * 3.2) * 0.22;
      dust.rotation.y = time * 0.012;
      dust.position.y = Math.sin(time * 0.2) * 0.4;
      warnMat.opacity = 0.7 + Math.sin(time * 6) * 0.3;
      if (selected && cubes.get(selected) && !tweens.size && !held) {
        cubes.get(selected).position.y = REST + LIFT + Math.sin(time * 2.6) * 0.045;
        cubes.get(selected).rotation.z = Math.sin(time * 1.9) * 0.05;
        shadowsDirty = true;
      }
      dirty = true;
    } else {
      candleLights[0].intensity = 90;
      candleLights[1].intensity = 70;
    }
    if (!dirty) return;
    renderer.shadowMap.needsUpdate = shadowsDirty;
    const nudge = new THREE.Vector3();
    if (mood.shake > 0.002) {
      nudge.set(Math.sin(now * 0.09), Math.sin(now * 0.11 + 1), 0).multiplyScalar(mood.shake * (camera.fov / 30)).applyQuaternion(camera.quaternion);
      mood.shake *= Math.exp(-gap / 90);
    } else mood.shake = 0;
    camera.position.add(nudge);
    backdrop.position.copy(camera.position);
    backdrop.scale.setScalar(Math.max(1, camera.near * 0.2));
    renderer.render(scene, camera);
    camera.position.sub(nudge);
    dirty = shadowsDirty = false;
    onDraw?.();
  };
  resize();
  raf = requestAnimationFrame(frame);

  /** Frees the graphics memory. The table can't be used afterwards. */
  const dispose = () => {
    dead = true;
    cancelAnimationFrame(raf);
    controls.dispose();
    const free = (mat) => {
      for (const v of Object.values(mat)) if (v?.isTexture) v.dispose();
      mat.dispose();
    };
    scene.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) [o.material].flat().forEach(free);
    });
    [...cubeMats, ...ghostMats, ...shadeMats].forEach(free);
    scene.environment.dispose();
    shared.occ.value?.dispose();
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
  };

  return {
    build, setCubes, place, move, select, refuse, cast, setStatus, setMarks, markLast, setCursor, setGhost, celebrate,
    setWarning, setPeers, ping, grab, carry, letGo, setGrabbing,
    pick, locate, fly, opening, resize, dispose,
    setInset: (i) => (inset = i),
    setPaused: (on) => {
      paused = on;
      dirty = shadowsDirty = true;
    },
    redraw: () => (dirty = true),
    /** What is on the table, for tests: { "row,col": design } and { "row,col": ['frozen', ...] }. */
    shows: () => ({
      cubes: Object.fromEntries([...cubes].map(([k, m]) => [k, m.userData.player])),
      statuses: Object.fromEntries([...statuses].map(([k, s]) => [k, Object.keys(s)]).filter(([, s]) => s.length)),
      selected
    }),
    stats: () => ({ ratio, ...renderer.info.render, textures: renderer.info.memory.textures })
  };
}
