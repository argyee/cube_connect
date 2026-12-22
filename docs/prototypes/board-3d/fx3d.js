// Cube Connect: what moves through the air above the 3D table. Particles, and
// the four spells: Fireball, Frost Lock, Ward and Haste. board3d.js owns the
// cubes and calls in here; like that file, this one knows nothing about rules.
import * as THREE from 'three';

const canvasOf = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
const between = (a, b) => a + Math.random() * (b - a);
const back = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; // overshoots a little, then settles
const line = (t) => t;

/* ---------- particles ---------- */

// One draw call each for things that glow and things that only drift (dust, smoke, mist).
const makeCloud = (scene, max, glows, viewport) => {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3);
  const tint = new Float32Array(max * 4);
  const size = new Float32Array(max);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 4));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geo.setDrawRange(0, 0);
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      blending: glows ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { viewport },
      vertexShader: `attribute vec4 tint; attribute float size; uniform float viewport; varying vec4 vT;
        void main(){ vT=tint; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m;
          gl_PointSize=min(400.,size*viewport*projectionMatrix[1][1]/-m.z); }`,
      fragmentShader: `varying vec4 vT; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard;
        float a=${glows ? 'pow(1.-d,2.2)+smoothstep(.34,.1,d)*.7' : 'pow(1.-d*d,1.6)'};
        gl_FragColor=vec4(vT.rgb,vT.a*a);
        #include <colorspace_fragment>
      }`
    })
  );
  points.frustumCulled = false;
  points.renderOrder = glows ? 6 : 5;
  scene.add(points);
  const live = [];
  return {
    /** p: x y z, vx vy vz, life (seconds), size, color, and optionally alpha, gravity, drag, grow, floor */
    add(p) {
      if (live.length >= max) live.shift();
      live.push({ age: 0, alpha: 1, gravity: 0, drag: 0, grow: 0, floor: -9, vx: 0, vy: 0, vz: 0, ...p });
    },
    step(dt) {
      if (!live.length) {
        geo.setDrawRange(0, 0);
        return false;
      }
      for (let i = live.length - 1; i >= 0; i--) if ((live[i].age += dt) >= live[i].life) live.splice(i, 1);
      live.forEach((p, i) => {
        const slow = Math.exp(-p.drag * dt);
        p.vx *= slow;
        p.vz *= slow;
        p.vy = p.vy * slow - p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < p.floor) {
          p.y = p.floor;
          p.vy *= -0.35;
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
        const k = p.age / p.life;
        pos.set([p.x, p.y, p.z], i * 3);
        tint.set([p.color.r, p.color.g, p.color.b, p.alpha * Math.min(1, k * 12) * (1 - k) ** (glows ? 1 : 1.4)], i * 4);
        size[i] = p.size * (1 + p.grow * k);
      });
      for (const a of Object.values(geo.attributes)) a.needsUpdate = true;
      geo.setDrawRange(0, live.length);
      return true;
    },
    clear: () => (live.length = 0)
  };
};

/* ---------- drawings ---------- */

/** Frost on glass: feathers growing in from the edges. White on clear. */
const frostTexture = (S) => {
  const [c, x] = canvasOf(S);
  const g = x.createRadialGradient(S / 2, S / 2, S * 0.12, S / 2, S / 2, S * 0.7);
  g.addColorStop(0, 'rgba(205,234,250,.2)');
  g.addColorStop(0.6, 'rgba(214,239,252,.42)');
  g.addColorStop(1, 'rgba(240,250,255,.95)');
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  x.strokeStyle = '#fff';
  x.lineCap = 'round';
  const feather = (px, py, a, len, w) => {
    const ex = px + Math.cos(a) * len;
    const ey = py + Math.sin(a) * len;
    x.globalAlpha = 0.75;
    x.lineWidth = w;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(ex, ey);
    x.stroke();
    if (len < S * 0.035) return;
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      for (const s of [-1, 1]) feather(px + (ex - px) * t, py + (ey - py) * t, a + s * 1.05, len * 0.34 * (1.1 - t), w * 0.6);
    }
  };
  for (let i = 0; i < 16; i++) {
    const side = Math.floor(i / 4) * (Math.PI / 2);
    const u = (i % 4) / 4 + between(0.04, 0.2) - 0.5;
    const px = 0.5 + u * Math.cos(side) + 0.5 * Math.sin(side);
    const py = 0.5 + u * Math.sin(side) - 0.5 * Math.cos(side);
    feather(px * S, py * S, side + Math.PI / 2 + between(-0.5, 0.5), S * between(0.16, 0.34), S / 110);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};

/** A ring of runes between two gold lines, with a dark edge so it reads on any colour. */
const runeTexture = (S) => {
  const [c, x] = canvasOf(S);
  x.translate(S / 2, S / 2);
  x.lineCap = x.lineJoin = 'round';
  const RUNES = [
    [[0, -1, 0, 1], [0, -1, 0.7, -0.4]], [[-0.5, -1, -0.5, 1], [-0.5, 0, 0.5, -1], [-0.5, 0, 0.5, 1]],
    [[0, -1, 0, 1], [-0.6, -0.4, 0, -1], [0.6, -0.4, 0, -1]], [[-0.5, -1, 0.5, 1], [0.5, -1, -0.5, 1]],
    [[-0.5, -1, -0.5, 1], [0.5, -1, 0.5, 1], [-0.5, -0.4, 0.5, 0.4]], [[0, -1, 0.6, 0], [0.6, 0, 0, 1], [0, 1, -0.6, 0], [-0.6, 0, 0, -1]]
  ];
  const paint = (wide) => {
    x.lineWidth = S * (0.022 + wide);
    for (const r of [0.465, 0.31]) {
      x.beginPath();
      x.arc(0, 0, S * r, 0, 7);
      x.stroke();
    }
    x.lineWidth = S * (0.018 + wide);
    for (let i = 0; i < 12; i++) {
      x.save();
      x.rotate((i / 12) * Math.PI * 2);
      x.translate(0, -S * 0.388);
      const k = S * 0.04;
      x.beginPath();
      RUNES[i % 6].forEach(([a, b, d, e]) => {
        x.moveTo(a * k, b * k);
        x.lineTo(d * k, e * k);
      });
      x.stroke();
      x.restore();
    }
  };
  // a dark band under the runes keeps them readable
  x.strokeStyle = 'rgba(38,16,0,.55)';
  x.lineWidth = S * 0.155;
  x.beginPath();
  x.arc(0, 0, S * 0.388, 0, 7);
  x.stroke();
  paint(0.014);
  x.strokeStyle = '#ffdc78';
  paint(0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};

const radial = (S, stops) => {
  const [c, x] = canvasOf(S);
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  stops.forEach(([at, col]) => g.addColorStop(at, col));
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

/* ---------- the effects ---------- */

export const createFx = ({ scene, still, lite, tween, noise, size: CUBE, floor: WELL, rest: REST, cubeGeo, cellPos, flare, shake }) => {
  const viewport = { value: 800 };
  const glow = makeCloud(scene, lite ? 420 : 900, true, viewport);
  const haze = makeCloud(scene, lite ? 160 : 320, false, viewport);
  const many = (n) => (still ? 0 : Math.round(lite ? n * 0.55 : n));
  const C = Object.fromEntries(Object.entries({
    white: '#fff3d0', yellow: '#ffc04a', orange: '#ff7a1c', red: '#c22c08', smoke: '#1c130d', dust: '#8f7350',
    ice: '#bfe8ff', deep: '#4fb4ea', mist: '#a9cfe2', gold: '#ffc84f', haste: '#ffe15a'
  }).map(([k, v]) => [k, new THREE.Color(v)]));

  // One spare light, always in the scene, so casting a spell never has to rebuild the materials.
  const light = new THREE.PointLight('#ffffff', 0, 14, 1.6);
  scene.add(light);
  const flash = (at, color, power, ms, delay = 0) =>
    tween(ms, (t) => {
      light.color.set(color);
      light.position.set(at.x, at.y + 1, at.z);
      light.intensity = power * (1 - t) ** 2;
    }, { delay, curve: line, quiet: true });

  const flat = (w) => new THREE.PlaneGeometry(w, w).rotateX(-Math.PI / 2);
  const ringTex = radial(256, [[0, 'rgba(255,255,255,0)'], [0.45, 'rgba(255,255,255,0)'], [0.66, 'rgba(255,255,255,.35)'], [0.76, 'rgba(255,255,255,.75)'], [0.86, 'rgba(255,255,255,.3)'], [0.94, 'rgba(255,255,255,.06)'], [1, 'rgba(255,255,255,0)']]);
  const scorchTex = radial(128, [[0, 'rgba(6,3,2,.95)'], [0.45, 'rgba(10,5,3,.85)'], [0.75, 'rgba(14,7,4,.4)'], [1, 'rgba(14,7,4,0)']]);
  const rimeTex = radial(128, [[0, 'rgba(220,242,255,.8)'], [0.55, 'rgba(200,232,250,.55)'], [1, 'rgba(190,226,246,0)']]);
  const unit = flat(1);
  const loose = new Set(); // meshes that live for one effect only
  const decal = (tex, color, additive) => {
    const m = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({
      map: tex, color, transparent: true, depthWrite: false, toneMapped: !additive,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -3
    }));
    m.renderOrder = additive ? 4 : 1;
    scene.add(m);
    loose.add(m);
    return m;
  };
  const drop = (m) => {
    m.removeFromParent();
    m.material.dispose();
    loose.delete(m);
  };
  /** A ring of light running outwards over the board. */
  const ripple = (at, color, reach, ms, alpha = 0.8, delay = 0) => {
    if (still) return;
    const m = decal(ringTex, color, true);
    m.position.set(at.x, 0.03, at.z);
    m.visible = false;
    tween(ms, (t) => {
      m.visible = true;
      const e = 1 - (1 - t) ** 3;
      m.scale.setScalar(0.3 + reach * 2 * e);
      m.material.opacity = alpha * (1 - t);
    }, { delay, curve: line, quiet: true }).then(() => drop(m));
  };

  /* a cube landing on wood */
  const puff = (at, strength = 1) => {
    for (let i = many(14 * strength); i--; ) {
      const a = between(0, 6.28);
      const v = between(0.7, 2) * strength;
      haze.add({
        x: at.x + Math.cos(a) * 0.4, y: WELL + 0.12, z: at.z + Math.sin(a) * 0.4, vx: Math.cos(a) * v, vy: between(0.15, 0.6), vz: Math.sin(a) * v,
        life: between(0.5, 1), size: between(0.22, 0.42), grow: 1.5, drag: 3.4, color: C.dust, alpha: 0.17
      });
    }
  };

  /* broken pieces, for burnt cubes and shattered ice */
  const makeShards = (geo, mat, max) => {
    const inst = new THREE.InstancedMesh(geo, mat, max);
    inst.setColorAt(0, C.white); // so the colour buffer exists from the start
    inst.count = 0;
    inst.frustumCulled = false;
    inst.castShadow = mat.opacity === 1;
    scene.add(inst);
    let round = 0;
    return (pieces, ms) => {
      if (still) return;
      const mine = ++round;
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      pieces.length = Math.min(pieces.length, max);
      pieces.forEach((p, i) => inst.setColorAt(i, p.color));
      inst.instanceColor.needsUpdate = true;
      let was = 0;
      tween(ms, (t) => {
        if (mine !== round) return;
        const dt = ((t - was) * ms) / 1000;
        was = t;
        pieces.forEach((p, i) => {
          p.v.y -= 11 * dt;
          p.at.addScaledVector(p.v, dt);
          if (p.at.y < WELL + 0.06) {
            p.at.y = WELL + 0.06;
            p.v.multiplyScalar(0.45);
            p.v.y = Math.abs(p.v.y) * 0.5;
            p.w *= 0.5;
          }
          p.turn += p.w * dt;
          e.set(p.turn, p.turn * 0.7, p.turn * 0.4);
          const s = p.s * Math.min(1, (1 - t) * 2.4);
          inst.setMatrixAt(i, m4.compose(p.at, q.setFromEuler(e), new THREE.Vector3(s, s, s)));
        });
        inst.count = t < 1 ? pieces.length : 0;
        inst.instanceMatrix.needsUpdate = true;
      }, { curve: line });
    };
  };
  const breakUp = makeShards(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6 }), 27);
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: '#d3efff', roughness: 0.12, transparent: true, opacity: 0.78, flatShading: true, emissive: '#3b9fd6', emissiveIntensity: 0.16, envMapIntensity: 2.4, clearcoat: 1
  });
  const shatter = makeShards(new THREE.TetrahedronGeometry(1), iceMat, 24);

  /* ---------- Fireball ---------- */

  const ball = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 4),
    new THREE.ShaderMaterial({
      toneMapped: false, transparent: true, depthWrite: false, uniforms: { time: { value: 0 } },
      vertexShader: `uniform float time; varying vec3 vP; varying float vF; void main(){ vP=position; vec3 n=normalMatrix*normal; vec4 m=modelViewMatrix*vec4(position*(1.+.12*sin(position.y*7.+time*19.)),1.);
        vF=max(0.,dot(normalize(n),normalize(-m.xyz))); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `uniform float time; varying vec3 vP; varying float vF; ${noise}
        void main(){ float f=fbm(vP.xy*2.4+vec2(vP.z*2.,-time*3.4)); float h=clamp(vF*1.15+f*.75-.45,0.,1.);
          vec3 c=mix(vec3(.75,.09,.01),vec3(1.,.42,.06),smoothstep(.1,.5,h)); c=mix(c,vec3(1.,.9,.55),smoothstep(.5,.95,h));
          gl_FragColor=vec4(c,smoothstep(0.,.35,vF+f*.3-.1)); }`
    })
  );
  ball.visible = false;
  ball.renderOrder = 5;
  scene.add(ball);

  const ember = (at, spread, up, life, size) => {
    const a = between(0, 6.28);
    const v = Math.random() * spread;
    glow.add({
      ...at, vx: Math.cos(a) * v, vy: between(up * 0.2, up), vz: Math.sin(a) * v, life: between(life * 0.4, life), size: between(size * 0.5, size),
      gravity: 5, drag: 1.1, floor: WELL + 0.03, color: [C.yellow, C.orange, C.orange, C.white][Math.floor(Math.random() * 4)]
    });
  };
  /** A candle's flame leaps over and burns the cube away. Resolves once the cube is gone. */
  const fireball = async (mesh, from, colour, { char, gone }) => {
    const to = mesh.position.clone();
    if (still) return gone();
    flare(0.9, 500);
    ball.visible = true;
    const top = Math.max(from.y, to.y) + 2.2 + from.distanceTo(to) * 0.12;
    const mid = from.clone().lerp(to, 0.5).setY(top);
    const path = new THREE.QuadraticBezierCurve3(from, mid, to);
    await tween(640, (t) => {
      const e = t ** 1.5;
      path.getPoint(e, ball.position);
      ball.scale.setScalar(0.16 + 0.2 * Math.min(1, t * 3));
      ball.material.uniforms.time.value = t * 0.8;
      light.color.set('#ff8a30');
      light.position.copy(ball.position);
      light.intensity = 26;
      for (let i = lite ? 2 : 4; i--; ) {
        const p = path.getPoint(Math.max(0, e - Math.random() * 0.03));
        glow.add({
          x: p.x + between(-0.1, 0.1), y: p.y + between(-0.1, 0.1), z: p.z + between(-0.1, 0.1), vy: between(0, 0.7), vx: between(-0.3, 0.3), vz: between(-0.3, 0.3),
          life: between(0.18, 0.55), size: between(0.3, 0.62), grow: -0.7, color: Math.random() < 0.5 ? C.orange : C.yellow, alpha: 0.6
        });
      }
    }, { curve: line, quiet: true });
    ball.visible = false;
    shake(0.16);
    flash(to, '#ff8427', 90, 900);
    ripple(to, '#ff8a35', 3.2, 620, 0.75);
    for (let i = many(80); i--; ) ember({ x: to.x, y: to.y + 0.2, z: to.z }, 4.2, 6, 1.4, 0.2);
    for (let i = many(16); i--; ) {
      const a = between(0, 6.28);
      glow.add({ x: to.x, y: to.y + 0.2, z: to.z, vx: Math.cos(a) * 1.6, vy: between(0.4, 2.2), vz: Math.sin(a) * 1.6, life: between(0.25, 0.5), size: between(0.8, 1.4), grow: 0.7, drag: 3, color: C.orange, alpha: 0.5 });
    }
    // the enamel blackens from the heat, then the cube comes apart
    await tween(230, (t) => char(t), { curve: line });
    gone();
    const pieces = [];
    for (let i = 0; i < 27; i++) {
      const o = new THREE.Vector3((i % 3) - 1, (Math.floor(i / 3) % 3) - 1, Math.floor(i / 9) - 1).multiplyScalar(CUBE / 3);
      const v = o.clone().multiplyScalar(between(3, 7)).add(new THREE.Vector3(between(-0.5, 0.5), between(1.2, 3.4), between(-0.5, 0.5)));
      pieces.push({ at: to.clone().add(o), v, s: (CUBE / 3) * between(0.55, 0.95), w: between(-9, 9), turn: 0, color: colour.clone().multiplyScalar(between(0.05, 0.4)) });
    }
    breakUp(pieces, 1500);
    for (let i = many(12); i--; ) {
      haze.add({ x: to.x + between(-0.3, 0.3), y: to.y, z: to.z + between(-0.3, 0.3), vx: between(-0.3, 0.3), vy: between(0.6, 1.5), vz: between(-0.3, 0.3), life: between(1, 2.1), size: between(0.5, 0.9), grow: 1.8, drag: 0.7, color: C.smoke, alpha: 0.17 });
    }
    const burn = decal(scorchTex, '#ffffff', false);
    burn.position.set(to.x, WELL + 0.006, to.z);
    burn.scale.setScalar(1.05);
    const coals = decal(rimeTex, '#ff5a14', true);
    coals.position.set(to.x, WELL + 0.01, to.z);
    coals.scale.setScalar(0.7);
    tween(6500, (t) => {
      burn.material.opacity = Math.min(1, (1 - t) * 1.6);
      coals.material.opacity = 0.75 * Math.max(0, 1 - t * 2.4) * (0.8 + 0.2 * Math.sin(t * 90));
      if (t < 0.35 && Math.random() < 0.12) ember({ x: to.x, y: WELL + 0.1, z: to.z }, 0.4, 1.6, 0.9, 0.1);
    }, { curve: line, quiet: true }).then(() => {
      drop(burn);
      drop(coals);
    });
    await tween(260, () => {}, { quiet: true });
  };

  /* ---------- Frost Lock ---------- */

  const shellMat = new THREE.MeshPhysicalMaterial({
    map: frostTexture(lite ? 256 : 512), color: '#eaf7ff', transparent: true, roughness: 0.16, emissive: '#2f8fc8', emissiveIntensity: 0.12, envMapIntensity: 2, clearcoat: 1, clearcoatRoughness: 0.1, depthWrite: false
  });
  const spike = new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0);
  const spikes = []; // [x, z, height, radius, leanX, leanZ] around the foot and shoulders of the cube
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const [x, z] = [Math.cos(a), Math.sin(a)];
    spikes.push([x * 0.58, z * 0.58, -0.42, 0.46, 0.17, x, z], [x * 0.52 + z * 0.12, z * 0.52 - x * 0.12, -0.42, 0.28, 0.13, x * 1.5, z * 1.5]);
    if (i % 2) spikes.push([x * 0.46, z * 0.46, 0.34, 0.24, 0.12, x, z]);
  }
  const freeze = (instant) => {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(cubeGeo, shellMat);
    shell.renderOrder = 2;
    const ice = new THREE.InstancedMesh(spike, iceMat, spikes.length);
    const rime = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ map: rimeTex, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    rime.position.y = WELL - REST + 0.012;
    const m4 = new THREE.Matrix4();
    const up = new THREE.Vector3(0, 1, 0);
    const grow = (t) => {
      shell.scale.setScalar(1.0 + 0.075 * Math.min(1, t * 1.4));
      spikes.forEach(([x, z, y, h, r, lx, lz], i) => {
        const k = Math.max(0.001, back(Math.min(1, Math.max(0, t * 1.7 - (i % 5) * 0.14))));
        const q = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(lx * 0.45, 1, lz * 0.45).normalize());
        ice.setMatrixAt(i, m4.compose(new THREE.Vector3(x * 0.84, y, z * 0.84), q, new THREE.Vector3(r * k, h * k, r * k)));
      });
      ice.instanceMatrix.needsUpdate = true;
      rime.scale.setScalar(0.6 + 1.1 * t);
    };
    g.add(rime, shell, ice);
    if (instant || still) grow(1);
    else {
      grow(0);
      tween(700, grow, { curve: line });
    }
    g.userData.end = () => {
      rime.material.dispose();
      ice.dispose();
    };
    return g;
  };
  const frostCast = async (at) => {
    if (still) return;
    // cold air winds in towards the cube
    await tween(420, (t) => {
      for (let i = lite ? 2 : 4; i--; ) {
        const a = t * 9 + (i * Math.PI) / 2 + between(-0.3, 0.3);
        const r = 2.3 * (1 - t) + 0.5;
        const p = { x: at.x + Math.cos(a) * r, y: at.y + 0.9 * (1 - t) + between(-0.2, 0.3), z: at.z + Math.sin(a) * r };
        glow.add({ ...p, vx: -Math.sin(a) * 1.5, vy: -0.3, vz: Math.cos(a) * 1.5, life: between(0.3, 0.7), size: between(0.1, 0.24), color: Math.random() < 0.4 ? C.ice : C.deep });
        haze.add({ ...p, vx: -Math.cos(a) * 1.4, vz: -Math.sin(a) * 1.4, life: between(0.5, 0.9), size: between(0.5, 0.8), grow: 0.9, drag: 1.5, color: C.mist, alpha: 0.1 });
      }
    }, { curve: line, quiet: true });
    flash(at, '#7ccfff', 34, 900);
    ripple(at, '#8fd8ff', 1.7, 700, 0.55);
    for (let i = many(26); i--; ) {
      const a = between(0, 6.28);
      const v = between(0.4, 2);
      glow.add({ x: at.x + Math.cos(a) * 0.5, y: at.y + between(-0.3, 0.5), z: at.z + Math.sin(a) * 0.5, vx: Math.cos(a) * v, vy: between(0.2, 1.6), vz: Math.sin(a) * v, life: between(0.6, 1.5), size: between(0.07, 0.17), gravity: 1.4, drag: 1.6, color: C.ice });
    }
  };
  const thaw = (at) => {
    if (still) return;
    flash(at, '#a9defc', 14, 600);
    shatter(Array.from({ length: 24 }, () => {
      const d = new THREE.Vector3(between(-1, 1), between(-0.4, 1), between(-1, 1)).normalize();
      return { at: at.clone().addScaledVector(d, 0.48), v: d.multiplyScalar(between(0.8, 2.4)).add(new THREE.Vector3(0, 1, 0)), s: between(0.05, 0.13), w: between(-8, 8), turn: between(0, 6), color: C.ice };
    }), 1100);
    for (let i = many(8); i--; ) haze.add({ x: at.x + between(-0.4, 0.4), y: at.y, z: at.z + between(-0.4, 0.4), vy: between(0.3, 0.9), life: between(0.8, 1.4), size: 0.6, grow: 1.2, color: C.mist, alpha: 0.1 });
  };

  /* ---------- Ward ---------- */

  const runes = new THREE.MeshBasicMaterial({ map: runeTexture(lite ? 256 : 512), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const veilMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vUv; void main(){ gl_FragColor=vec4(vec3(1.,.7,.25)*pow(vUv.y,2.)*.5,1.); }'
  });
  const veilGeo = new THREE.CylinderGeometry(0.6, 0.5, 0.42, 40, 1, true);
  const ward = (instant) => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(unit, runes);
    ring.renderOrder = 4;
    const veil = new THREE.Mesh(veilGeo, veilMat);
    veil.renderOrder = 3;
    const y = CUBE / 2 + 0.16;
    ring.position.y = y;
    veil.position.y = y - 0.2;
    g.add(veil, ring);
    const settle = (t) => {
      ring.scale.setScalar(1.24 + 2.6 * (1 - t));
      ring.position.y = y + 1.3 * (1 - t);
      veil.scale.setScalar(Math.max(0.001, t));
    };
    settle(1);
    if (!instant && !still) {
      settle(0);
      tween(620, settle);
    }
    g.userData.turn = ring;
    return g;
  };
  const wardCast = (at) => {
    if (still) return;
    flash(at, '#ffcf66', 34, 1000, 260);
    ripple(at, '#ffcc60', 1.6, 700, 0.6, 330);
    for (let i = many(34); i--; ) {
      const a = between(0, 6.28);
      const r = between(0.45, 0.75);
      glow.add({ x: at.x + Math.cos(a) * r, y: at.y + between(-0.5, 0.2), z: at.z + Math.sin(a) * r, vy: between(0.8, 2.4), life: between(0.6, 1.4), size: between(0.07, 0.18), drag: 0.9, color: C.gold });
    }
  };
  const wardEnd = (at) => {
    for (let i = many(20); i--; ) {
      const a = between(0, 6.28);
      glow.add({ x: at.x + Math.cos(a) * 0.55, y: at.y + 0.55, z: at.z + Math.sin(a) * 0.55, vx: Math.cos(a) * 0.5, vy: between(0.2, 1), vz: Math.sin(a) * 0.5, life: between(0.5, 1.1), size: 0.12, color: C.gold });
    }
  };

  /* ---------- Haste ---------- */

  const trail = (p, color = C.haste) => {
    for (let i = lite ? 1 : 3; i--; ) {
      glow.add({ x: p.x + between(-0.3, 0.3), y: p.y + between(-0.3, 0.3), z: p.z + between(-0.3, 0.3), vy: 0.2, life: between(0.25, 0.6), size: between(0.12, 0.3), color, alpha: 0.8 });
    }
  };
  /** Two sparks race round the board's brass line in opposite directions, then the caster's cubes jump. */
  const haste = async (half, waiting) => {
    if (still) return;
    const start = waiting[0]?.position || new THREE.Vector3(-half, 0, 0);
    const P = half * 8;
    const point = (s) => {
      s = ((s % P) + P) % P;
      const side = Math.floor(s / (half * 2));
      const u = (s % (half * 2)) - half;
      return [new THREE.Vector3(u, 0.1, half), new THREE.Vector3(half, 0.1, -u), new THREE.Vector3(-u, 0.1, -half), new THREE.Vector3(-half, 0.1, u)][side];
    };
    // begin at the point of the line nearest the caster's tray
    let begin = 0;
    for (let s = 0, best = 1e9; s < P; s += 0.5) {
      const d = point(s).distanceToSquared(start);
      if (d < best) [best, begin] = [d, s];
    }
    let was = 0;
    await tween(820, (t) => {
      const e = t * t * (3 - 2 * t);
      for (const way of [1, -1]) {
        for (let k = 0; k < (lite ? 4 : 8); k++) {
          const p = point(begin + way * (was + ((e - was) * k) / 8) * (P / 2));
          glow.add({ x: p.x, y: p.y, z: p.z, vy: between(0, 0.5), vx: between(-0.25, 0.25), vz: between(-0.25, 0.25), life: between(0.2, 0.7), size: between(0.18, 0.4), grow: -0.5, color: Math.random() < 0.3 ? C.white : C.haste, alpha: 0.75 });
        }
      }
      was = e;
      light.color.set('#ffe070');
      light.position.copy(point(begin + e * (P / 2))).setY(0.9);
      light.intensity = 22 * (1 - t * 0.6);
    }, { curve: line, quiet: true });
    flash(start, '#ffe070', 26, 700);
    waiting.forEach((m, i) => {
      const y = m.position.y;
      tween(420, (t) => {
        m.position.y = y + Math.sin(t * Math.PI) * 0.55;
        if (t < 0.5) trail(m.position);
      }, { delay: i * 45, curve: line });
    });
  };

  /* ---------- a winning line ---------- */

  let beam = null;
  const winLine = (a, b) => {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    ripple(mid, '#ffcf70', 9, 1700, 0.5, 300);
    ripple(mid, '#ffcf70', 6, 1500, 0.35, 620);
    beam = decal(rimeTex, '#ffb23e', true);
    beam.position.set(mid.x, 0.02, mid.z);
    beam.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    const len = a.distanceTo(b) + 2.6;
    const mine = beam;
    tween(1100, (t) => {
      mine.scale.set(Math.max(0.01, len * t), 1, 1.9);
      mine.material.opacity = 0.62 * t;
    }, { quiet: true });
    const total = many(150);
    tween(2300, (t) => {
      const n = total / 90;
      for (let i = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i--; ) {
        const p = a.clone().lerp(b, Math.random());
        glow.add({ x: p.x + between(-0.3, 0.3), y: 0.2, z: p.z + between(-0.3, 0.3), vx: between(-1, 1), vy: between(2.5, 6.5) * (1 - t * 0.5), vz: between(-1, 1), life: between(0.9, 1.9), size: between(0.08, 0.24), gravity: 4.2, drag: 0.5, floor: 0.03, color: Math.random() < 0.3 ? C.white : C.gold });
      }
    }, { delay: 350, curve: line, quiet: true });
  };

  return {
    puff, trail, fireball, freeze, frostCast, thaw, ward, wardCast, wardEnd, haste, winLine,
    /** Moves the particles on; true while there is something to draw. */
    step(dt, pixels) {
      viewport.value = pixels;
      const a = glow.step(dt);
      const b = haze.step(dt);
      return a || b;
    },
    clear() {
      glow.clear();
      haze.clear();
      [...loose].forEach(drop);
      beam = null;
      ball.visible = false;
      light.intensity = 0;
      breakUp([], 1);
      shatter([], 1);
    }
  };
};
