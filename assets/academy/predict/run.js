import {ids,simulate,shots} from './model.js';
import {lessons} from './lessons.js';
const ru=document.documentElement.lang==='ru',L=(a,b)=>ru?a:b,home=ru?'/academy/ru/':'/academy/',$=id=>document.getElementById(id);
const diff=v=>Math.abs(v)<1e-10?'0':Math.abs(v)<.0001?v.toExponential(1):fmt(+v.toFixed(4));
const pages=lessons(L),key='vq.prediction.1',fmt=n=>Number(n.toPrecision(5)).toLocaleString(ru?'ru':'en',{maximumSignificantDigits:5});
let i,row,link,calibration,history=[];
try{history=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(history))history=[]}catch{}
function record(){
 const solved=new Set(history.filter(r=>r.ok).map(r=>r.id));
 $('count').textContent=solved.size+' / 13';
 $('steps').innerHTML=pages.map(([t],n)=>'<a href="#'+ids[n]+'" aria-current="'+(n===i?'step':'false')+'">'+(solved.has(ids[n])?'✓ ':n+1+'. ')+t+'</a>').join('');
 $('log').replaceChildren();
 for(const r of history.filter(r=>r.id===ids[i]).slice(0,8)){
  const p=document.createElement('p');
  p.textContent=describe(r)+' · '+fmt(r.guess)+' → '+fmt(r.value)+' '+row[2]+' · Δ '+diff(r.delta)+(r.n?' · '+r.matches+'/'+r.n:'');
  $('log').append(p);
 }
 $('download').disabled=!history.length;
}
function describe(r){return row[5][r.link]+' · '+r.values.map((v,j)=>row[6][j][0]+' = '+v).join(' · ')}
function clean(){
 $('feedback').textContent='';$('answer').value='';$('meters').replaceChildren();
 $('plot').innerHTML='<span>'+L('Запусти опыт, и здесь появится результат','Run to display the result')+'</span>';
}
function connect(k){
 link=k;clean();
 [...$('ports').children].forEach((b,j)=>b.setAttribute('aria-pressed',k===j));
 $('cable').setAttribute('d',k===null?'':k?'M0 46 C50 46 50 70 100 70':'M0 46 C50 46 50 22 100 22');
 $('pin').textContent=k===null?'?':row[5][k];
}
function page(){
 i=Math.max(0,ids.indexOf(location.hash.slice(1)));row=pages[i];
 calibration=null;$('cal').hidden=i!==12;$('calResult').textContent='';
 $('map').open=false;$('math').open=false;
 $('section').textContent=(i+1)+' / 13 · '+(i<4?L('Электроника','Electronics'):i<8?L('Компьютер','Computer'):L('Квантовая лаборатория','Quantum lab'));
 $('title').textContent=row[0];$('explain').textContent=row[3];$('circuit').textContent=row[4];$('question').textContent=row[7]+' ('+row[2]+')';
 $('formula').textContent=row[8];$('ports').replaceChildren();
 row[5].forEach((name,j)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>connect(j);$('ports').append(b)});
 $('params').innerHTML=row[6].map(([name,list])=>'<label>'+name+'<select>'+list.map(n=>'<option>'+n+'</option>').join('')+'</select></label>').join('');
 $('sample').hidden=![8,10,11,12].includes(i);$('size').value=100;
 $('more').href=home+row[1];$('back').href=i?'#'+ids[i-1]:home+'current-to-qubit/';
 $('next').href=i===12?home+'qc-lab/':'#'+ids[i+1];$('next').textContent=(i===12?L('Квантовая лаборатория','Quantum lab'):pages[i+1][0])+' →';
 document.querySelector('.vactions a[hreflang]').hash=ids[i];connect(null);record();
}
function plot(r){
 if(r.rows){
  $('plot').innerHTML=r.rows.map(([op,v])=>'<div class="trace"><span>'+op+'</span><b>'+fmt(v)+'</b></div>').join('');return;
 }
 const max=Math.max(Math.ceil(Math.max(...r.points)),1),Y=v=>148-v/max*112;
 let d='';
 r.points.forEach((v,n)=>{const x=38+3.16*n;d+=n?(r.bits?' H'+x+' V'+Y(v):' L'+x+' '+Y(v)):'M38 '+Y(v)});
 const x=38+316*r.at/r.axis;
 $('plot').innerHTML='<svg viewBox="0 0 390 186" role="img" aria-label="'+row[0]+'"><path class="axes" d="M38 36H354 M38 92H354 M38 36V148H354"/><path class="wave" d="'+d+'"/><path class="cursor" d="M'+x+' 30V148"/><circle cx="'+x+'" cy="'+Y(r.value)+'" r="5"/><text x="36" y="21">'+fmt(max)+' '+row[2]+'</text><text x="28" y="171">0</text><text text-anchor="end" x="354" y="171">'+fmt(r.axis)+' '+row[10]+'</text></svg>';
}
function add(label,value){
 const card=document.createElement('div'),b=document.createElement('strong');
 b.textContent=value;card.append(label,b);$('meters').append(card);
}
$('check').onsubmit=e=>{
 e.preventDefault();
 if(i===12&&!calibration){$('feedback').textContent=L('Сначала запусти калибровку.','Run the calibration first.');return}
 const raw=$('answer').value.trim().replace(',','.').replace('−','-'),guess=Number(raw);
 if(link===null){$('feedback').textContent=L('Сначала выбери, к какому из двух контактов подключиться.','Select a terminal on the bench.');return}
 if(!/^(?:\d+\.?\d*|\.\d+)$/.test(raw)||!Number.isFinite(guess)||guess>1e6||row[2]==='%'&&guess>100){
  $('feedback').textContent=L('Введи число не меньше нуля в тех единицах, которые указаны в вопросе.','Enter a nonnegative number in the indicated units.');return;
 }
 const values=[...$('params').querySelectorAll('select')].map(el=>+el.value);
 const [x,y,z]=values,id=ids[i],r=simulate(id,x,y,z,link),delta=guess-r.value;
 const n=$('sample').hidden?0:+$('size').value;
 const entry={id,link,values,guess,value:r.value,delta,n,calibration,matches:n?shots(r.value,n):null,ok:Math.abs(delta)<=(i===12?3:i>=4&&i<=6?0:.005000001)};
 const previous=history.find(h=>h.id===id);
 history.unshift(entry);history.length=Math.min(200,history.length);
 try{localStorage.setItem(key,JSON.stringify(history))}catch{}
 plot(r);$('meters').replaceChildren();add(L('Прогноз','Prediction'),fmt(guess));add(L('Модель','Model'),fmt(r.value));add('Δ',diff(delta));
 if(n){add(L('Совпадения','Matches'),entry.matches+'/'+n);add(L('Частота','Frequency'),fmt(100*entry.matches/n)+'%');add('σ · %',fmt(Math.sqrt(r.value*(100-r.value)/n)))}
 const text=[entry.ok?L('Прогноз совпал с моделью.','Prediction matches the model.'):L('Прогноз не совпал с моделью. Проверь формулу и попробуй ещё раз.','Check the formula and try again.'),row[9]];
 if(n)text.push(L('σ показывает, на сколько процентных пунктов частота обычно отклоняется от вероятности. Мы проверяем твой прогноз вероятности, а не случайный результат серии.','σ is the expected spread in percentage points. Grading uses the model probability, independent of the sample.'));
 if(previous){
  const changes=values.filter((v,j)=>v!==previous.values[j]).length+Number(previous.link!==link)+Number(previous.n!==n);
  text.push(changes>1?L('Изменилось сразу несколько условий. Чтобы увидеть, что на что влияет, меняй их по одному.','Several settings changed. Vary one at a time.'):L('На сколько изменился результат модели с прошлого запуска: ','Model change since the last run: ')+diff(r.value-previous.value)+' '+row[2]);
 }
 $('feedback').textContent=text.join(' ');record();
};
$('calibrate-btn').onclick=()=>{
 clean();
 const n=+$('size').value, hits=shots(100*Math.sin(.9*Math.PI/4)**2,n);
 const gain=4*Math.asin(Math.sqrt(hits/n))/Math.PI;
 calibration={n,hits,gain};
 $('calResult').textContent=L('Пробная серия','Calibration')+' · M = 15 · 10 ns · '+hits+'/'+n+' · g ≈ '+fmt(gain);
};
$('params').onchange=clean;$('size').onchange=()=>{clean();calibration=null;$('calResult').textContent=''};$('reset').onclick=page;
$('download').onclick=()=>{
 const lines=history.map(r=>[r.id,r.link+1,...[0,1,2].map(j=>r.values[j]??''),r.guess,r.value,r.delta,r.n,r.matches,r.ok,r.calibration?.n,r.calibration?.hits,r.calibration?.gain].join(','));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['experiment,connection,x,y,z,predicted,model,error,shots,matches,correct,calibration_n,calibration_hits,gain_estimate\n'+lines.join('\n')],{type:'text/csv'}));a.download='veraqis-experiments.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
window.addEventListener('hashchange',()=>{page();$('section').scrollIntoView()});page();
