// Each row specifies a transition. The exported project uses the exact same table.
export function projects(T){
 const p=(id,name,problem,object,architecture,why,roles,actions,states,steps,advice,related)=>({id,name,problem,object,architecture,why,roles,actions,states,steps,advice,related});
 return [
 p('ticket',T('Билеты','Tickets'),T('Один театр управляет кассой и входом. У двух людей один снимок. Пропусти только текущего владельца и только один раз.','One theatre runs the box office and gate. Two people have the same screenshot. Admit the current owner only once.'),T('Билет №17','Ticket 17'),0,
 T('Один театр ведёт кассу и контролирует вход. Ему достаточно базы с атомарной отметкой прохода. Общая сеть полезна, если независимые площадки хотят сверять перепродажи.','One theatre operates the box office and gate. A database with atomic redemption suffices. A shared ledger may help independent venues check resales.'),
 T(['Аня','Лена','Контролёр'],['Anya','Lena','Gate']),T(['Передать Лене','Принять билет Лены'],['Transfer to Lena','Redeem Lena’s ticket']),T(['У Ани','У Лены','Использован'],['Anya owns it','Lena owns it','Used']),[[0,0,0,1],[1,2,1,2]],
 T('Приложение моделирует предъявление Леной. В рабочей системе контролёр должен проверить её право и защититься от повторного сканирования.','This models Lena presenting a ticket. In production verify ownership at the gate and prevent duplicate scans.'),2),
 p('game',T('Игра','Game'),T('Две независимые игры хотят открыто сверять владельца меча без общего оператора. Разреши передать его другому игроку, затем использовать для улучшения.','Two independent games want a public record of sword ownership without a shared operator. Transfer it to a second player and consume it in an upgrade.'),T('Меч тумана','Mist sword'),2,
 T('Здесь независимые игры читают открытый реестр и не хотят общего оператора. Можно использовать NFT без выпуска своей монеты. Обе игры всё равно должны поддержать предмет.','Independent games want public ownership records without one operator. An NFT can work without a game currency. Both games still have to recognise the item.'),
 T(['Игра','Игрок A','Игрок B'],['Game','Player A','Player B']),T(['Выдать A','Передать B','Улучшить'],['Award to A','Transfer to B','Upgrade']),T(['Не выдан','У игрока A','У игрока B','Потрачен'],['Unissued','Held by A','Held by B','Consumed']),[[0,0,0,1],[1,1,1,2],[2,2,2,3]],
 T('ERC-721 подходит для уникального меча, ERC-1155 — для разных видов предметов с количеством. Координаты и кадры игры оставь на сервере.','ERC-721 suits a unique sword. ERC-1155 can represent item types with quantities. Keep positions and frames on the game server.'),1),
 p('stock',T('Склад','Inventory'),T('Завод, перевозчик и склад хотят сверять передачу груза, не раскрывая данные публике.','Factory, carrier and warehouse need a private handover record.'),T('Партия 28','Batch 28'),1,
 T('Все три организации известны, общей доверенной базы нет. Подходит закрытый реестр с правами участников. Своя валюта не требуется.','All three organisations are known and do not share a trusted database. A permissioned ledger can work without a currency.'),
 T(['Завод','Перевозчик','Склад'],['Factory','Carrier','Warehouse']),T(['Отгрузить','Взять груз','Подтвердить приёмку'],['Dispatch','Collect','Accept delivery']),T(['На заводе','Готов к выдаче','В пути','Принят'],['At factory','Ready','In transit','Received']),[[0,0,0,1],[1,1,1,2],[2,2,2,3]],
 T('Идентификатор партии связывает записи. Вес и состояние груза проверяют люди или датчики. Сеть не видит коробку.','A batch ID connects records. People or sensors measure weight and condition. A ledger cannot see the box.'),0),
 p('deal',T('Оплата заказа','Escrow'),T('Заказчик резервирует оплату. Исполнитель получает её один раз после приёмки.','A buyer reserves payment. The seller can collect it once after approval.'),T('Заказ 54','Order 54'),2,
 T('Стороны хотят публично проверяемые правила без общего посредника. Контракт удерживает актив. Заранее нужны сроки, возврат и порядок спора.','The parties want public rules without a common intermediary. A contract holds the asset. Plan deadlines, refunds and disputes in advance.'),
 T(['Заказчик','Исполнитель'],['Client','Worker']),T(['Внести','Сдать работу','Принять','Получить'],['Deposit','Submit','Approve','Withdraw']),T(['Создан','Средства в резерве','На проверке','Одобрен','Выплачен'],['Created','Funded','In review','Approved','Paid']),[[0,0,0,1],[1,1,1,2],[2,0,2,3],[3,1,3,4]],
 T('Здесь нет денег. В уроке 12 выполни настоящий учебный контракт с 10 VQT и проверь отказ в досрочной выплате.','No funds here. Run the local contract for 10 VQT in lesson 12 and check the early withdrawal refusal.'),2),
 p('certificate',T('Документы','Documents'),T('Университет выдаёт диплом. Работодателю нужен открытый способ проверить, не отозван ли он.','A university issues a diploma. Employers need a public way to check revocation.'),T('Диплом 09','Diploma 09'),2,
 T('Для открытого реестра нескольких издателей без общего оператора можно выбрать публичную сеть. Сам диплом и персональные сведения остаются вне сети.','A public ledger can serve independent issuers without a central operator. Keep the diploma and personal details off chain.'),
 T(['Университет','Выпускник','Работодатель'],['University','Graduate','Employer']),T(['Выдать','Предъявить','Отозвать'],['Issue','Present','Revoke']),T(['Черновик','Действителен','Предъявлен','Отозван'],['Draft','Valid','Presented','Revoked']),[[0,0,0,1],[1,1,1,2],[2,0,2,3],[1,0,2,3]],
 T('Подтверждение отпечатка не заменяет проверку издателя. Проверь и последующую отмену. Не вводи реальные данные.','A matching digest does not identify an issuer. Check for subsequent revocation too. Use fictional data only.'),0),
 p('points',T('Баллы магазина','Loyalty points'),T('Магазин начисляет баллы за заказ. Запрети повторную выдачу и повторное списание одного купона.','A shop awards points per order. Prevent duplicate awards and repeated redemption.'),T('Купон 10 баллов','10 point voucher'),0,
 T('Один магазин управляет программой. Хватит базы данных и уникального номера заказа. Баллы не обязательно превращать в торгуемый токен.','A single shop controls the scheme. Use a database and a unique order ID. Points need not become tradable tokens.'),
 T(['Касса','Покупатель'],['Cashier','Buyer']),T(['Начислить','Применить купон'],['Award','Redeem']),T(['Новый заказ','Начислено','Купон погашен'],['New order','Awarded','Redeemed']),[[0,0,0,1],[1,1,1,2]],
 T('Здесь один купон на заказ. Для взаимозаменяемых единиц в публичной сети изучи ERC-20 и преобразование минимальных единиц.','This example uses one voucher per order. For fungible public units explore ERC-20 and base units.'),1)
 ];
}

export function transition(rules,state,actor,action){
 const rule=rules.find(([from,who,what])=>from===state && who===actor && what===action);
 return rule?rule[3]:null;
}

// Reused in the downloadable project, without a dependency on the course UI.
export function application(root,p,ru,onChange){
 const T=(r,e)=>ru?r:e;
 function add(tag,value,parent=root){
  const el=document.createElement(tag);el.textContent=value??'';parent.append(el);return el;
 }
 add('h3',p.object);
 add('p',T('Локальная модель. Роли выбираются вручную. Нет реальных платежей и проверки личности.','Local model. Roles are chosen manually. No real payments or authentication.'));
 const state=add('strong');state.className='bp-state';
 const pick=(label,items)=>{
  const wrap=add('label',label+' '),select=add('select','',wrap);
  items.forEach((name,i)=>add('option',name,select).value=i);
  return select;
 };
 const actor=pick(T('Роль','Role'),p.roles),action=pick(T('Действие','Action'),p.actions);
 const run=add('button',T('Выполнить','Run')),reset=add('button',T('Сначала','Restart'));
 const note=add('p');note.setAttribute('role','status');
 const history=add('ol'),log=[];
 let current=0,rejected=false;
 const update=()=>{
  state.textContent=p.states[current];
  onChange?.({log:log.slice(),complete:current===p.states.length-1,rejected});
 };
 run.onclick=()=>{
  const who=+actor.value,what=+action.value;
  const next=transition(p.steps,current,who,what);
  if(next===null){
   rejected=true;
   const available=p.steps.filter(row=>row[0]===current);
   note.textContent=T('Отклонено. Запись не изменилась. ','Rejected. The record did not change. ')+
    (!available.length?T('Процесс уже завершён.','The process is complete.'):
      available.some(row=>row[2]===what)?T('У роли нет права на это действие.','This role lacks permission.'):T('Сначала выполни предыдущий шаг.','Check the order of operations.'));
  }else{
   log.push({from:current,actor:who,action:what,to:next});
   add('li',p.roles[who]+' · '+p.actions[what]+' → '+p.states[next],history);
   current=next;note.textContent=T('Принято.','Accepted.');
  }
  update();
 };
 reset.onclick=()=>{log.length=0;current=0;rejected=false;history.replaceChildren();note.textContent='';update()};
 update();
}
export function standalone(project,ru){
 const config=JSON.stringify(project).replaceAll('<','\\u003c');
 return '<!doctype html><html lang="'+(ru?'ru':'en')+'"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; script-src &apos;unsafe-inline&apos;; style-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;"><title>VERAQIS Lab</title><style>body{margin:6vh auto;padding:20px;max-width:650px;color:#211845;font:18px/1.6 system-ui;background:#f4f1ff;overflow-wrap:anywhere}button,select{border-radius:12px;border:1px solid #c7bedf;padding:12px;margin:6px 4px;font:inherit;background:white;max-width:100%}button:first-of-type{background:#5731c3;color:white}label,strong{display:block;margin:12px 0}strong{color:#4d219c;font-size:24px}</style><main></main><script>'+transition+'\n'+application+'\napplication(document.querySelector("main"),'+config+','+ru+');<\/script></html>';
}
