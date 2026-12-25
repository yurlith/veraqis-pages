// Single candidate, bounded decoding, no path extraction. ZIP metadata locates
// bytes only. Only a separately supplied digest of the whole file permits export.
export const limit = 32 * 1024 * 1024;
export async function hash(data) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('');
}

function entries(bytes, format) {
  function need(ok) {
    if (!ok) throw Error('Expected an unencrypted Office ZIP with intact headers and directory.');
  }
  need(bytes.length >= 22 && bytes.length <= limit);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  let end = bytes.length - 22;
  const min = Math.max(0, end - 65535);
  while (end >= min && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
  need(end >= min && !u32(end+4));
  const count = u16(end+10), start = u32(end+16);
  need(count <= 4096 && count === u16(end+8) && start + u32(end+12) === end);
  const parts = new Map(), ids = new Set(), spans = [];
  const decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  let p = start;
  for (let i=0; i<count; i++) {
    need(p+46 <= end && u32(p) === 0x02014b50 && !u16(p+34));
    const flags=u16(p+8), method=u16(p+10), size=u32(p+20), nameLen=u16(p+28), h=u32(p+42);
    const next=p+46+nameLen+u16(p+30)+u16(p+32);
    need(next<=end && nameLen>0 && nameLen<=1024 && !(flags & ~0x80e) &&
      (method===0 || method===8) && h+30<=start && u32(h)===0x04034b50 &&
      flags===u16(h+6) && method===u16(h+8) && nameLen===u16(h+26));
    const first=h+30+nameLen+u16(h+28);
    need(first+size<=start);
    const name=decoder.decode(bytes.subarray(p+46,p+46+nameLen));
    need(!ids.has(name.toLowerCase()) && !name.includes('\0') &&
      name === decoder.decode(bytes.subarray(h+30,h+30+nameLen)));
    ids.add(name.toLowerCase());
    spans.push([h,first+size]);
    parts.set(name,{first,size,method,crc:u32(p+16),plain:u32(p+24)});
    p=next;
  }
  spans.sort((a,b)=>a[0]-b[0]);
  need(p===end && spans.every(([h],i)=>!i || h>=spans[i-1][1]));
  need(parts.has('[Content_Types].xml') && parts.has('_rels/.rels') &&
    parts.has(({docx:'word/document.xml',xlsx:'xl/workbook.xml',pptx:'ppt/presentation.xml'})[format]));
  return parts;
}

const table=Uint32Array.from({length:256},(_,i)=>{
  for(let k=0;k<8;k++) i=(i>>>1)^((i&1)?0xedb88320:0);
  return i;
});

// Do not replace a healthy member merely because another encoder produced
// different compressed bytes. CRC is a filter, never an export condition.
async function intact(raw, entry, budget) {
  let size=0, crc=-1;
  function feed(chunk) {
    size+=chunk.length;
    budget.left-=chunk.length;
    if(budget.left<0) throw Error('Decoded data exceeded the 64 MiB inspection limit.');
    for(const v of chunk) crc=(crc>>>8)^table[(crc^v)&255];
  }
  if(entry.method===0) feed(raw);
  else {
    const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    try {
      while(true) {
        let item;
        try { item=await reader.read(); } catch { return false; }
        if(item.done) break;
        feed(item.value);
      }
    } finally { await reader.cancel().catch(()=>{}); }
  }
  return size===entry.plain && ((~crc)>>>0)===entry.crc;
}

export async function restore(input, earlier, expected, format) {
  if (!/^[a-f0-9]{64}$/i.test(expected)) throw Error('Enter the original 64-digit SHA-256.');
  const target=entries(input,format), donor=entries(earlier,format);
  const out=new Uint8Array(input), budget={left:64*1024*1024};
  for (const [name,a] of target) {
    const b=donor.get(name);
    if (b && a.method===b.method && a.size===b.size && a.plain===b.plain && a.crc===b.crc)
    {
      const raw=input.subarray(a.first,a.first+a.size);
      const previous=earlier.subarray(b.first,b.first+b.size);
      if (raw.some((v,i)=>v!==previous[i]) && !(await intact(raw,a,budget)))
        out.set(previous,a.first);
    }
  }
  return await hash(out) === expected.toLowerCase() ? out : null;
}
