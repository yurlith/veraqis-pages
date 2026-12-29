// Incremental sync for the public site, which ships without the full sitemap generator.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const date=process.argv[2];
assert(/^\d{4}-\d\d-\d\d$/.test(date),'Pass the content change date YYYY-MM-DD');
const path=new URL('../sitemap.xml',import.meta.url);
let xml=fs.readFileSync(path,'utf8');
for(const lang of ['ru/',''])for(const lesson of ['','electricity/','voltage/','resistance/','power/','ohms-law/','magnetic-field/','schematics/','ohm-practice/','components/']){
 const rel='academy/'+lang+'current-to-qubit/'+lesson,url='https://veraqis.tech/'+rel;
 const page=fs.readFileSync(new URL('../'+rel+'index.html',import.meta.url),'utf8');
 assert(page.includes('rel="canonical" href="'+url+'"')&&!/noindex/i.test(page),rel);
 const entry='  <url><loc>'+url+'</loc><lastmod>'+date+'</lastmod></url>';
 const old=xml.split('\n').filter(line=>line.includes('<loc>'+url+'</loc>'));
 assert(old.length<=1,'duplicate '+rel);
 xml=old.length?xml.replace(old[0],entry):xml.replace('</urlset>',entry+'\n</urlset>')
}
fs.writeFileSync(path,xml)
