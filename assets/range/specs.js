// The networks of the proving ground. Every address, name and "known hole" is invented; the numbers change with the seed, so nothing can be learned by heart.
import { createWorld, rng } from './net.js';
const two = (n) => n.toString(16).padStart(2, '0');
/** A card address as a factory would give it: the second digit is 0, 4, 8 or c. */
export const factoryMac = (r) => [Math.floor(r() * 64) * 4, 0, 0, 0, 0, 0].map((x, i) => two(i ? Math.floor(r() * 256) : x)).join(':');
const pick = (r, a) => a[Math.floor(r() * a.length)];
export function numbers(seed) { const r = rng(seed * 7919 + 13), base = pick(r, ['192.168.1', '192.168.8', '192.168.20', '192.168.50', '192.168.178', '10.20.30', '10.0.4']); return { r, base, gw: `${base}.1`, net: `${base}.0/24`, wan: `203.0.113.${20 + Math.floor(r() * 200)}`, shop: `198.51.100.${30 + Math.floor(r() * 150)}`, from: 20 + Math.floor(r() * 30) }; }
const street = (N, extra = {}) => ({
  isp: { kind: 'router', name: 'isp', x: 81, y: 20, w: 7, pic: 'server', nics: [{ name: 'cust0', mac: factoryMac(N.r), ip: '203.0.113.1/24', vlan: 9 }, { name: 'net0', mac: factoryMac(N.r), ip: '198.51.100.1/24', vlan: 8 }], services: [{ port: 53, name: 'dns', proto: 'udp', login: 'none' }], open: true },
  net: { kind: 'cloud', x: 89, y: 50, w: 10, pic: 'globe' },
  shop: { kind: 'server', name: 'shop.example', x: 87, y: 81, w: 7, pic: 'server', nics: [{ name: 'eth0', mac: factoryMac(N.r), ip: `${N.shop}/24` }], gw: '198.51.100.1', services: [{ port: 443, name: 'nginx', tls: true, login: 'none' }, { port: 80, name: 'nginx', redirect: true, login: 'none' }] }, ...extra });
const STREET = [['router', 'isp', 9], ['isp', 'net', 8], ['net', 'shop', 8]];

/** A flat: laptop, phone, printer, camera, an access point, a switch, a router, and the street. */
export function home(seed, o = {}) {
  const N = numbers(seed), r = N.r, pool = { range: [`${N.base}.${N.from}`, `${N.base}.${N.from + 30}`], net: N.net, gw: N.gw, dns: N.gw };
  const D = {
    laptop: { kind: 'laptop', x: 13, y: 21, w: 17, pic: 'laptop', nics: [{ name: 'wlan0', mac: factoryMac(r), dhcp: true, ssid: 'home', con: 'home' }], services: [{ port: 631, name: 'cups', bind: '127.0.0.1', login: 'none' }] },
    phone: { kind: 'phone', x: 11, y: 66, w: 7, pic: 'phone', nics: [{ name: 'wlan0', mac: factoryMac(r), dhcp: true, ssid: 'home', macMode: 'stable' }] },
    ap: { kind: 'ap', x: 34, y: 40, w: 14, pic: 'ap', wifi: [{ ssid: 'home', band: '6 GHz', signal: 84, security: 'WPA3' }] },
    sw: { kind: 'switch', x: 53, y: 57, w: 18, pic: 'switch' },
    printer: { kind: 'printer', x: 33, y: 82, w: 12, pic: 'printer', nics: [{ name: 'eth0', mac: factoryMac(r), dhcp: true }], services: [{ port: 631, name: 'ipp', login: 'none' }] },
    cam: { kind: 'cam', x: 69, y: 84, w: 9, pic: 'cam', nics: [{ name: 'eth0', mac: factoryMac(r), dhcp: true }], services: [{ port: 443, name: 'https', tls: true }] },
    router: { kind: 'router', x: 60, y: 24, w: 15, pic: 'router', nics: [{ name: 'lan0', mac: factoryMac(r), ip: `${N.gw}/24`, vlan: 1 }, { name: 'wan0', mac: factoryMac(r), ip: `${N.wan}/24`, vlan: 9, zone: 'wan' }], gw: '203.0.113.1', dns: '203.0.113.1', dhcpd: { 1: pool }, services: [{ port: 53, name: 'dns', proto: 'udp', login: 'none' }, { port: 443, name: 'https', tls: true }], zones: { pingWan: false } }, ...street(N) };
  const cables = [['laptop', 'ap'], ['phone', 'ap'], ['ap', 'sw'], ['printer', 'sw'], ['cam', 'sw'], ['sw', 'router'], ...STREET];
  o.edit?.(D, cables, N); const W = createWorld({ devices: D, cables, prefix: '2001:db8:20:1', names: { 'shop.example': N.shop, 'router.home': N.gw, ...(o.names || {}) }, scope: o.scope || null }, seed); W.N = N; o.after?.(W, N); return W;
}

/** A little shop: till, office laptop, camera, web server, database, guest phone; and a tester in the street. Faults are switched on by name. */
export const FAULTS = ['cam-factory', 'cam-street', 'web-old', 'db-open', 'guest-inside', 'wifi-old', 'ssh-guess', 'admin-plain'];
export function shopNet(seed, faults = FAULTS) {
  const N = numbers(seed), r = N.r, on = (f) => faults.includes(f), pool = (b, a) => ({ range: [`${b}.${a}`, `${b}.${a + 30}`], net: `${b}.0/24`, gw: `${b}.1`, dns: `${b}.1` }), G = '10.77.0', web = `${N.base}.10`, db = `${N.base}.11`;
  const D = {
    laptop: { kind: 'laptop', x: 11, y: 16, w: 15, pic: 'laptop', nics: [{ name: 'wlan0', mac: factoryMac(r), ip: `${N.base}.5/24`, ssid: 'shop', con: 'shop' }], gw: N.gw, dns: N.gw, services: [] },
    till: { kind: 'laptop', x: 10, y: 49, w: 13, pic: 'laptop', nics: [{ name: 'eth0', mac: factoryMac(r), dhcp: true }], services: [] },
    guest: { kind: 'phone', x: 10, y: 82, w: 7, pic: 'phone', nics: [{ name: 'wlan0', mac: factoryMac(r), dhcp: true, ssid: 'shop-guest', macMode: 'stable' }] },
    ap: { kind: 'ap', x: 32, y: 34, w: 13, pic: 'ap', wifi: [{ ssid: 'shop', band: '5 GHz', signal: 81, security: on('wifi-old') ? 'WPA2' : 'WPA3' }, { ssid: 'shop-guest', band: '5 GHz', signal: 80, security: 'WPA3', guest: true, vlan: !on('guest-inside') }] },
    sw: { kind: 'switch', x: 49, y: 53, w: 17, pic: 'switch' },
    cam: { kind: 'cam', x: 31, y: 84, w: 9, pic: 'cam', nics: [{ name: 'eth0', mac: factoryMac(r), ip: `${N.base}.30/24` }], gw: N.gw, dns: N.gw, services: [{ port: 443, name: 'https', tls: true, login: on('cam-factory') ? 'factory' : 'own', limit: true, why: ['picture and settings of the camera', 'картинка и настройки камеры'] }] },
    web: { kind: 'server', x: 51, y: 83, w: 7, pic: 'server', nics: [{ name: 'eth0', mac: factoryMac(r), ip: `${web}/24` }], gw: N.gw, dns: N.gw, services: [{ port: 443, name: 'nginx', tls: true, login: 'none', ver: on('web-old') ? '1.24' : '1.29', old: on('web-old'), hole: 'VQ-2026-14', fixed: '1.29', why: ['the web shop', 'сайт магазина'] }, { port: 22, name: 'ssh', login: on('ssh-guess') ? 'own' : 'key', limit: !on('ssh-guess'), ver: '10.1', why: ['the way in for the administrator', 'вход для администратора'] }, ...(on('admin-plain') ? [{ port: 8080, name: 'admin', login: 'own', limit: true, tls: false, why: ['price list, for the owner', 'правка цен, для хозяина'] }] : [{ port: 8443, name: 'admin', login: 'own', limit: true, tls: true, why: ['price list, for the owner', 'правка цен, для хозяина'] }])] },
    db: { kind: 'server', x: 70, y: 83, w: 7, pic: 'server', nics: [{ name: 'eth0', mac: factoryMac(r), ip: `${db}/24` }], gw: N.gw, dns: N.gw, fw: { on: true, def: 'deny', rules: on('db-open') ? [{ act: 'allow', port: 5432, from: null }] : [{ act: 'allow', port: 5432, from: web }] }, services: [{ port: 5432, name: 'postgres', tls: true, login: 'own', limit: true, ver: '18', why: ['orders and addresses of the customers', 'заказы и адреса покупателей'] }] },
    router: { kind: 'router', x: 58, y: 22, w: 14, pic: 'router', nics: [{ name: 'lan0', mac: factoryMac(r), ip: `${N.gw}/24`, vlan: 1, zone: 'lan' }, { name: 'guest0', mac: factoryMac(r), ip: `${G}.1/24`, vlan: 20, zone: 'guest' }, { name: 'wan0', mac: factoryMac(r), ip: `${N.wan}/24`, vlan: 9, zone: 'wan' }], gw: '203.0.113.1', dns: '203.0.113.1', dhcpd: { 1: pool(N.base, 100), 20: pool(G, 20) }, services: [{ port: 53, name: 'dns', proto: 'udp', login: 'none' }], zones: { pingWan: false, 'guest>lan': 'deny' }, forwards: [{ port: 443, to: web }, ...(on('cam-street') ? [{ port: 8081, to: `${N.base}.30`, tport: 443 }] : [])] },
    isp: { ...street(N).isp, x: 76 }, net: { kind: 'cloud', x: 88, y: 48, w: 10, pic: 'globe' },
    outside: { kind: 'laptop', name: 'outside', x: 89, y: 83, w: 13, pic: 'laptop', nics: [{ name: 'eth0', mac: factoryMac(r), ip: '198.51.100.9/24' }], gw: '198.51.100.1', dns: '203.0.113.1' },
    neighbour: { kind: 'server', name: 'neighbour', x: 92, y: 17, w: 7, pic: 'server', nics: [{ name: 'eth0', mac: factoryMac(r), ip: '198.51.100.20/24' }], gw: '198.51.100.1', services: [{ port: 443, name: 'nginx', tls: true, login: 'none' }] } };
  const gv = on('guest-inside') ? 1 : 20, cables = [['laptop', 'ap', 1], ['guest', 'ap', gv], ['ap', 'sw', 'all'], ['till', 'sw', 1], ['cam', 'sw', 1], ['web', 'sw', 1], ['db', 'sw', 1], ['sw', 'router', 'all'], ['router', 'isp', 9], ['isp', 'net', 8], ['net', 'outside', 8], ['net', 'neighbour', 8]];
  const scope = { by: `shop.example, ${new Date().toISOString().slice(0, 10)}`, yes: [N.net, N.wan], no: ['198.51.100.20 (neighbour)', '203.0.113.1 (provider)'], time: '18:00–22:00', ids: ['cam', 'web', 'db', 'router', 'ap', 'till', 'guest'] };
  const W = createWorld({ devices: D, cables, names: { 'shop.example': N.wan }, scope }, seed); W.D.router.nics[1].vlan = 20; W.D.laptop.hostfile['shop.example'] = web; W.N = { ...N, web, db, cam: `${N.base}.30`, G }; return W;
}
/** Which of the faults are there right now? Read from the world itself, not from a list of ticks. */
export function present(W) {
  const D = W.D, s = (d, p) => D[d].services.find((x) => x.on && x.port === p), F = {
    'cam-factory': () => s('cam', 443)?.login === 'factory', 'cam-street': () => W.send('outside', { dst: W.N.wan, proto: 'tcp', port: 8081 }).ok, 'web-old': () => !!s('web', 443)?.old,
    'db-open': () => ['laptop', 'till', 'cam', 'guest'].some((x) => W.send(x, { dst: W.N.db, proto: 'tcp', port: 5432 }).ok), 'guest-inside': () => W.send('guest', { dst: W.N.cam, proto: 'tcp', port: 443 }).ok || W.send('guest', { dst: W.N.web, proto: 'tcp', port: 22 }).ok,
    'wifi-old': () => D.ap.wifi.some((w) => !w.security?.startsWith('WPA3')), 'ssh-guess': () => { const x = s('web', 22); return !!x && x.login !== 'key' && !x.limit; }, 'admin-plain': () => D.web.services.some((x) => x.on && x.name === 'admin' && !x.tls && x.bind !== '127.0.0.1') };
  const n = W.wire.length, r = Object.keys(F).filter((k) => F[k]()); W.wire.length = n; return r;
}
/** Is the shop still open for business? */
export function working(W) {
  const n = W.wire.length, T = { site: W.fetch('outside', 'https://shop.example').ok, orders: W.send('web', { dst: W.N.db, proto: 'tcp', port: 5432 }).ok, till: W.fetch('till', 'https://shop.example').ok || W.send('till', { dst: W.N.web, proto: 'tcp', port: 443 }).ok, camera: W.send('laptop', { dst: W.N.cam, proto: 'tcp', port: 443 }).ok, admin: W.send('laptop', { dst: W.N.web, proto: 'tcp', port: 22 }).ok, guests: W.send('guest', { dst: '198.51.100.20', proto: 'tcp', port: 443 }).ok };
  W.wire.length = n; return T;
}
/** What the owner can change on the settings page of a machine. Each entry: id, title, state now, choices. */
const ru = (L) => L(0, 1) === 1;
export function settings(W, id, L) {
  const d = W.D[id], O = [], add = (key, title, now, set, list = [[L('off', 'выкл'), false], [L('on', 'вкл'), true]]) => O.push({ key, title, now, list, set });
  for (const s of d.services) {
    if (s.login === 'factory' || s.wasFactory) add(`${s.port}-login`, L(`password of door ${s.port}`, `пароль на порту ${s.port}`), s.login, (v) => { s.wasFactory = true; s.login = v; }, [[L('factory', 'заводской'), 'factory'], [L('its own', 'свой'), 'own']]);
    if (s.name === 'ssh') { add(`${s.port}-key`, L('ssh: way in', 'ssh: вход'), s.login, (v) => { s.login = v; }, [[L('password', 'по паролю'), 'own'], [L('key only', 'только по ключу'), 'key']]); add(`${s.port}-limit`, L('ssh: limit on attempts', 'ssh: ограничение попыток'), s.limit, (v) => { s.limit = v; }); }
    if (s.old || s.wasOld) add(`${s.port}-old`, L(`${s.name}: version`, `${s.name}: версия`), s.old, (v) => { s.wasOld = true; if (!v) { s.first ||= s.ver; s.ver = s.fixed; } else s.ver = s.first || s.ver; s.old = v; }, [[s.first || s.ver, true], [L(`update to ${s.fixed}`, `обновить до ${s.fixed}`), false]]);
    if (s.name === 'admin') add(`${s.port}-tls`, L('page for prices', 'страница правки цен'), s.tls ? 'tls' : 'plain', (v) => { s.tls = v === 'tls'; s.port = v === 'tls' ? 8443 : 8080; }, [[L('http, open', 'http, открыто'), 'plain'], [L('https, closed', 'https, закрыто'), 'tls']]);
  }
  if (d.kind === 'router') { for (const f of d.forwards.concat(d.gone || [])) add(`fwd-${f.port}`, L(`from the street: door ${f.port} → ${f.to}`, `из интернета: порт ${f.port} → ${f.to}`), d.forwards.includes(f), (v) => { d.gone ||= []; if (v) { d.gone = d.gone.filter((x) => x !== f); if (!d.forwards.includes(f)) d.forwards.push(f); } else { d.forwards = d.forwards.filter((x) => x !== f); if (!d.gone.includes(f)) d.gone.push(f); } }, [[L('closed', 'закрыт'), false], [L('open', 'открыт'), true]]); const Z = { guest: L('guests', 'гости'), lan: L('own network', 'своя сеть'), things: L('things', 'вещи') }; for (const k of Object.keys(d.zones).filter((x) => x.includes('>'))) { const [a, b] = k.split('>'); add(k === 'guest>lan' ? 'guestlan' : k, `${Z[a]} → ${Z[b]}`, d.zones[k], (v) => { d.zones[k] = v; }, [[L('allowed', 'можно'), 'allow'], [L('forbidden', 'нельзя'), 'deny']]); } if (W.givers) add('dhcp', L('hand out addresses (DHCP)', 'раздавать адреса (DHCP)'), !!d.dhcpd, (v) => { d.dhcpd = v ? W.givers : null; if (v) W.settle(); }); }
  if (d.kind === 'switch' && W.rooms) W.cables.filter((c) => (c.a === id || c.b === id) && c.vlan !== 'all').forEach((c, i) => { const o = c.a === id ? c.b : c.a; add(`port-${o}`, L(`socket ${i + 1}`, `порт ${i + 1}`), c.vlan, (v) => { c.vlan = v; for (const x of Object.values(W.D)) for (const n of x.nics) if (n.dhcp && !x.dhcpd && (x.id === o || W.cables.some((q) => (q.a === o && q.b === x.id) || (q.b === o && q.a === x.id)) && W.D[o].kind === 'ap')) W.connect(x.id, n, n.ssid || 'home'); }, W.rooms.map(([v, t]) => [t, v])); });
  if (d.kind === 'ap') for (const w of d.wifi) { add(`sec-${w.ssid}`, L(`Wi-Fi ${w.ssid}: lock`, `Wi-Fi ${w.ssid}: защита`), w.security, (v) => { w.security = v; }, [['WPA2', 'WPA2'], ['WPA3', 'WPA3']]); if (W.bands) add(`band-${w.ssid}`, L(`Wi-Fi ${w.ssid}: band`, `Wi-Fi ${w.ssid}: диапазон`), w.band, (v) => { w.band = v; }, ['2.4 GHz', '5 GHz', '6 GHz'].map((x) => [ru(L) ? x.replace('.', ',').replace('GHz', 'ГГц') : x, x])); if (w.guest) add('guestnet', L('guests: which network?', 'гости: какая сеть?'), w.vlan, (v) => { w.vlan = v; for (const c of W.cables) { const g = [c.a, c.b].find((x) => W.D[x].nics.some((n) => n.ssid === w.ssid)); if (g && (c.a === id || c.b === id)) { c.vlan = v ? 20 : 1; const n = W.D[g].nics[0]; W.connect(g, n, w.ssid); } } }, [[L('the same as ours', 'та же, что у нас'), false], [L('one of their own', 'отдельная'), true]]); }
  if (d.fw && ['server'].includes(d.kind)) d.services.filter((s) => s.name === 'postgres').forEach((s) => { const now = d.fw.on ? d.fw.rules.find((x) => x.port === s.port)?.from ? 'web' : d.fw.rules.some((x) => x.port === s.port && x.act === 'allow') ? 'all' : 'none' : 'all'; add('dbfw', L('who may knock at the database?', 'кто может подключаться к базе?'), now, (v) => { d.fw.on = true; d.fw.rules = d.fw.rules.filter((x) => x.port !== s.port); if (v === 'all') d.fw.rules.push({ act: 'allow', port: s.port, from: null }); if (v === 'web') d.fw.rules.push({ act: 'allow', port: s.port, from: W.N.web }); }, [[L('everybody', 'все'), 'all'], [L('only the web server', 'только сайт'), 'web'], [L('nobody', 'никто'), 'none']]); });
  return O;
}
