// Isolated DOM contract test; not a substitute for a real browser viewport check.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
class E {
  constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.handlers={};this.readyState=1;this.currentTime=0}
  append(e){this.children.push(e)}
  replaceChildren(){this.children=[]}
  setAttribute(k,v){this.attrs[k]=v}
  addEventListener(k,fn){this.handlers[k]=fn}
  querySelectorAll(selector){return this.children.flatMap(x=>[...(x.tagName===selector?[x]:[]),...x.querySelectorAll(selector)])}
  pause(){this.paused=true}
  load(){this.handlers.loadedmetadata?.()}
  scrollIntoView(){}
  classList={add(){}};
}
const root=new E('div');
globalThis.document={documentElement:{lang:'ru'},createElement:t=>new E(t),querySelectorAll:()=>[]};
globalThis.fetch=async url=>({ok:true,json:()=>fs.readFile(new URL(url.split('?')[0].split('/').at(-1),import.meta.url),'utf8').then(JSON.parse)});
const {mountFilm,stopFilm}=await import('./film.js');
const data=JSON.parse(await fs.readFile(new URL('./decks.json',import.meta.url),'utf8'));
for(const [key,deck] of Object.entries(data)){
 await mountFilm(root,key);
 const movie=root.querySelectorAll('video')[0];
 assert.ok(movie.src.endsWith(key+'-ru.mp4'));
 assert.equal(movie.querySelectorAll('track')[0].srclang,'ru');
 assert.ok(movie.poster.endsWith(key+'-ru.jpg'));
 let buttons=root.querySelectorAll('button');assert.equal(buttons.length,deck.slides.length);
 let time=0;
 for(const [i,dt] of (deck.timings?.ru??deck.durations).entries()){
  buttons[i].handlers.click();assert.equal(movie.currentTime,time);time+=dt;
 }
 stopFilm(root);assert.ok(movie.paused);
 assert.equal(root.querySelectorAll('li').length,deck.slides.length);
}
document.documentElement.lang='en';
const english=await import('./film.js?en');
for(const [key,deck] of Object.entries(data)){
 await english.mountFilm(root,key);
 const movie=root.querySelectorAll('video')[0];
 assert.ok(movie.src.endsWith(key+'-en.mp4'));
 let time=0;
 for(const [i,dt] of (deck.timings?.en??deck.durations).entries()){
  root.querySelectorAll('button')[i].handlers.click();assert.equal(movie.currentTime,time);time+=dt;
 }
}
document.documentElement.lang='ru';
await Promise.all([mountFilm(root,'charge'),mountFilm(root,'coil')]);
assert.ok(root.querySelectorAll('video')[0].src.endsWith('coil-ru.mp4'));
const {lessons}=await import('../components/lessons.js');
assert.deepEqual(Object.keys(data).filter(k=>k.startsWith('part-')).sort(),lessons.map(l=>'part-'+l[1]).sort());
let spoken=[];
globalThis.speechSynthesis={getVoices:()=>[{lang:'en-US',localService:true},{lang:'ru-RU',localService:true}],speak:u=>spoken.push(u),cancel:()=>{}};
globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
root.isConnected=true;
await mountFilm(root,'part-meter0');
root.querySelectorAll('button').at(-1).handlers.click();
assert.equal(spoken[0].lang,'ru-RU');
spoken[0].onend();
assert.equal(spoken[1].text,data['part-meter0'].slides[1].narration.ru);
await mountFilm(root,'part-meter2');
spoken[1].onend();
assert.equal(spoken.length,2);
assert.equal(root.querySelectorAll('video')[0].currentTime,0);
console.log(Object.keys(data).length,'films,',lessons.length,'component routes, switching and device speech passed');
