// The story over the path: one living picture before a lesson and one after it. A place is a photograph taken once for every lamp in it;
// light adds up, so the page adds these photographs in linear light and may switch, dim and move every lamp on its own.
// The texts stand in the page (tools/story/texts.py → tools/make_story.py); here is only the player. Loaded before academy.js.
import { sound } from './sound.js';
const RU = document.documentElement.lang === 'ru', L = (en, ru) => (RU ? ru : en), PICS = '/assets/academy/story/pics/', calm = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// ------------------------------------------------------------------ what a lamp does: a number, or a small programme written as text
const SLOT = .62, REST = 2.5;
/** "101*1.4" blinks these bits, "flash" lightning, "ring" a telephone, "flick" a loose contact, "pulse" breathing, "run:i:n:T" a light going round, "beat:i:n:T" one of n in turn. */
export function lampAt(v, t) {
  if (typeof v === 'number') return v; const [name, k] = v.split('*'), a = k ? +k : 1, q = name.split(':');
  if (/^[01]+$/.test(name)) { const u = t % (name.length * SLOT + REST), i = Math.floor(u / SLOT); return name[i] === '1' && u - i * SLOT < SLOT * .84 ? a : 0; }
  if (name === 'flash') { const w = Math.floor(t / 6.5), s = t - w * 6.5 - .8 - hash(w) * 2.6; return s < 0 ? 0 : a * (Math.exp(-s * 9) + .75 * (s > .16 ? Math.exp(-(s - .16) * 16) : 0) + .5 * (s > .42 ? Math.exp(-(s - .42) * 5) : 0)); }
  if (name === 'ring') { const u = t % 4.2; return u < 1.5 ? a * (.78 + .22 * Math.sin(t * 15)) : 0; }
  if (name === 'flick') return a * (hash(Math.floor(t * 4)) > .2 ? .92 + .08 * hash(Math.floor(t * 19)) : .3);
  if (name === 'candle') return a * (.82 + .10 * Math.sin(t * 7.3) * Math.sin(t * 2.1) + .08 * Math.sin(t * 17.7));
  if (name === 'pulse') return a * (.5 + .5 * Math.sin(t * (+q[1] || 2)));
  const i = +q[1], n = +q[2], T = +q[3] || n;
  if (q[0] === 'fade') return a * (i + (n - i) * clamp(t / T, 0, 1)); if (q[0] === 'late') return t < i ? 0 : a;
  if (q[0] === 'stop') { const p = (6 + Math.min(t / T, +q[4]) * n) % n, d = Math.abs(p - i); return a * Math.max(0, 1 - Math.min(d, n - d)); }
  if (q[0] === 'run') { const p = (t / T * n) % n, d = Math.abs(p - i); return a * Math.max(0, 1 - Math.min(d, n - d)); }
  if (q[0] === 'beat') return Math.floor((t / T) * n) % n === i && ((t / T) * n) % 1 < .72 ? a : 0;
  return a;
}
const peak = (v) => { if (typeof v === 'number') return v; const [n, k] = v.split('*'), a = k ? +k : 1, q = n.split(':'); return /^0+$/.test(n) ? 0 : q[0] === 'flash' ? a * .5 : q[0] === 'fade' ? a * +q[2] : q[0] === 'stop' ? (q[1] === '6' ? a : 0) : q[0] === 'run' ? (q[1] === '4' ? a : 0) : q[0] === 'beat' ? a * .6 : a; };

// ------------------------------------------------------------------ the picture
const VERT = '#version 300 es\nin vec2 a;out vec2 v;void main(){v=a*vec2(.5,-.5)+.5;gl_Position=vec4(a,0.,1.);}';
const frag = (n) => `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D ${Array.from({ length: n }, (_, i) => `L${i}`).join(',')},Z,K;uniform float A[${n}];uniform int T;uniform vec2 R,P;uniform vec3 C;uniform vec4 M;uniform float t,fade,rain,glassy,dust,sky,flip;uniform mat3 H[4];uniform vec4 I[4];
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float torch(vec2 p){vec2 d=(p-M.xy)*vec2(1.,.5625)/M.z;float r=length(d);return smoothstep(1.,.25,r)*.75+smoothstep(.52,.36,r)*.45+.10*exp(-pow((r-.62)*9.,2.));}
vec2 drops(vec2 u,float s){vec2 g=u*vec2(16.,9.)*s;float c=floor(g.x);g.y-=t*(.10+.25*h(vec2(c,s)))+h(vec2(c,7.))*9.;vec2 id=floor(g),f=fract(g)-.5;float k=h(id+s);if(k<.45)return vec2(0.);vec2 q=f-vec2((h(id+3.)-.5)*.6,.32*sin(t*.4*k+k*40.));float r=.10+.16*k,d=length(q*vec2(1.,.8));return d<r?q/r*(1.-d/r)*.9:vec2(0.);}
float streak(vec2 u,float s){u.x+=u.y*.12;vec2 g=u*vec2(46.,2.2)*s;float c=floor(g.x),y=g.y-t*(5.5+3.*h(vec2(c,s)))-h(vec2(c,s+2.))*17.;float k=h(vec2(c,floor(y)));float f=fract(g.x)-.5;return k>.80?smoothstep(.10,.0,abs(f))*smoothstep(0.,.45,fract(y))*smoothstep(1.,.75,fract(y)):0.;}
void main(){float a=R.x/R.y,ia=16./9.;vec2 w=vec2(min(1.,a/ia),min(1.,ia/a))/C.z,u=C.xy+(v-.5)*w;if(flip>.5)u.x=1.-u.x;vec2 p=u;for(int i=0;i<3;i++)p=u-P*(texture(Z,clamp(p,0.,1.)).r-.3);
float far=1.-smoothstep(.02,.10,texture(Z,p).r);vec2 off=vec2(0.);if(glassy>0.){off=(drops(u,1.)+drops(u+.37,1.9)+drops(u+.71,3.1)*.7)*far*glassy;p+=off*.035;}p=clamp(p,.002,.998);
float tm=torch(u);vec3 s=vec3(0.),x;${Array.from({ length: n }, (_, i) => `x=pow(texture(L${i},p).rgb,vec3(2.2))*A[${i}];s+=T==${i}?x*tm:x;`).join('')}
for(int i=0;i<4;i++){if(I[i].z<=0.)continue;vec3 q=H[i]*vec3(p,1.);q.xy/=q.z;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z>0.){vec4 k=texture(K,vec2(q.x*.5+I[i].x,q.y*.5+I[i].y));float e=I[i].w;s=e>0.?s+pow(k.rgb,vec3(2.2))*k.a*e:e<0.?s*(1.-e*k.a*k.rgb):s*mix(vec3(1.),pow(k.rgb,vec3(2.2)),k.a*I[i].z);}}
float lum=dot(s,vec3(.3,.6,.1));if(dust>0.){float m=0.;for(int j=1;j<4;j++){float z=float(j);vec2 g=(u+vec2(t*.006*z,sin(t*.11+z)*.02-t*.004))*vec2(16.,9.)*(1.2+z*.9);vec2 id=floor(g);float k=h(id+z*9.);vec2 q=fract(g)-.5-vec2(h(id+1.)-.5,h(id+2.)-.5)*.7;m+=k>.72?smoothstep(.055,.0,length(q))*(.4+.6*sin(t*(.4+k)+k*50.)):0.;}s+=m*dust*(vec3(.95,.85,.7)*(tm*A[${n - 1}]*(T>=0?1.:0.)*.12)+s*.55+lum*.2);}
if(rain>0.){float r=streak(u,1.)+streak(u+.3,1.7)*.7+streak(u+.6,2.9)*.5;s+=r*rain*vec3(.55,.68,1.)*(sky*.10+lum*.35+.008);}
s*=smoothstep(1.,.93,u.y);vec2 e=v-.5;s*=1.-dot(e,e)*.75;s=1.-exp(-s*1.35);s=pow(max(s*fade,0.),vec3(1./2.2));s+=(h(v*R+fract(t)*61.)-.5)*.028;o=vec4(s,1.);}`;
/** The matrix that takes a point of the picture into the unit square of a sheet of paper lying in it (four corners: top left, top right, bottom right, bottom left). */
export function sheetMatrix(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d;
  const m = [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1], [a, b, c, e, f, i, j, k, l] = m;
  const r = [f * l - i * k, c * k - b * l, b * i - c * f, i * j - e * l, a * l - c * j, c * e - a * i, e * k - f * j, b * j - a * k, a * f - b * e], det = a * r[0] + b * r[3] + c * r[6]; return r.map((z) => z / det);
}
const loadPic = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().then(() => ok(i), () => ok(i)) : ok(i)); i.onerror = () => no(new Error(`picture ${src}`)); i.src = src; });
class Picture {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) throw new Error('no WebGL 2'); this.gl = gl; this.canvas = canvas; this.places = {}; this.q = 1;
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); this.ink = el('canvas'); this.ink.width = this.ink.height = 1024; this.inkTex = this.tex(this.ink); this.progs = {};
  }
  tex(src) { const gl = this.gl, x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; }
  prog(n) {
    if (this.progs[n]) return this.progs[n]; const gl = this.gl, p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag(n)]]) { const sh = gl.createShader(k); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); gl.useProgram(p); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); const loc = new Map(), u = (k) => { if (!loc.has(k)) loc.set(k, gl.getUniformLocation(p, k)); return loc.get(k); };
    for (let i = 0; i < n; i++) gl.uniform1i(u(`L${i}`), i); gl.uniform1i(u('Z'), n); gl.uniform1i(u('K'), n + 1); return (this.progs[n] = { p, u });
  }
  /** Marta's hand comes as a font of its own, only where she writes. */
  static hand() { return (Picture.font ??= Promise.all(['latin', 'cyrillic'].map((x, i) => { const f = new FontFace('Marta', `url(/assets/academy/story/font/bad-script-${x}-400-normal.woff2)`, { unicodeRange: ['U+0-3FF,U+2000-22FF', 'U+400-4FF'][i] }); document.fonts.add(f); return f.load(); })).catch(() => {})); }
  async place(name, lamps) { return (this.places[name] ??= Promise.all([...lamps, 'z'].map((g) => loadPic(`${PICS}${name}-${g}.webp`))).then((im) => ({ lamps, tex: im.map((i) => this.tex(i)) }))); }
  size() { const r = this.canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 1.6, 1500 / Math.max(1, r.width)) * this.q, w = Math.max(2, Math.round(r.width * k)), h = Math.max(2, Math.round(r.height * k)); if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } }
  draw(pl, s) {
    const gl = this.gl, n = pl.lamps.length, { p, u } = this.prog(n); this.size(); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.useProgram(p); pl.tex.forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); }); gl.activeTexture(gl.TEXTURE0 + n + 1); gl.bindTexture(gl.TEXTURE_2D, this.inkTex);
    if (s.inkNew) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.ink); s.inkNew = false; }
    gl.uniform1fv(u('A[0]'), s.lights); gl.uniform1i(u('T'), pl.lamps.indexOf('torch')); gl.uniform2f(u('R'), this.canvas.width, this.canvas.height); gl.uniform2f(u('P'), ...s.shift); gl.uniform3f(u('C'), ...s.eye); gl.uniform4f(u('M'), ...s.torch, 0); for (const k of ['t', 'fade', 'rain', 'glassy', 'dust', 'sky', 'flip']) gl.uniform1f(u(k), s[k] || 0);
    gl.uniformMatrix3fv(u('H[0]'), true, s.sheets); gl.uniform4fv(u('I[0]'), s.inks); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

// ------------------------------------------------------------------ ink: what is written on papers and dials in the picture
const TILE = [[0, 0], [.5, 0], [0, .5], [.5, .5]], FACE = { type: '"Courier New",Courier,"Liberation Mono",monospace', hand: '"Marta","Segoe Script",cursive', plate: 'Arial,"Helvetica Neue",sans-serif' };
function inkTile(c, i, k, t) {      // k: { t text or q list of texts changing every T seconds, f face, s size, c colour, w signs per second } or { ring letters, r radius, up } or { hand } or { reel }
  const x = TILE[i][0] * 1024, y = TILE[i][1] * 1024, W = 512; c.save(); c.beginPath(); c.rect(x, y, W, W); c.clip(); c.clearRect(x, y, W, W); c.translate(x, y); c.scale(1, k.a); const H = W / k.a, R = W / 2, s = k.s || 40; c.fillStyle = c.strokeStyle = k.c || '#15100c'; c.font = `${k.b ?? 700} ${s}px ${FACE[k.f || 'type']}`; c.textAlign = 'center'; c.textBaseline = 'middle'; let more = false; const dust = (H) => { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; for (let j = 0; j < 2600; j++) { const z = 1 + hash(j) * 2.6; c.globalAlpha = .25 + .6 * hash(j + 9); c.fillRect(hash(j + .3) * W, hash(j + .7) * H, z, z); } };
  if (k.ring) [...k.ring].forEach((z, j, all) => { const a = (j / all.length) * Math.PI * 2; c.save(); c.translate(R + Math.sin(a) * k.r, H / 2 - Math.cos(a) * k.r); if (!k.up) c.rotate(a); c.fillText(z, 0, 0); c.restore(); });
  else if (k.net) {      // a ring of points in chalk: { net how many, path the points of the way }; every point knows the ones 1, 2, 4, 8 … steps ahead
    const T = calm.matches ? 99 : t, r = Math.min(R, H / 2) - 40, at = (j) => [R + Math.sin((j / k.net) * Math.PI * 2) * r, H / 2 - Math.cos((j / k.net) * Math.PI * 2) * r], way = (a, b, q, w) => { if (q <= 0) return; const [x0, y0] = at(a), [x1, y1] = at(b); c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + (x1 - x0) * Math.min(1, q), y0 + (y1 - y0) * Math.min(1, q)); c.stroke(); };
    c.lineCap = 'round'; for (let j = 0; j < Math.min(k.net, k.path ? 99 : T * 9); j++) { c.beginPath(); c.arc(...at(j), k.path?.includes(j) ? 15 : 11, 0, 7); c.fill(); }
    if (k.path) { for (let d = 1, j = 0; d < k.net; d *= 2, j++) way(k.path[0], (k.path[0] + d) % k.net, (T - .5 - j * .4) / .35, 3); k.path.slice(1).forEach((b, j) => way(k.path[j], b, (T - 2.6 - j * .8) / .6, 10)); } more = T < 2.6 + (k.path?.length || 0) * .8; dust(H);
  } else if (k.arrow || k.waves || k.tiles != null) { more = chalkboard(c, k, calm.matches ? 99 : t, W, H); dust(H);
  } else if (k.hand) { c.translate(R, H / 2); c.beginPath(); c.moveTo(-9, 44); c.lineTo(-6, -120); c.lineTo(0, -k.hand); c.lineTo(6, -120); c.lineTo(9, 44); c.fill(); c.beginPath(); c.arc(0, 0, 19, 0, 7); c.fill(); }
  else if (k.reel) { c.translate(R, H / 2); for (let j = 0; j < 3; j++) { c.rotate((Math.PI * 2) / 3); c.beginPath(); c.arc(0, 0, 218, -.42, .42); c.arc(0, 0, 96, .30, -.30, true); c.closePath(); c.fill(); } }
  else {
    const u = k.q ? Math.min(k.q.length - 1, Math.floor(t / k.T)) : 0, all = k.q ? k.q[u] : k.t, n = k.w && !calm.matches ? Math.floor(t * k.w) : all.length; more = k.q ? u < k.q.length - 1 : n < all.length; const rows = all.slice(0, n).split('\n'), full = all.split('\n').length, y0 = H / 2 - ((full - 1) * s * 1.32) / 2, chalk = k.glow < 0; c.textAlign = k.l ? 'left' : 'center';
    rows.forEach((r, j) => { const X = k.l ? 26 : R, Y = y0 + j * s * 1.32; if (k.f === 'hand') { c.lineWidth = s * (chalk ? .05 : .022); c.lineJoin = 'round'; c.strokeText(r, X, Y, W - 36); } c.fillText(r, X, Y + (k.f ? 0 : (hash(j + full) - .5) * 2), W - 36); if (k.mark && j === k.mark[0]) { const m = c.measureText(r), z = m.width / r.length; c.save(); c.strokeStyle = '#a3170c'; c.lineWidth = 5; c.beginPath(); c.ellipse((k.l ? X : X - m.width / 2) + z * (k.mark[1] + .5), Y, z * .95, s * .72, 0, 0, 7); c.stroke(); c.restore(); } });
    if (chalk) dust(H);
  }
  c.restore(); return more;
}
/** Marta's drawings: { arrow: [from, to] degrees from 0 (up) to 1 (right), side: [width, height] }, { tiles: how many of a hundred are filled }, { waves: [1, show the sum] }. Gives back whether it still moves. */
function chalkboard(c, k, t, W, H) {
  const ease = (x) => { const q = clamp(x, 0, 1); return q * q * (3 - 2 * q); }, line = (w, ...p) => { c.lineWidth = w; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }, say = (x, X, Y, s = 46) => { c.font = `400 ${s}px ${FACE.hand}`; c.lineWidth = 2.4; c.strokeText(x, X, Y); c.fillText(x, X, Y); }; c.lineCap = c.lineJoin = 'round';
  if (k.arrow) {
    const L = H - 132, x = W / 2 - L / 2 - 6, y = H - 52, a = ((k.arrow[0] + (k.arrow[1] - k.arrow[0]) * ease((t - .4) / 1.3)) * Math.PI) / 180, X = x + Math.sin(a) * L, Y = y - Math.cos(a) * L; line(3, [x, y - L - 12], [x, y], [x + L + 12, y]); c.lineWidth = 2; c.setLineDash([3, 11]); c.beginPath(); c.arc(x, y, L, -Math.PI / 2, 0); c.stroke();
    if (k.side && t > 1.9) { line(3, [X, y], [X, Y], [x, Y]); c.setLineDash([]); say(String(k.side[0]), (x + X) / 2, y + 26, 42); say(String(k.side[1]), x - 28, (y + Y) / 2, 42); } c.setLineDash([]); say('0', x, y - L - 38); say('1', x + L + 38, y);
    const h = 26, b = Math.atan2(Y - y, X - x); line(9, [x, y], [X, Y]); line(9, [X - h * Math.cos(b - .5), Y - h * Math.sin(b - .5)], [X, Y], [X - h * Math.cos(b + .5), Y - h * Math.sin(b + .5)]); return t < 2.2;
  }
  if (k.waves) {
    const w = k.waves[1] ? Math.PI * ease((t - .8) / 3) : Math.PI, v = t * 1.1, rows = k.waves[1] ? 3 : 2, d = H / (rows + .35), A = d * .28, f = [(q) => Math.sin(q - v), (q) => Math.sin(q - v + w), (q) => Math.sin(q - v) + Math.sin(q - v + w)];
    for (let j = 0; j < rows; j++) { const y = d * (j + .7), p = []; for (let i = 0; i <= 120; i++) p.push([34 + (i / 120) * (W - 68), y - A * f[j]((i / 120) * Math.PI * 5) * (j === 2 ? .8 : 1)]); line(j === 2 ? 9 : 5, ...p); } if (rows === 3) line(2, [34, d * 2.22], [W - 34, d * 2.22]); return t < 9;
  }
  const S = H - 56, g = S / 10, x = k.tiles ? 34 : (W - S) / 2, y = 28, side = Math.round(Math.sqrt(k.tiles)), n = Math.min(k.tiles, Math.max(0, Math.floor((t - .4) * 14))); for (let i = 0; i <= 10; i++) { line(2.5, [x + i * g, y], [x + i * g, y + S]); line(2.5, [x, y + i * g], [x + S, y + i * g]); }
  for (let j = 0; j < n; j++) c.fillRect(x + (j % side) * g + 4, y + S - (Math.floor(j / side) + 1) * g + 4, g - 8, g - 8); if (k.tiles && n === k.tiles) { say(String(k.tiles), x + S + 66, y + S * .72, 62); say(String(100 - k.tiles), x + S + 66, y + S * .26, 62); } return t < .5 + k.tiles / 14;
}
/** How far a sheet has turned, in full turns: spin for ever, turn once, or hop from hour to hour. */
function turned(k, t, still) {
  const ease = (x) => { const q = clamp(x, 0, 1); return q * q * (3 - 2 * q); }; if (k.spin) return still ? 0 : t * k.spin; if (k.turn) return k.turn * (still ? 1 : ease((t - .9) / 1.3)); if (!k.hops) return 0;
  const n = k.of, j = still ? k.hops.length - 1 : Math.min(k.hops.length - 1, Math.floor(t / 1.25)), to = k.hops[j], from = k.hops[Math.max(0, j - 1)], step = (to - from + n) % n; return (from + step * ease((t / 1.25 - j) * 3)) / n;
}
function turnSheet(m, a) { const c = Math.cos(a), s = Math.sin(a), r = [...m], px = .5 - .5 * c - .5 * s, py = .5 + .5 * s - .5 * c; for (let j = 0; j < 3; j++) { r[j] = c * m[j] + s * m[3 + j] + px * m[6 + j]; r[3 + j] = -s * m[j] + c * m[3 + j] + py * m[6 + j]; } return r; }

// ------------------------------------------------------------------ the scene: lines of text and what the picture does with each of them
const words = (p) => { const w = p.textContent.split(/( )/); p.replaceChildren(...w.map((x, i) => { if (x === ' ') return ' '; const s = el('span', '', x); s.style.setProperty('--i', String(i / 2)); return s; })); };
class Scene {
  constructor(root, { ending = false } = {}) {
    this.root = root; this.ending = ending; this.data = JSON.parse(root.querySelector('.sc-data').textContent); this.lines = [...root.querySelectorAll('.sc-lines p')]; this.box = root.querySelector('.sc-lines'); this.at = -1; this.auto = !calm.matches; this.state = { lights: [], shift: [0, 0], cam: [.5, .5, 1.05], torch: [.5, .5, .2], fade: 0, t: 0, sheets: new Float32Array(36), inks: new Float32Array(16) }; this.t0 = performance.now(); this.cueAt = 0; this.point = null; this.tilt = [0, 0]; this.cue = {};
    let c = {}; this.cues = this.data.beats.map((b) => { const { lights, ink, fx, ...rest } = b; if (rest.p && rest.p !== c.p) c = { fx: {}, lights: {}, ink: {} }; c = { ...c, aim: undefined, bits: undefined, tall: undefined, cctv: undefined, ...rest, lights: { ...c.lights, ...lights }, ink: { ...c.ink, ...ink }, fx: { ...c.fx, ...fx } }; return c; });
    if (!ending) root.style.setProperty('--top', `${Math.round(root.getBoundingClientRect().top + scrollY)}px`); root.classList.add('live'); this.lines.forEach((p) => { p.hidden = true; }); this.box.setAttribute('aria-live', 'polite'); this.next = root.querySelector('.sc-next'); this.snd = root.querySelector('.sc-snd'); this.go = root.querySelector('.sc-go');
    if (/"f":"hand"|"arrow"|"tiles"/.test(JSON.stringify(this.data.beats))) Picture.hand().then(() => { this.inkSig = null; this.inkAt = this.time(); });
    this.view = el('div', 'sc-view'); this.view.setAttribute('aria-hidden', 'true'); this.canvas = el('canvas'); this.bits = el('div', 'sc-bits'); this.tv = el('div', 'sc-tv'); this.view.append(this.canvas, this.bits, this.tv); root.prepend(this.view); const still = root.querySelector('.sc-still'); if (still) this.view.before(still);
    try { this.pic = new Picture(this.canvas); this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.pic = null; root.classList.remove('seen'); }); } catch (e) { console.info('story: the still picture is shown,', e.message); }
    if (this.next) { this.next.hidden = false; this.next.onclick = () => this.forward(true); } if (this.snd) { this.snd.hidden = false; this.snd.onclick = () => { sound.toggle(); this.sounds(); }; this.sounds(); }
    this.bar = root.querySelector('.sc-dots'); if (this.bar) this.bar.replaceChildren(...this.lines.map(() => el('i')));
    root.addEventListener('pointermove', (e) => { const r = this.canvas.getBoundingClientRect(); this.point = [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; this.moved = performance.now(); });
    this.view.onclick = () => this.forward();
    this.key = (e) => { if (!this.on || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input,textarea,select,[popover]')) return; if (e.key === 'ArrowRight') { this.forward(true); } else if (e.key === 'ArrowLeft' && this.at > 0) { this.auto = false; this.show(this.at - 1); } else if (e.key === 'Escape' && !ending) root.querySelector('.sc-skip')?.click(); else return; e.preventDefault(); };
    this.watch = new IntersectionObserver((q) => { this.seen = q[q.length - 1].isIntersecting; if (this.seen) this.run(); }, { threshold: .05 });
  }
  sounds() { this.snd.setAttribute('aria-pressed', String(sound.on)); this.snd.querySelector('span').textContent = sound.on ? L('Sound: on', 'Звук: есть') : L('Sound: off', 'Звук: нет'); if (this.on) sound.scene(sound.on ? this.cue.snd || [] : []); }
  start() {
    if (this.on) return; this.on = true; this.watch.observe(this.root); if (!this.ending) addEventListener('keydown', this.key); const names = [...new Set(this.cues.map((c) => c.p))]; if (this.pic) names.reduce((w, n) => w.then(() => this.pic?.place(n, this.data.places[n].lamps)).catch((e) => { console.warn('story', e.message); }), Promise.resolve());
    if (calm.matches) { this.lines.forEach((p) => { p.hidden = false; p.classList.add('on'); }); this.at = this.lines.length - 1; this.enter(this.data.calm ?? this.at); this.last(); } else if (this.at < 0) this.show(0); else this.enter(this.at); this.run();
  }
  stop() { if (!this.on) return; this.on = false; clearTimeout(this.timer); removeEventListener('keydown', this.key); this.watch.disconnect(); sound.scene([]); }
  forward(byHand) { if (this.at < this.lines.length - 1) { this.show(this.at + 1); } else if (byHand && !this.ending) this.root.querySelector('.sc-skip')?.click(); }
  show(i) {
    clearTimeout(this.timer); this.at = i; this.lines.forEach((p, k) => { const was = !p.hidden; p.hidden = k > i; p.classList.toggle('old', k < i); p.classList.remove('gone'); if (k === i && !was) { if (!p.dataset.cut) { p.dataset.cut = '1'; words(p); } p.classList.remove('on'); void p.offsetWidth; p.classList.add('on'); } });
    const gap = parseFloat(getComputedStyle(this.box).rowGap) || 0, room = this.box.clientHeight; let used = 0; for (let k = i; k >= 0; k--) { used += this.lines[k].offsetHeight + gap; if ((used > room || k < i - 2) && k < i) { for (let j = k; j >= 0; j--) this.lines[j].classList.add('gone'); break; } } [...(this.bar?.children || [])].forEach((d, k) => d.classList.toggle('on', k <= i)); this.enter(i); if (i === this.lines.length - 1) this.last(); else { this.root.classList.remove('done'); if (this.next) this.next.textContent = L('Next', 'Дальше'); if (this.auto) this.timer = setTimeout(() => { if (this.on && !document.hidden) this.forward(); else if (this.on) this.show(i); }, 1500 + this.lines[i].textContent.length * 66 + (this.cues[i].hold || 0) * 1000); }
  }
  last() { this.root.classList.add('done'); if (this.next && this.go) { this.next.textContent = this.go.textContent; } this.root.dispatchEvent(new CustomEvent('story:end')); }
  enter(i) {
    const c = this.cues[i]; this.cueAt = this.time(); const old = this.cue.p; this.cue = c; if (this.on) sound.scene(sound.on ? c.snd || [] : []); if (c.play && this.on) sound.play(c.play); this.view.classList.toggle('tv', !!c.cctv); this.tv.textContent = c.cctv || ''; this.bits.replaceChildren(...[...(c.bits || '')].map((b) => el('b', '', b)));
    if (this.pic && c.p !== old) { const mine = (this.want = c.p); this.pic.place(c.p, this.data.places[c.p].lamps).then((pl) => { if (this.want !== mine) return; const put = () => { if (this.want !== mine) return; this.pl = pl; this.name = c.p; this.state.lights = pl.lamps.map(() => 0); this.state.cam = [...((this.canvas.clientWidth < this.canvas.clientHeight * 1.15 && this.cue.tall) || this.cue.cam || [.5, .5, 1.05])]; this.state.cam[2] *= 1.06; this.state.dark = false; this.root.classList.add('seen'); this.run(); }; if (this.pl) { this.state.dark = true; this.swap = put; if (calm.matches) { this.swap = null; put(); } } else put(); }).catch(() => {}); }
    this.inkAt = this.time(); this.run();
  }
  time() { return (performance.now() - this.t0) / 1000; }
  run() { if (this.raf || !this.on || !this.pic) return; let last = 0, slow = 0; const step = (now) => { this.raf = 0; if (!this.on || !this.pic || this.seen === false || document.hidden) return; if (now - last > 15) { const dt = Math.min(.1, (now - (last || now - 16)) / 1000); last = now; if (this.pl) this.frame(dt); if (dt > .045 && ++slow > 40 && this.pic.q > .5) { this.pic.q *= .8; slow = 0; } } if (calm.matches && this.pl && this.settled > 90) return; this.raf = requestAnimationFrame(step); }; this.raf = requestAnimationFrame(step); }
  frame(dt) {
    const s = this.state, c = this.cue, t = this.time(), here = t - this.cueAt, still = calm.matches; if (still) { dt = 1; this.settled = (this.settled || 0) + 30; } s.t = still ? 3 : t % 600;
    if (s.dark) { s.fade = Math.max(0, s.fade - dt * 3.2); if (s.fade === 0 && this.swap) { const f = this.swap; this.swap = null; f(); } } else s.fade = Math.min(1, s.fade + dt * 1.5);
    const same = this.name === c.p, k = (tau) => 1 - Math.exp(-dt / tau); if (same) { const lamps = this.pl.lamps; let sky = 0; lamps.forEach((n, i) => { const v = c.lights[n] ?? 0, prog = typeof v === 'string', to = still ? peak(v) : lampAt(v, here), now = s.lights[i] || 0; s.lights[i] = now + (to - now) * (prog ? k(to > now ? .035 : .10) : k(.55)); if (prog && !still) { const was = this.lit?.[n] || 0, is = to > .02 ? 1 : 0; if (is !== was) { (this.lit ??= {})[n] = is; if (is && v.startsWith('flash')) sound.play('thunder'); if (!v.startsWith('flash') && !v.startsWith('ring') && !v.startsWith('run') && !v.startsWith('candle') && !v.startsWith('flick')) sound.play(is ? 'on' : 'off'); if (is && v.startsWith('ring')) sound.play('bell'); } } if (n === 'flash' || n === 'night') sky += s.lights[i]; }); s.sky = sky; }
    const cam = (c.tall && this.canvas.width < this.canvas.height * 1.15 && c.tall) || c.cam || [.5, .5, 1.05]; if (same) for (let i = 0; i < 3; i++) s.cam[i] += (cam[i] - s.cam[i]) * k(i === 2 ? 1.9 : 1.5); const m = this.point && performance.now() - this.moved < 4000 ? this.point : null, tx = m ? m[0] - .5 : .30 * Math.sin(t * .23), ty = m ? m[1] - .5 : .22 * Math.sin(t * .31 + 1); this.tilt[0] += (tx - this.tilt[0]) * k(.7); this.tilt[1] += (ty - this.tilt[1]) * k(.7); s.shift = still ? [0, 0] : [this.tilt[0] * .026, this.tilt[1] * .016];
    const A = this.canvas.width / this.canvas.height, w = Math.min(1, A * 9 / 16) / s.cam[2], h = Math.min(1, 16 / 9 / A) / s.cam[2], ox = clamp(s.cam[0], w / 2, 1 - w / 2), oy = clamp(s.cam[1] - h * .40, 0, Math.max(0, 1 - h * .64)) + h / 2, aim = c.aim || cam, to = m ? [ox + (m[0] - .5) * w, oy + (m[1] - .5) * h] : [aim[0] + (still ? 0 : .055 * Math.sin(t * .7) + .02 * Math.sin(t * 1.9)), aim[1] + (still ? 0 : .05 * Math.sin(t * .53 + 2))]; if (c.flip && m) to[0] = 1 - to[0]; s.torch[0] += (to[0] - s.torch[0]) * k(m ? .12 : .5); s.torch[1] += (to[1] - s.torch[1]) * k(m ? .12 : .5); s.torch[2] = c.beam || .17; s.flip = c.flip ? 1 : 0;
    s.eye = [ox, oy, s.cam[2]]; for (const f of ['rain', 'glassy', 'dust']) s[f] = still && f === 'dust' ? 0 : c.fx[f] || 0; if (same) this.write(t - this.inkAt, still);
    if (c.bits) { const u = here % (c.bits.length * SLOT + REST), i = still ? 99 : u < c.bits.length * SLOT ? Math.floor(u / SLOT) : here < c.bits.length * SLOT + REST ? 99 : 99; [...this.bits.children].forEach((b, j) => { b.classList.toggle('on', j <= i); b.classList.toggle('now', !still && j === i); b.classList.toggle('one', b.textContent === '1'); }); }
    this.pic.draw(this.pl, s);
  }
  write(t, still) {
    const q = this.data.places[this.name].quads || {}, ink = this.cue.ink || {}, of = (n) => q[n.split(':')[0]], names = Object.keys(ink).filter((n) => ink[n] && of(n)).slice(0, 4), s = this.state, sig = this.name + JSON.stringify(ink);
    if (sig !== this.inkSig) { const before = this.inkWas || {}; this.inkSig = sig; this.inkFrom = names.map((n, i) => (before[n]?.sig === JSON.stringify(ink[n]) && before[n].i === i ? before[n].t : t + this.inkAt)); this.inkWas = Object.fromEntries(names.map((n, i) => [n, { sig: JSON.stringify(ink[n]), i, t: this.inkFrom[i] }])); this.inkMore = [1, 1, 1, 1]; s.inks.fill(0); this.sheet = names.map((n) => sheetMatrix(of(n).c)); names.forEach((n, i) => { const k = ink[n]; s.sheets.set(this.sheet[i], i * 9); s.inks.set([TILE[i][0], TILE[i][1], k.o ?? .92, k.glow || 0], i * 4); }); }
    const c = this.pic.ink.getContext('2d'); names.forEach((n, i) => { const k = ink[n], u = t + this.inkAt - this.inkFrom[i]; if (k.spin || k.turn || k.hops) s.sheets.set(turnSheet(this.sheet[i], turned(k, u, still) * Math.PI * 2), i * 9); if (k.hops && !still) { const h = Math.floor(u / 1.25); if (h !== this.hop && h < k.hops.length) { this.hop = h; sound.play('on'); } } if (!this.inkMore[i]) return; const z = k.w ? Math.floor(u * k.w) : k.q ? Math.floor(u / k.T) : k.net || k.arrow || k.waves || k.tiles != null ? Math.floor(u * 20) : 0; if (!still && this.inkMore[i] === 2 && this.typed?.[i] === z) return; (this.typed ??= [])[i] = z; if ((k.w || k.q) && z > 0 && !still) sound.play('key'); this.inkMore[i] = inkTile(c, i, { a: of(n).a, ...k }, still ? 999 : u) ? 2 : 0; s.inkNew = true; });
  }
}

// ------------------------------------------------------------------ in the lesson
let scene = null, end = null; const first = document.querySelector('.sc[data-step]'), tpl = document.querySelector('template.sc-end');
if (first) {
  const at = () => { scene ??= new Scene(first); return scene; }, html = document.documentElement;
  first.closest('section').addEventListener('step', (e) => { const on = e.detail === 'scene' || e.detail === '*'; html.classList.toggle('sc-on', e.detail === 'scene'); if (on) at().start(); else scene?.stop(); if (e.detail !== 'end') { end?.stop(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { scene?.run(); end?.run(); } else sound.scene([]); });
}
addEventListener('academy:result', (e) => {
  if (!tpl) return; const { box, passed } = e.detail; end?.stop(); end = null; if (!passed) { box.prepend(el('p', 'sc-shut', tpl.dataset.shut)); return; }
  box.prepend(tpl.content.cloneNode(true)); const root = box.querySelector('.sc'); end = new Scene(root, { ending: true }); end.start();
});
