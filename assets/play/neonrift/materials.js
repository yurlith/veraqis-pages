// VERAQIS Play — NEON RIFT: physical surface materials for the level geometry (materials.js).
// The level blocks are drawn by render.js buildStatic() with procedural canvas textures; once a level is up this
// module loads the biome's texture sets — tileable base colour / ORM (occlusion, roughness, metalness) / normal
// (+ emission) maps baked in Blender from procedural networks (_dev/environment/envtex.py, sets.py) — and swaps
// every static mesh to PBR materials with true-to-scale detail:
//   · tops and sides are separate draw groups with their own sets (wet concrete roofs over office facades with
//     lit windows; turf over earth; snow over rock; cooling lava crust over columnar basalt),
//   · a cap band at the top of the sides (roof parapets, a ragged turf / snow / moss overhang) and short blocks
//     use the top set,
//   · two top sets can alternate per block (concrete pavers or bitumen roofing),
//   · the static AO of render.js (by height in the block), a contact-AO map of the floors (atmosphere.js) and
//     a height mist (the fog thickens below the level's floor line) are part of the shader.
// Textures are separate JPEGs (the page CSP allows img-src 'self', no blob:), 1024 px — 512 px on the low tier
// and on phones. If anything fails the procedural materials simply stay.
import * as THREE from '../vendor/three.min.js';

const BASE = new URL('./env/tex/', import.meta.url).href;

// texture sets: real size of one tile (m) and whether the set has an emission map
const SETS = {
  roof: { m: 4 }, asphalt: { m: 4 }, facade: { m: 12, emit: true }, metal_paint: { m: 2 }, metal_rust: { m: 2 },
  lab_panel: { m: 2, emit: true }, glass: { m: 3 }, crystal: { m: 2, emit: true }, basalt: { m: 3 },
  lava_crust: { m: 3, emit: true }, rock_wet: { m: 3 }, rock_cliff: { m: 4 }, moss_rock: { m: 3 }, stone: { m: 2 },
  earth: { m: 2 }, grass: { m: 2 }, snow: { m: 3 }, ice: { m: 3 }, wood: { m: 2 }, roof_tiles: { m: 2 },
};

// a recipe: top set (or [a, b] alternating per block), side set, cap set on the top band of the sides
// (capH metres, `rag` metres of ragged edge, blocks shorter than `tall` use the cap set all over),
// and look tweaks: rough/metal multipliers, emissive gain, theme-tint share
const all = (s, o = {}) => ({ top: s, side: s, ...o });
const GRASS = { top: 'grass', side: 'earth', cap: 'grass', capH: 0.12, rag: 0.16, tall: 0 };
const CRYSTAL = all('crystal', { crystal: true, emitK: 1.1 });
const GLASS = all('glass', { glass: true });
const DEFAULTS = {
  neon: all('lab_panel', { emitK: 2 }), metal: all('metal_paint'), stone: all('stone'), rock: all('rock_wet'),
  crystal: CRYSTAL, glass: GLASS, ice: all('ice', { ice: true }), grass: GRASS, wood: all('wood'), sand: all('snow'),
  'lava-rock': { top: 'lava_crust', side: 'basalt', cap: 'lava_crust', capH: 0.05, rag: 0.1, tall: 0.6, lava: true, emitK: 0.85 },
};
const BIOMES = {
  neon: {
    neon: { top: ['roof', 'asphalt'], side: 'facade', cap: 'roof', capH: 0.75, rag: 0, tall: 3.2, under: true, emitK: 1.6 },
    metal: all('metal_paint'), rock: all('rock_wet'), stone: all('stone'),
  },
  crystal: { rock: all('rock_wet'), stone: all('stone'), metal: all('metal_rust') },
  sky: { rock: all('rock_cliff'), stone: all('stone'), metal: all('metal_paint') },
  lava: { metal: all('metal_rust'), stone: all('basalt'), rock: all('basalt') },
  abyss: { metal: all('metal_rust'), rock: all('rock_wet'), stone: all('stone') },
  lab: { metal: all('lab_panel', { emitK: 2.2, k: 0.72 }), neon: all('lab_panel', { emitK: 2.6, k: 0.72 }), rock: all('rock_wet'), stone: all('lab_panel', { k: 0.72 }) },
  ice: {
    stone: { top: 'snow', side: 'rock_cliff', cap: 'snow', capH: 0.18, rag: 0.22, tall: 0.5, k: 0.8 },
    rock: { top: 'snow', side: 'rock_wet', cap: 'snow', capH: 0.2, rag: 0.25, tall: 0.5, k: 0.8 },
    sand: all('snow', { k: 0.8 }), metal: all('metal_paint'), ice: all('ice', { ice: true }),
  },
  falls: {
    rock: { top: 'moss_rock', side: 'rock_wet', cap: 'moss_rock', capH: 0.15, rag: 0.25, tall: 0.5 },
    stone: all('stone'), metal: all('metal_rust'), wood: all('wood'),
  },
};
// share of the theme's tint kept on the realistic textures (the textures carry their own colour)
const TINT_SHARE = 0.35;
// reflections per biome (tops, sides): the rain-wet city roofs mirror the neon, lava light stays matte
const ENV = { neon: [1.7, 1.1], crystal: [1.2, 1.0], sky: [0.9, 0.85], lava: [0.8, 0.8], abyss: [1.3, 1.0], lab: [1.15, 1.0], ice: [1.1, 1.0], falls: [1.1, 1.0] };

const images = new Map();
function loadImage(url) {
  if (!images.has(url)) {
    images.set(url, new Promise((res, rej) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('texture ' + url));
      img.src = url;
    }));
  }
  return images.get(url);
}

const MODE = { single: 0, variant: 1, cap: 2 };

// ---------- shader ----------
const VS_HEAD = `
attribute vec2 aBlock;
attribute float aVar;
varying vec2 vBlock;
varying float vNy;
varying float vVar;
varying vec3 vNrW;`;
const VS_BODY = `
	vBlock = aBlock;
	vNy = objectNormal.y;
	vVar = aVar;
	vNrW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`;
const FS_HEAD = `
uniform sampler2D uABase; uniform sampler2D uAOrm; uniform sampler2D uANrm;
uniform sampler2D uBBase; uniform sampler2D uBOrm; uniform sampler2D uBNrm;
#ifdef NR_EMIT_A
uniform sampler2D uAEmit;
#endif
#ifdef NR_EMIT_B
uniform sampler2D uBEmit;
#endif
uniform sampler2D uNrNoise;
uniform vec2 uNrK;
uniform vec4 uNrSel;
uniform vec4 uNrMist;
uniform vec3 uNrMistCol;
uniform float uTime;
#ifdef NR_FLOOR_AO
uniform sampler2D uNrAo;
uniform vec4 uNrAoBox;
#endif
varying vec2 vBlock;
varying float vNy;
varying float vVar;
varying vec3 vNrW;
vec4 nrOrm;
vec3 nrNrm;
vec3 nrEmit;
float nrSide;
float nrAbove;`;
// picks set A or B per fragment, samples base / ORM / normal (/ emission) with explicit gradients so the
// choice can change between neighbouring pixels without mip artefacts
const FS_SAMPLE = `
	nrSide = 1.0 - smoothstep( 0.55, 0.85, abs( vNy ) );
	nrAbove = vBlock.y - vBlock.x;
	vec2 nrUv = vMapUv;
	float nrUseB = 0.0;
	#if NR_MODE == 1
		nrUseB = step( 0.5, vVar );
	#elif NR_MODE == 2
		float nrRag = uNrSel.z * ( texture2D( uNrNoise, vec2( ( vNrW.x + vNrW.z ) * 0.11, vNrW.y * 0.013 + 0.37 ) ).r - 0.5 ) * 2.0;
		nrUseB = max( step( vBlock.x, uNrSel.x + nrRag ), step( vBlock.y, uNrSel.y ) );
		nrUseB = max( nrUseB, step( vNy, -0.5 ) * uNrSel.w );
	#endif
	vec2 nrDx = dFdx( nrUv ); vec2 nrDy = dFdy( nrUv );
	vec4 nrBase;
	nrEmit = vec3( 0.0 );
	if ( nrUseB > 0.5 ) {
		vec2 t = nrUv * uNrK.y; vec2 gx = nrDx * uNrK.y; vec2 gy = nrDy * uNrK.y;
		nrBase = textureGrad( uBBase, t, gx, gy );
		nrOrm = textureGrad( uBOrm, t, gx, gy );
		nrNrm = textureGrad( uBNrm, t, gx, gy ).xyz;
		#ifdef NR_EMIT_B
			nrEmit = textureGrad( uBEmit, t, gx, gy ).rgb;
		#endif
	} else {
		vec2 t = nrUv * uNrK.x; vec2 gx = nrDx * uNrK.x; vec2 gy = nrDy * uNrK.x;
		nrBase = textureGrad( uABase, t, gx, gy );
		nrOrm = textureGrad( uAOrm, t, gx, gy );
		nrNrm = textureGrad( uANrm, t, gx, gy ).xyz;
		#ifdef NR_EMIT_A
			nrEmit = textureGrad( uAEmit, t, gx, gy ).rgb;
		#endif
	}
	diffuseColor *= nrBase;
	// render.js static AO: sides darken toward the bottom of a block, undersides are in shadow
	float nrAo = mix( 0.62, 1.0, smoothstep( 0.0, min( vBlock.y, 2.0 ), nrAbove ) );
	nrAo = mix( 1.0, nrAo, nrSide ) * ( vNy < -0.5 ? 0.62 : 1.0 );
	#ifdef NR_FLOOR_AO
		// contact occlusion of floors next to walls (atmosphere.js bakes it from the level's height field)
		if ( vNy > 0.5 ) {
			vec2 aq = ( vNrW.xz - uNrAoBox.xy ) * uNrAoBox.zw;
			float inBox = step( 0.0, aq.x ) * step( aq.x, 1.0 ) * step( 0.0, aq.y ) * step( aq.y, 1.0 );
			vec2 aqc = clamp( aq, 0.0, 0.9999 );
			ivec2 aoSz = textureSize( uNrAo, 0 );
			vec4 aoT = texelFetch( uNrAo, ivec2( aqc * vec2( aoSz ) ), 0 );         // exact floor height of this cell
			float aoH = ( aoT.g * 255.0 * 256.0 + aoT.b * 255.0 ) / 65535.0 * 128.0 - 64.0;
			float aoV = texture2D( uNrAo, aqc ).r;                                  // occlusion, filtered
			nrAo *= mix( 1.0, aoV, inBox * ( 1.0 - smoothstep( 0.12, 0.35, abs( vNrW.y - aoH ) ) ) );
		}
	#endif
	diffuseColor.rgb *= nrAo;`;
const FS_ROUGH = `float roughnessFactor = roughness * nrOrm.g;`;
const FS_METAL = `float metalnessFactor = metalness * nrOrm.b;`;
const FS_NORMAL = `
	vec3 mapN = nrNrm * 2.0 - 1.0;
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );`;
const FS_EMIT = `
	totalEmissiveRadiance *= nrEmit;
	#ifdef NR_LAVA
		totalEmissiveRadiance *= 0.75 + 0.25 * sin( uTime * 1.6 + vNrW.x * 0.7 + vNrW.z * 0.5 );
		totalEmissiveRadiance += vec3( 1.0, 0.3, 0.06 ) * 1.3 * exp( - nrAbove * 2.4 ) * nrSide;
	#endif`;
const FS_AO = `
	{
		float ambientOcclusion = mix( 1.0, nrOrm.r, 0.85 );
		reflectedLight.indirectDiffuse *= ambientOcclusion;
		#if defined( USE_ENVMAP ) && defined( STANDARD )
			float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
			reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
		#endif
	}`;
// FogExp2 by distance as before, plus a mist that thickens below the level's floor line (uNrMist: floor y,
// falloff metres, density, strength) — the deep sides of the city blocks and island roots fade into it
export const MIST_FS = `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	float nrMistH = clamp( ( uNrMist.x - vNrW.y ) / uNrMist.y, 0.0, 1.0 );
	float nrMist = ( 1.0 - exp( - vFogDepth * uNrMist.z * nrMistH * nrMistH ) ) * uNrMist.w;
	fogFactor = 1.0 - ( 1.0 - fogFactor ) * ( 1.0 - nrMist );
	gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, uNrMistCol, nrMist ), fogFactor );
#endif`;

function patch(m, cfg) {
  const key = `nrenv${cfg.mode}${cfg.emitA ? 'a' : ''}${cfg.emitB ? 'b' : ''}${cfg.lava ? 'l' : ''}${cfg.floorAo ? 'f' : ''}`;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, cfg.uniforms);
    sh.defines = sh.defines || {};
    sh.defines.NR_MODE = cfg.mode;
    if (cfg.emitA) sh.defines.NR_EMIT_A = '';
    if (cfg.emitB) sh.defines.NR_EMIT_B = '';
    if (cfg.lava) sh.defines.NR_LAVA = '';
    if (cfg.floorAo) sh.defines.NR_FLOOR_AO = '';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + VS_HEAD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + VS_BODY);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>' + FS_HEAD)
      .replace('#include <map_fragment>', FS_SAMPLE)
      .replace('#include <roughnessmap_fragment>', FS_ROUGH)
      .replace('#include <metalnessmap_fragment>', FS_METAL)
      .replace('#include <normal_fragment_maps>', FS_NORMAL)
      .replace('#include <emissivemap_fragment>', FS_EMIT)
      .replace('#include <aomap_fragment>', FS_AO)
      .replace('#include <fog_fragment>', MIST_FS);
  };
}

// ---------- the module ----------
export function createEnvMaterials({ R, theme = 'neon', quality = 'high', touch = false, shared = {} }) {
  const U = R._U;
  const small = quality === 'low' || (touch && quality !== 'high');
  const dir = small ? BASE + '512/' : BASE;
  const aniso = Math.min(touch ? 4 : 8, R.renderer.capabilities.getMaxAnisotropy());
  const texs = new Map();
  const owned = [];
  let disposed = false;

  function tex(url, srgb) {
    let p = texs.get(url);
    if (!p) {
      p = loadImage(url).then((img) => {
        const t = new THREE.CanvasTexture(img);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = aniso;
        if (disposed) { t.dispose(); return null; }
        owned.push(t);
        return t;
      });
      texs.set(url, p);
    }
    return p;
  }
  function set(name) {
    const s = SETS[name];
    if (!s) return Promise.reject(new Error('no set ' + name));
    const f = (k, srgb) => tex(`${dir}${name}_${k}.jpg`, srgb);
    return Promise.all([f('base', true), f('orm', false), f('nrm', false), s.emit ? f('emit', true) : null])
      .then(([base, orm, nrm, emit]) => ({ name, m: s.m, base, orm, nrm, emit }));
  }
  const recipeOf = (m) => (BIOMES[theme] && BIOMES[theme][m]) || DEFAULTS[m] || null;

  // one material: set A (and B for the variant / cap modes)
  const envK = ENV[theme] || [1, 1];
  function material(A, B, mode, rc, origin, tileOld, top) {
    const nr = origin.userData.nr || {};
    const th = U.def;
    const m = new THREE.MeshStandardMaterial({
      map: A.base, normalMap: A.nrm, roughness: rc.rough ?? 1, metalness: rc.metal ?? 1,
      envMapIntensity: (rc.env ?? (rc.glass ? 1.6 : 1.0)) * envK[top ? 0 : 1],
    });
    // colour: a share of the theme tint, the block's own tint, crystals take their hue
    const c = new THREE.Color(1, 1, 1);
    const tt = th && th.tint && th.tint[nr.name];
    if (tt) c.lerp(new THREE.Color(tt), TINT_SHARE);
    if (nr.tint != null && !rc.crystal && nr.name !== 'neon') c.multiply(new THREE.Color(nr.tint));
    if (rc.crystal) {
      const hue = new THREE.Color(nr.tint ?? (th ? th.crystal : '#5ee7ff'));
      c.copy(hue).lerp(new THREE.Color(1, 1, 1), 0.45);
      m.emissive.copy(hue);
      m.emissiveIntensity = rc.emitK ?? 1;
    } else if (rc.lava) {
      m.emissive.set('#ffffff'); m.emissiveIntensity = rc.emitK ?? 2;
    } else if (A.emit || (B && B.emit)) {
      const accent = nr.name === 'neon' || A.name === 'lab_panel' ? new THREE.Color(th ? th.accent[0] : '#5ee7ff').lerp(new THREE.Color(1, 1, 1), A.name === 'lab_panel' ? 0.2 : 0.85) : new THREE.Color(1, 1, 1);
      m.emissive.copy(accent);
      m.emissiveIntensity = rc.emitK ?? 1.5;
    }
    if (rc.ice) { m.emissive.set('#123047'); m.emissiveIntensity = 0.25; }
    if (rc.k) c.multiplyScalar(rc.k);
    m.color.copy(c);
    if (rc.glass) { m.transparent = true; m.opacity = 0.55; m.depthWrite = false; }
    const uniforms = {
      uABase: { value: A.base }, uAOrm: { value: A.orm }, uANrm: { value: A.nrm },
      uBBase: { value: (B || A).base }, uBOrm: { value: (B || A).orm }, uBNrm: { value: (B || A).nrm },
      uNrK: { value: new THREE.Vector2(tileOld / A.m, tileOld / (B || A).m) },
      uNrSel: { value: new THREE.Vector4(rc.capH ?? 0, rc.tall ?? 0, rc.rag ?? 0, rc.under ? 1 : 0) },
      uNrNoise: U.noise, uTime: U.time,
      uNrMist: shared.mist || { value: new THREE.Vector4(-1e4, 10, 0, 0) },
      uNrMistCol: shared.mistCol || { value: new THREE.Color() },
      uNrAo: shared.ao || { value: null }, uNrAoBox: shared.aoBox || { value: new THREE.Vector4() },
    };
    if (A.emit) uniforms.uAEmit = { value: A.emit };
    if (B && B.emit) uniforms.uBEmit = { value: B.emit };
    patch(m, { mode, uniforms, emitA: !!A.emit, emitB: !!(B && B.emit), lava: !!rc.lava, floorAo: !!(shared.ao && shared.ao.value) });
    m.userData.nrEnv = { set: A.name, setB: B ? B.name : null };
    return m;
  }

  // reorder a merged static geometry: upward faces first, then the rest; two draw groups
  function splitTopSide(g) {
    const N = g.attributes.normal;
    if (!N) return false;
    let a;
    if (g.index) a = g.index.array;
    else {                                          // RoundedBoxGeometry is not indexed: index it 1:1 first
      const n = g.attributes.position.count;
      a = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
      for (let i = 0; i < n; i++) a[i] = i;
    }
    const top = []; const side = [];
    for (let i = 0; i < a.length; i += 3) {
      const ny = (N.getY(a[i]) + N.getY(a[i + 1]) + N.getY(a[i + 2])) / 3;
      (ny > 0.7 ? top : side).push(a[i], a[i + 1], a[i + 2]);
    }
    const out = new (a.constructor)(a.length);
    out.set(top, 0); out.set(side, top.length);
    g.setIndex(new THREE.BufferAttribute(out, 1));
    g.clearGroups();
    g.addGroup(0, top.length, 0);
    g.addGroup(top.length, side.length, 1);
    return true;
  }
  // per-vertex variant (0 / 1) per block: buildStatic merges every block of a material in level order, each
  // with the same vertex count, so the vertex index tells the block
  function addVariant(g, blocks) {
    const n = g.attributes.position.count;
    const v = new Float32Array(n);
    const per = blocks && blocks.length ? n / blocks.length : 0;
    if (per && Number.isInteger(per)) {
      blocks.forEach((b, i) => {
        const h = Math.abs(Math.sin(b.p[0] * 12.9898 + b.p[2] * 78.233 + b.s[0] * 3.1 + b.s[2] * 1.7) * 43758.5453) % 1;
        v.fill(h < 0.42 ? 1 : 0, i * per, (i + 1) * per);
      });
    }
    g.setAttribute('aVar', new THREE.BufferAttribute(v, 1));
  }

  // dress every static mesh under root; blocks = the level's static blocks (for per-block variants)
  async function apply(root, blocks) {
    const jobs = [];
    const groups = new Map();
    for (const b of blocks || []) {
      if (!b || !b.p || !b.s) continue;
      const k = `${String(b.m || 'stone')}|${b.tint ?? ''}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(b);
    }
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.name.startsWith('static:') || Array.isArray(o.material)) return;
      const nr = o.material && o.material.userData && o.material.userData.nr;
      if (!nr || nr.name === 'glow' || !o.geometry.attributes.aBlock) return;
      const rc = recipeOf(o.name.slice(7)) || recipeOf(nr.name);
      if (!rc) return;
      jobs.push({ o, nr, rc, key: `${o.name.slice(7)}|${nr.tint ?? ''}` });
    });
    const need = new Set();
    for (const j of jobs) {
      for (const s of [].concat(j.rc.top, j.rc.side, j.rc.cap || [])) need.add(s);
    }
    const loaded = new Map();
    await Promise.all([...need].map((n) => set(n).then((s) => loaded.set(n, s)).catch((err) => console.info('Neon Rift: env texture', n, err.message))));
    if (disposed) return 0;
    let done = 0;
    for (const j of jobs) {
      const { o, rc } = j;
      const tileOld = R._mats.tile(j.nr.name);
      const tops = [].concat(rc.top).map((n) => loaded.get(n));
      const side = loaded.get(rc.side);
      const cap = rc.cap ? loaded.get(rc.cap) : null;
      if (tops.some((s) => !s) || !side || (rc.cap && !cap)) continue;
      const g = o.geometry;
      if (!g.attributes.aVar) addVariant(g, o.parent && o.parent.position.lengthSq() === 0 ? groups.get(j.key) : null);
      const same = tops.length === 1 && rc.top === rc.side && !rc.cap;
      let mats;
      if (same) {
        mats = material(tops[0], null, MODE.single, rc, o.material, tileOld, true);
      } else {
        if (!g.groups.length || g.groups.length !== 2) { if (!splitTopSide(g)) continue; }
        const topM = tops.length > 1 ? material(tops[0], tops[1], MODE.variant, rc, o.material, tileOld, true) : material(tops[0], null, MODE.single, rc, o.material, tileOld, true);
        const sideM = cap ? material(side, cap, MODE.cap, rc, o.material, tileOld) : material(side, null, MODE.single, rc, o.material, tileOld);
        mats = [topM, sideM];
      }
      o.userData.nrOrigMat = o.material;
      o.material = mats;
      for (const m of [].concat(mats)) owned.push(m);
      done++;
    }
    return done;
  }

  return {
    apply,
    recipeOf,
    sets: SETS,
    dir,
    dispose() {
      disposed = true;
      for (const x of owned) { try { x.dispose(); } catch { /* ignore */ } }
      owned.length = 0;
      texs.clear();
    },
  };
}

// ---------- shared texture sets for other modules (props.js) ----------
export function setUrl(name, kind, small) { return `${small ? BASE + '512/' : BASE}${name}_${kind}.jpg`; }
export { loadImage };
