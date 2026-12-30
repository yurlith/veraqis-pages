// The proving ground of VERAQIS: a small network that exists only inside this page. Machines, cables, switches, addresses, leases,
// name service, doors, firewalls. Nothing here opens a connection: every "packet" is a line in a list (W.wire) that the page can draw.
// No DOM in this file, so that the same rules can be tested outside the browser.
export const toInt = (ip) => ip.split('.').reduce((a, b) => a * 256 + Number(b), 0);
export const toIp = (n) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
export const okIp = (ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) && ip.split('.').every((x) => Number(x) < 256);
export const okMac = (m) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(m);
export const netOf = (cidr) => { const [ip, p] = cidr.split('/'); const size = 2 ** (32 - Number(p)); return Math.floor(toInt(ip) / size) * size; };
export const inNet = (ip, cidr) => { const size = 2 ** (32 - Number(cidr.split('/')[1])), a = netOf(cidr), x = toInt(ip); return x >= a && x < a + size; };
export const broadcast = (cidr) => toIp(netOf(cidr) + 2 ** (32 - Number(cidr.split('/')[1])) - 1);
export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hex = (r) => Math.floor(r() * 256).toString(16).padStart(2, '0');
/** A made-up address of a network card: the second digit is 2, 6, a or e, the sign of an address that no factory has given. */
export const madeMac = (r) => { const a = Math.floor(r() * 64) * 4 + 2; return [a.toString(16).padStart(2, '0'), hex(r), hex(r), hex(r), hex(r), hex(r)].join(':'); };
const hash = (t) => { let x = 2166136261; for (const c of t) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; };
export const isMade = (mac) => '26ae'.includes(mac[1].toLowerCase());

/** devices: { id: { kind, name, nics: [{ name, mac, ip, dhcp, vlan }], gw, dns, services, fw, … } }; cables: [[a, b, vlan?]]; switch-like devices (kind switch, ap, cloud) only pass frames on. */
export function createWorld(spec, seed = 1) {
  const r = rng(seed), W = { r, D: {}, cables: [], wire: [], names: { ...(spec.names || {}) }, scope: spec.scope || null, clock: 8 * 3600, stops: 0, seed };
  const L2 = (d) => ['switch', 'ap', 'cloud'].includes(d.kind);
  for (const [id, d] of Object.entries(spec.devices)) {
    const nics = (d.nics || []).map((n) => ({ state: 'up', dhcp: false, macMode: 'permanent', ...n, ip: n.ip || null, perm: n.mac }));
    W.D[id] = { id, kind: d.kind, name: d.name || id, os: d.os || 'linux', nics, gw: d.gw || null, dns: d.dns || null, services: (d.services || []).map((s) => ({ bind: '0.0.0.0', on: true, tls: false, login: 'own', limit: true, old: false, ...s })), fw: { on: false, def: 'deny', rules: [], ...(d.fw || {}) }, neigh: new Map(), leases: new Map(Object.entries(d.leases || {})), dhcpd: d.dhcpd || null, forwards: (d.forwards || []).map((f) => ({ ...f })), zones: { ...(d.zones || {}) }, wifi: d.wifi ? d.wifi.map((w) => ({ ...w })) : null, journal: [...(d.journal || [])], nat: [], power: d.power !== false, note: d.note, x: d.x, y: d.y, pic: d.pic, w: d.w, factory: d.factory, made: d.made, table: new Map(), upstream: d.upstream || null, hostfile: { ...(d.hostfile || {}) } };
  }
  W.cables = (spec.cables || []).map(([a, b, vlan]) => ({ a, b, vlan: vlan || 1, on: true }));
  const tick = (ms = 0.4) => { W.clock += ms / 1000; };
  const note = (e) => { tick(); const x = { t: W.clock, ...e }; W.wire.push(x); if (W.wire.length > 600) W.wire.splice(0, 200); return x; };
  W.note = note;
  /** All machines that hear a frame of this one: walk along the cables through switches, as long as the VLAN fits. Returns Map(id → path). */
  W.reach = (id, vlan) => {
    const from = W.D[id], seen = new Map([[id, [id]]]), out = new Map(), q = [[id, vlan]]; if (!from?.power) return out;
    while (q.length) { const [x, v] = q.shift(); for (const c of W.cables) { if (!c.on || (c.a !== x && c.b !== x)) continue; const y = c.a === x ? c.b : c.a; if (seen.has(y) || !W.D[y]?.power) continue; if (c.vlan !== 'all' && v !== 'all' && c.vlan !== v) continue; seen.set(y, [...seen.get(x), y]); if (L2(W.D[y])) q.push([y, v]); else out.set(y, seen.get(y)); } }
    return out;
  };
  const vlanOf = (d, nic) => nic.vlan || (W.cables.find((c) => c.on && (c.a === d.id || c.b === d.id) && c.vlan !== 'all')?.vlan ?? 1);
  const nicOn = (d, vlan) => d.nics.filter((n) => n.state === 'up' && (d.nics.length === 1 || vlanOf(d, n) === vlan));
  W.vlanOf = vlanOf;
  W.nicFor = (d, dst) => { const up = d.nics.filter((n) => n.state === 'up' && n.ip); return up.find((n) => inNet(dst, n.ip)) || (d.gw && up.find((n) => inNet(d.gw, n.ip))) || null; };
  const owner = (ip, d, nic) => { const v = vlanOf(d, nic), hits = []; for (const [id, path] of W.reach(d.id, v)) for (const n of nicOn(W.D[id], v)) if ((n.ip && n.ip.split('/')[0] === ip) || n.more?.some((x) => x.split('/')[0] === ip)) hits.push({ d: W.D[id], nic: n, path }); return hits; };
  /** Who has this address? Asks everybody in the same network and remembers the answer. */
  W.ask = (d, nic, ip) => {
    const old = d.neigh.get(ip); if (old && old.state !== 'FAILED') { const o = owner(ip, d, nic).find((h) => h.nic.mac === old.mac); if (o) { old.state = 'REACHABLE'; return o; } d.neigh.delete(ip); }
    const heard = W.reach(d.id, vlanOf(d, nic)), hits = owner(ip, d, nic);
    note({ kind: 'arp', from: d.id, to: '*', paths: [...heard.values()], text: `ARP, Request who-has ${ip} tell ${nic.ip.split('/')[0]}`, seen: [d.id, ...heard.keys()], dev: nic.name });
    if (!hits.length) { d.neigh.set(ip, { mac: null, dev: nic.name, state: 'FAILED' }); return null; }
    const o = hits[0]; note({ kind: 'arp', from: o.d.id, to: d.id, paths: [[...o.path].reverse()], text: `ARP, Reply ${ip} is-at ${o.nic.mac}`, seen: [d.id, o.d.id] });
    d.neigh.set(ip, { mac: o.nic.mac, dev: nic.name, state: 'REACHABLE' }); o.d.neigh.set(nic.ip.split('/')[0], { mac: nic.mac, dev: o.nic.name, state: 'STALE' });
    for (const id of o.path) { const s = W.D[id]; if (s.kind === 'switch') { s.table.set(nic.mac, o.path[o.path.indexOf(id) - 1]); s.table.set(o.nic.mac, o.path[o.path.indexOf(id) + 1]); } }
    if (hits.length > 1) o.clash = hits.map((h) => h.d.id); return o;
  };
  const zone = (d, nic) => nic.zone || nic.name, has = (d, ip) => d.nics.some((n) => n.ip?.split('/')[0] === ip || n.more?.some((x) => x.split('/')[0] === ip));
  const allowed = (d, src, port) => { if (!d.fw.on) return true; for (const x of d.fw.rules) if ((x.port == null || x.port === port) && (!x.from || (x.from.includes('/') ? inNet(src, x.from) : x.from === src))) return x.act === 'allow'; return d.fw.def === 'allow'; };
  W.allowed = allowed;
  /** One question and its answer. p: { dst, proto: icmp | tcp | udp, port, ttl, text }. Returns { ok, why, hops, at, service }. */
  W.send = (id, p) => {
    let d = W.D[id], ttl = p.ttl || 64, dst = p.dst, port = p.port, first = null, hops = [], src = null, via = null; const label = p.proto === 'icmp' ? 'ICMP echo request' : `${p.proto.toUpperCase()} ${p.text || 'SYN'}`;
    if (has(d, dst) || dst.startsWith('127.')) { if (p.proto !== 'tcp') return { ok: true, hops: [], at: id, self: true }; const s = d.services.find((x) => x.on && x.port === port); return s ? { ok: true, hops: [], at: id, self: true, service: s } : { ok: false, why: 'refused', hops: [], at: id }; }
    for (let guard = 0; guard < 12; guard++) {
      const nic = W.nicFor(d, dst); if (!nic) return { ok: false, why: hops.length ? 'nohost' : 'unreachable', hops, at: d.id };
      const me = nic.ip.split('/')[0]; if (!src) { src = me; first = me; }
      const next = inNet(dst, nic.ip) ? dst : d.gw, o = W.ask(d, nic, next); if (!o) return { ok: false, why: 'nohost', hops, at: d.id, next };
      if (d.kind === 'router' && zone(d, nic) === 'wan' && !d.nics.some((n) => n.ip?.split('/')[0] === src)) { const t = 40000 + d.nat.length + Math.floor(W.r() * 9); d.nat.push({ t, src, dst, port }); via = src; src = me; }
      note({ kind: p.proto, from: d.id, to: o.d.id, paths: [o.path], text: `IP ${src} > ${dst}${port ? `.${port}` : ''}: ${label}`, seen: [d.id, o.d.id], plain: p.plain || null, port });
      d = o.d; const mine = has(d, dst);
      if (!mine || d.kind === 'router') {
        const inZone = zone(d, o.nic);
        if (mine && d.kind === 'router') {
          if (p.proto === 'icmp') { hops.push(dst); if (inZone === 'wan' && d.zones.pingWan === false) return { ok: false, why: 'timeout', hops, at: d.id }; return answer(d, dst); }
          const f = d.forwards.find((x) => x.port === port && inZone === 'wan'); if (f) { note({ kind: 'nat', from: d.id, to: d.id, paths: [], text: `forward ${port} → ${f.to}:${f.tport || port}`, seen: [d.id] }); dst = f.to; port = f.tport || port; if (--ttl <= 0) return { ok: false, why: 'ttl', hops, at: d.id, by: o.nic.ip.split('/')[0] }; continue; }
          const s = d.services.find((x) => x.on && x.port === port && (inZone !== 'wan' || x.wan)); if (s) return answer(d, dst, s); return { ok: false, why: inZone === 'wan' ? 'timeout' : 'refused', hops, at: d.id };
        }
        if (d.kind !== 'router') return { ok: false, why: 'nohost', hops, at: d.id };
        hops.push(o.nic.ip.split('/')[0]); if (--ttl <= 0) return { ok: false, why: 'ttl', hops, at: d.id, by: o.nic.ip.split('/')[0] };
        const out = W.nicFor(d, dst); if (!out) return { ok: false, why: 'nohost', hops, at: d.id }; const oz = zone(d, out);
        if (inZone === 'wan' && oz !== 'wan' && !d.forwards.some((f) => f.to === dst) && !d.open) return { ok: false, why: 'timeout', hops, at: d.id, fw: true };
        if (inZone !== 'wan' && oz !== 'wan' && inZone !== oz && d.zones[`${inZone}>${oz}`] === 'deny') { note({ kind: 'drop', from: d.id, to: d.id, paths: [], text: `drop ${src} > ${dst}: ${inZone} → ${oz}`, seen: [d.id] }); return { ok: false, why: 'timeout', hops, at: d.id, fw: true }; }
        continue;
      }
      hops.push(dst);
      if (p.proto === 'icmp') { if (d.fw.on && d.fw.ping === false) return { ok: false, why: 'timeout', hops, at: d.id, fw: true }; return answer(d, dst); }
      const s = d.services.find((x) => x.on && x.port === port && x.bind !== '127.0.0.1');
      if (!allowed(d, src, port)) { note({ kind: 'drop', from: d.id, to: d.id, paths: [], text: `drop ${src} > ${dst}.${port}`, seen: [d.id] }); return { ok: false, why: 'timeout', hops, at: d.id, fw: true }; }
      if (!s) { note({ kind: 'tcp', from: d.id, to: id, paths: [], text: `IP ${dst}.${port} > ${src}: TCP RST`, seen: [d.id, id] }); return { ok: false, why: 'refused', hops, at: d.id }; }
      return answer(d, dst, s);
    }
    return { ok: false, why: 'ttl', hops, at: d.id };
    function answer(e, ip, s) { note({ kind: p.proto, from: e.id, to: id, paths: [], text: `IP ${ip}${port ? `.${port}` : ''} > ${first}: ${p.proto === 'icmp' ? 'ICMP echo reply' : 'TCP SYN-ACK'}`, seen: [e.id, id] }); return { ok: true, hops, at: e.id, service: s || null, src: first, via }; }
  };
  /** Ask for an address: the server in the same network looks the card up in its book. */
  W.lease = (id, nic) => {
    const d = W.D[id], v = vlanOf(d, nic); nic.ip = null; nic.more = []; d.neigh.clear(); const reach = W.reach(id, v), all = [id, ...reach.keys()];
    note({ kind: 'dhcp', from: id, to: '*', paths: [...reach.values()], text: `DHCP Discover from ${nic.mac}`, seen: all, dev: nic.name });
    for (const sid of reach.keys()) { const s = W.D[sid], pool = s.dhcpd && (s.dhcpd[v] || s.dhcpd.all); if (!pool || !s.power) continue; const [a, b] = pool.range.map(toInt); let ip = s.leases.get(nic.mac); const taken = new Set([...s.leases.values()]); for (const o of Object.values(W.D)) for (const n of o.nics) if (n.ip && o.id !== id) taken.add(n.ip.split('/')[0]); if (ip && (!inNet(ip, pool.net) || [...Object.values(W.D)].some((o) => o.id !== id && o.nics.some((n) => n.ip?.split('/')[0] === ip)))) ip = null;
      if (!ip) for (let x = a; x <= b; x++) if (!taken.has(toIp(x))) { ip = toIp(x); break; } if (!ip) { note({ kind: 'dhcp', from: sid, to: id, paths: [], text: 'DHCP: no free address', seen: [sid] }); return null; }
      s.leases.set(nic.mac, ip); const me = s.nics.find((n) => n.ip && inNet(ip, n.ip))?.ip.split('/')[0] || pool.gw, back = [[...reach.get(sid)].reverse()]; note({ kind: 'dhcp', from: sid, to: id, paths: back, text: `DHCP Offer ${ip} from ${me}`, seen: [sid, id] }); note({ kind: 'dhcp', from: id, to: '*', paths: [reach.get(sid)], text: `DHCP Request ${ip} from ${nic.mac}`, seen: all }); note({ kind: 'dhcp', from: sid, to: id, paths: back, text: `DHCP ACK ${ip} for ${nic.mac}, 12 h, gateway ${pool.gw}`, seen: [sid, id] }); nic.ip = `${ip}/${pool.net.split('/')[1]}`; d.gw = pool.gw; d.dns = pool.dns; return ip; }
    return null;
  };
  W.newMac = (nic, net = 'home') => { nic.mac = nic.macMode === 'random' ? madeMac(W.r) : nic.macMode === 'stable' ? madeMac(rng(hash(`${nic.perm}|${net}`))) : nic.macMode === 'permanent' ? nic.perm : nic.mac; return nic.mac; };
  /** Connect again: a card with a changing address gets a new one, then the lease follows. */
  W.connect = (id, nic, net) => { W.newMac(nic, net); nic.state = 'up'; nic.hand = false; if (nic.dhcp) return W.lease(id, nic); return nic.ip; };
  /** Name → number. The answer comes from the machine that is written down as name server. */
  W.resolve = (id, name) => {
    const d = W.D[id]; if (okIp(name)) return { ip: name, by: null }; if (d.hostfile[name]) return { ip: d.hostfile[name], by: 'hosts' }; if (!d.dns) return { ip: null, why: 'nodns' };
    const q = W.send(id, { dst: d.dns, proto: 'udp', port: 53, text: `A? ${name}.` }); if (!q.ok) return { ip: null, why: 'timeout', by: d.dns };
    const s = Object.values(W.D).find((x) => x.nics.some((n) => n.ip?.split('/')[0] === d.dns)); if (!s || !s.services.some((x) => x.port === 53 && x.on)) return { ip: null, why: 'timeout', by: d.dns };
    const book = { ...W.names, ...(s.book || {}) }, ip = book[name] || null; note({ kind: 'dns', from: s.id, to: id, paths: [], text: ip ? `DNS ${name}. A ${ip}` : `DNS ${name}. NXDomain`, seen: [s.id, id] }); return { ip, by: d.dns, why: ip ? null : 'nxdomain' };
  };
  /** Ask a machine for a page. */
  W.fetch = (id, url) => { const m = /^(https?):\/\/([^/:]+)(?::(\d+))?(\/.*)?$/.exec(url); if (!m) return { ok: false, why: 'url' }; const n = W.resolve(id, m[2]); if (!n.ip) return { ok: false, why: 'name', name: m[2], n }; const port = Number(m[3] || (m[1] === 'https' ? 443 : 80)), a = W.send(id, { dst: n.ip, proto: 'tcp', port, text: m[1] === 'https' ? 'TLS ClientHello' : `GET ${m[4] || '/'}`, plain: m[1] === 'http' ? `GET ${m[4] || '/'} Host: ${m[2]}` : null }); if (!a.ok) return { ok: false, why: a.why, ip: n.ip, port, at: a.at }; if (m[1] === 'https' && !a.service?.tls) return { ok: false, why: 'tls', ip: n.ip, port, at: a.at }; return { ok: true, ip: n.ip, port, at: a.at, service: a.service, tls: m[1] === 'https', to: a.service?.redirect && m[1] === 'http' ? url.replace('http:', 'https:') : null }; };
  W.dev = (ip) => Object.values(W.D).find((d) => has(d, ip)) || null;
  /** The long addresses of a card: one for the house, one that stays, one that changes every day. */
  W.long = (id) => { const n = W.D[id].nics[0], t = (x) => { const q = rng(hash(`${n.perm}|${x}`)); return [0, 1, 2, 3].map(() => Math.floor(4096 + q() * 61439).toString(16)).join(':'); }; return n.state !== 'up' ? [] : [{ ip: `fe80::${t('house')}`, scope: 'link' }, ...(spec.prefix ? [{ ip: `${spec.prefix}:${t('stay')}`, scope: 'global', stay: true }, ...(n.v6temp === false ? [] : [{ ip: `${spec.prefix}:${t(`day ${n.day || 0}`)}`, scope: 'global', temp: true }])] : [])]; };
  W.byLong = (ip) => Object.values(W.D).find((d) => d.nics.length && W.long(d.id).some((x) => x.ip === ip)) || null;
  W.ip = (id, k = 0) => W.D[id].nics[k]?.ip?.split('/')[0] || null;
  W.plug = (a, b, vlan = 1) => { if (a === b || W.cables.some((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a))) return false; W.cables.push({ a, b, vlan, on: true }); return true; };
  /** Whoever has just been plugged in and has no number yet asks for one. */
  W.settle = () => { for (const d of Object.values(W.D)) for (const n of d.nics) if (n.dhcp && !n.ip && n.state === 'up') W.lease(d.id, n); };
  W.unplug = (a, b) => { const i = W.cables.findIndex((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a)); if (i < 0) return false; W.cables.splice(i, 1); return true; };
  if (spec.boot !== false) for (const d of Object.values(W.D)) for (const n of d.nics) if (n.dhcp && !n.ip) W.connect(d.id, n, n.ssid || 'home');
  W.wire.length = 0; for (const d of Object.values(W.D)) d.neigh.clear(); return W;
}
