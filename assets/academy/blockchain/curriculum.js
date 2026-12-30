// One worked example, a new case and an executable rule for each existing lab.
export function course(T){
 return [
 ['ledger',T('Кому принадлежит билет?','Who owns the ticket?'),
 T('Запись говорит, что произошло. А состояние — что верно прямо сейчас. Аня передала билет Лене, и теперь владелец — Лена. Старое фото у Ани при этом осталось.','A record describes an event. State tells us what is true now. After Anya transfers her ticket to Lena, Lena owns it. Anya still has the photo.'),
 T('Лена передала билет Максу. Чьё имя покажет проверка?','Lena transfers the ticket to Max. Whose name does the check show?'),T('Макс','Max'),T('Посмотри, кому билет передали последним.','Look at the recipient of the last accepted transfer.'),
 'owner(previous, recipient)','recipient',[[['A','B'],'B'],[['B','C'],'C'],[['C','A'],'A']],
 T('Функция получает прежнего владельца previous и того, кому передали билет, recipient. Напиши после return, кого из них вернуть.','The function receives the previous owner and the recipient of an accepted transfer. Write the name of the variable to return after return.')],
 ['address',T('Кто может сделать запись?','Who can write?'),
 T('Адрес говорит, чей это счёт. Подпись — каким ключом заверили просьбу. А есть ли право, проверяют отдельно. Если билет принадлежит A, даже верно подписанная просьба от B его не передаст.','An address identifies an account. A signature links a request to a key. Permission is separate. If A owns the ticket, even a valid signature from B cannot transfer it.'),
 T('Билет у B. Кто по нашему правилу может его передать — A или B?','B is the owner. Under our rule, who can transfer it, A or B?'),'B',T('Просить должен сам владелец.','The sender must match the owner.'),
 'allowed(owner, sender)','owner === sender',[[['A','B'],false],[['B','B'],true],[['A','A'],true]],
 T('Подпись уже проверили. Осталось сравнить два адреса. Знак === значит «в точности равно» и даёт true или false.','The signature has been checked. Compare two addresses. The === operator means strict equality and returns true or false.')],
 ['payment',T('Запрос или результат?','Request or result?'),
 T('Кто-то нажал «Купить». Пока просьба стоит в очереди, она ещё может не пройти. Из четырёх две выполнены, одна ждёт, одной отказали. Значит, успешных две.','A click on Buy sends a request. A queued request may still fail. Of four requests, two succeeded, one waits and one failed. The success count is two.'),
 T('Отправили 8 просьб. 3 ждут, 1 отказ. Сколько выполнено?','Eight requests were sent. Three are pending and one failed. How many succeeded?'),'4',T('Вычти и те, и другие.','Subtract both groups from the total.'),
 'success(total, pending, failed)','total - pending - failed',[[[8,3,1],4],[[1,1,0],0],[[9,0,2],7]],
 T('Вычти pending и failed из total. Минус работает как в обычной арифметике. И помни: «выполнено» и «окончательно» — не одно и то же.','Subtract pending and failed from total. Minus works like ordinary arithmetic. Execution and finality are separate.')],
 ['blocks',T('Как заметить подмену?','How do we notice an edit?'),
 T('Хеш — это короткий отпечаток данных. У блока № 20 отпечаток K7. Значит, в блоке № 21 в поле parent должно стоять K7. По одному номеру страницы не узнать, что на ней написано.','A hash is a fingerprint of data. Block 20 has fingerprint K7. The parent field of block 21 must contain K7. Matching page numbers alone tell us nothing about contents.'),
 T('У блока 58 хеш M9. Что должно стоять в parent у блока 59?','Block 58 has illustrative hash M9. What should the parent of block 59 contain?'),'M9',T('Скопируй отпечаток, а не номер.','Use the fingerprint, not the number.'),
 'linked(hash, parent)','hash === parent',[[['M9','M9'],true],[['M9','58'],false],[['K7','M9'],false]],
 T('Сравни hash предыдущего блока с полем parent следующего. Так проверяют одно звено, а не всю цепь.','Compare the earlier hash with the next parent. This checks one link only.')],
 ['validators',T('Кто решает, что верно?','Who agrees on the result?'),
 T('Узлы следят за правилами. В этой учебной сети блок принимают, когда под ним три подписи из четырёх. Двух мало. В других сетях правила могут быть другими.','Nodes check the rules. This teaching network needs three of four signatures to accept a block. Two are insufficient. Other networks can use different rules.'),
 T('Один узел молчит, остальные подписали. Сколько подписей?','One node is offline and the rest signed. How many signatures are there?'),'3',T('Вычти один из четырёх.','Subtract one from four.'),
 'quorum(count, needed)','count >= needed',[[[3,3],true],[[2,3],false],[[4,3],true],[[2,2],true]],
 T('Ровно needed тоже годится. Знак >= значит «больше или равно».','The threshold needed is inclusive. The operator >= means greater than or equal.')],
 ['finality',T('Когда выдать товар?','When should we deliver?'),
 T('Бывает, что запись вытесняет другая версия истории. Глубина — сколько блоков накопилось, считая её собственный. Если запись в блоке 10, а последний блок 12, глубина 3. Но это ещё не обещание, что она окончательная.','A different history can replace a recorded operation. Depth counts blocks from inclusion through the tip. Block 10 at tip 12 has depth 3. Depth alone does not guarantee finality.'),
 T('Операция в блоке 80, последний блок 84. Какая глубина?','The operation is in block 80. The tip is 84. Find the depth.'),'5',T('Посчитай номера от 80 до 84, вместе с обоими краями.','Count from 80 to 84 including both ends.'),
 'depth(tip, block)','tip - block + 1',[[[84,80],5],[[9,9],1],[[20,18],3]],
 T('Вычти block из tip и прибавь единицу за сам блок.','Both heights are valid. Subtract block from tip and add one for the block itself.')],
 ['fees',T('Кто платит за запись?','Who pays for a record?'),
 T('Свой токен приложению нужен не всегда. Но сама сеть берёт плату и без него. Отправили 8, комиссия 2 — значит, отправитель потратил 10.','An app does not always need its own token. A public network may still charge fees. Sending 8 units with a fee of 2 in the same currency costs the sender 10.'),
 T('Списали 19, получатель увидел 16. Какая комиссия?','The sender spent 19. The recipient received 16. Find the fee in these units.'),'3',T('Вычти из списанного то, что дошло.','Subtract what arrived from what left.'),
 'fee(debit, received)','debit - received',[[[19,16],3],[[6,5],1],[[7,7],0]],
 T('Здесь оба числа маленькие. Для настоящих сумм в мелких долях нужен BigInt.','Both inputs here are small integers. Use BigInt for large amounts in base units.')],
 ['rpc',T('Как приложение читает сеть?','How does an app read a network?'),
 T('RPC — это вопрос узлу из программы. Числа он часто пишет по-своему: после 9 идут A, B, C, D, E, F. Поэтому 0x10 — это 16, а 0x11 — это 17.','RPC lets a program ask a node a question. Numbers can arrive in base 16, with A through F following 9. So 0x10 means 16 and 0x11 means 17.'),
 T('Узел ответил 0x12. Какое это обычное число?','The node returned 0x12. Write it in decimal.'),'18',T('Одна шестнадцатка и ещё две единицы.','One group of sixteen plus two units.'),
 'decimal(hex)','BigInt(hex).toString()',[[['0x12'],'18'],[['0x0'],'0'],[['0x20000000000001'],'9007199254740993']],
 T('BigInt(hex) читает целое число и ничего не округляет. А .toString() запишет его обычными цифрами.','BigInt(hex) reads the integer exactly. The .toString() method returns its decimal representation as text.')],
 ['escrow',T('Когда разрешить выплату?','When is release allowed?'),
 T('Смарт-контракт — программа, которая следит за уговором. Заказчик внёс 10 монет. Пока он не принял работу, исполнитель их не заберёт. А второй раз не заберёт никто.','A smart contract executes programmed rules. Here the client deposits 10 units. The worker cannot withdraw before approval and cannot collect twice.'),
 T('Заказ приняли, деньги уже выплатили. Сколько раз их можно получить ещё?','The job was approved and paid. How many further withdrawals are allowed?'),'0',T('За один заказ платят один раз.','This order pays out only once.'),
 'release(approved, paid)','approved && !paid',[[[true,false],true],[[false,false],false],[[true,true],false],[[false,true],false]],
 T('Нужны оба условия сразу. && — это «и», а !paid — «ещё не заплатили». Деньги уже внесены.','Both conditions must hold. && means and, !paid means not paid yet. The deposit is in place.')],
 ['document',T('Как проверить документ?','How do we check a document?'),
 T('Отпечаток считают по байтам. По отметке видно, та ли это версия. Правда ли написана в документе, она не скажет. А сам документ в открытую сеть не кладут.','A hash is computed from bytes. A recorded hash helps compare a version with the original. It does not prove a claim is true. Keep the document off the public chain.'),
 T('У оригинала отпечаток T8. У копии A — T9, у копии B — T8. Какая настоящая, A или B?','The original has fingerprint T8. A has T9, B has T8. Which matches, A or B?'),'B',T('Сверь знак за знаком.','Match every character against the reference.'),
 'matches(saved, current)','saved !== "" && saved === current',[[['T8','T8'],true],[['T8','T9'],false],[['',''],false]],
 T('Пустая строка значит, что отметки нет. Сначала проверь saved !== "", потом сравни обе строки.','An empty string means no record. Check saved !== "" first, then compare the strings.')],
 ['networks',T('В какой сети искать?','Which network should we use?'),
 T('У каждой сети свой номер, chain ID. У Ethereum это 1, у Base — 8453. Один и тот же адрес в двух сетях — это два разных остатка. А если монеты перевозит мост, доставку проверяют отдельно.','A network has a chain ID. Ethereum Mainnet uses 1 and Base uses 8453. An identical address does not imply identical balances. A bridge requires separate delivery checks.'),
 T('Заказ оформили в Base. Какой chain ID ждёт приложение?','The order specifies Base. Which chain ID should the app expect?'),'8453',T('Найди номер Base в примере.','Look up Base in the example.'),
 'rightNetwork(expected, actual)','expected === actual',[[[8453,1],false],[[1,1],true],[[8453,8453],true]],
 T('Сначала сравни номера сетей и только потом смотри на остальное. На входе два числа.','Compare identifiers before processing data. Both inputs are numbers here.')],
 ['mission',T('Собери проверку заказа','Build an order check'),
 T('Нужно, чтобы совпало всё: сеть, результат, получатель и сумма. В настоящем сервисе проверяют ещё, та ли это монета, окончательна ли запись и не засчитали ли её уже.','Check network, success, recipient and exact amount. Production services also need asset checks, finality and duplicate prevention.'),
 T('Квитанций 6. Две из другой сети, одна с ошибкой, остальные годятся. Сколько их?','Of six receipts, two use the wrong chain and a third failed. All others match. How many remain?'),'3',T('Убери две неверные сети и одну ошибку.','Remove two wrong-chain receipts and one failure.'),
 'accept(networkOK, success, recipientOK, amount, due)','networkOK && success && recipientOK && amount === due',[[[true,true,true,5,5],true],[[false,true,true,5,5],false],[[true,false,true,5,5],false],[[true,true,false,5,5],false],[[true,true,true,4,5],false]],
 T('Соедини через && три готовых признака и сравнение amount с due. А потом проверь, умеет ли приложение отказывать.','Join the three flags and the comparison of amount with due using &&. Test the app with failures too.')]
 ].map(([slug,title,example,question,answer,hint,signature,solution,cases,guide],i)=>({slug,title,example,question,answer,hint,signature,solution,cases,guide,i}))
}

// Additional exercises use fresh inputs and show the reasoning after each attempt.
export function variation(n,T,round){
 const a=2+(round*7+n*3)%17,b=1+(round*3+n)%5,c=a+b;
 const names=['A','B','C','D'],x=names[round%4],y=names[(round+1)%4],z=names[(round+2)%4];
 switch(n){
  case 1:return [T('Билет перешёл от '+x+' к '+y+'. Запрос от '+y+' к '+z+' отклонён. У кого билет?','The ticket moved from '+x+' to '+y+'. The request from '+y+' to '+z+' failed. Who owns it?'),y,T('Если передачу отклонили, владелец прежний.','A rejected transfer does not change ownership.')];
  case 2:return [T('Адрес '+x+' передал предмет адресу '+y+'. Чья подпись нужна для следующей передачи владельцем?',x+' transferred an item to '+y+'. Whose signature is needed for the next owner transfer?'),y,T('Теперь право у того, кому передали.','The recipient now owns the item.')];
  case 3:return [T('В очереди '+a+', исполнено '+b+', отказов 2. Сколько всего запросов?',a+' pending, '+b+' successful, 2 failed. How many total requests?'),c+2,a+' + '+b+' + 2'];
  case 4:return [T('Отпечаток блока '+a+' равен '+x+c+'. Что записать в parent блока '+(a+1)+'?','Block '+a+' has fingerprint '+x+c+'. What is the parent field for block '+(a+1)+'?'),x+c,T('Нужен отпечаток предыдущего блока.','Use the previous fingerprint.')];
  case 5:return [T('Правило требует '+c+' подписей. Есть '+a+'. Сколько ещё нужно?','The rule needs '+c+' signatures. You have '+a+'. How many more?'),b,c+' − '+a];
  case 6:return [T('Блок '+a+' имеет глубину '+b+'. Какой номер у вершины?','Block '+a+' has depth '+b+'. What is the tip height?'),c-1,a+' + '+b+' − 1'];
  case 7:return [T('Перевод '+a+', комиссия '+b+' в той же валюте. Сколько спишут?','Transfer '+a+' with a fee of '+b+' in the same currency. Total debit?'),c,a+' + '+b];
  case 8:return [T('Запиши в десятичной системе ','Convert to decimal ')+ '0x'+(16*b+a%10).toString(16),16*b+a%10,b+' × 16 + '+a%10];
  case 9:return [T('Зарезервировано '+c+'. В задаче разрешены частичные выплаты. Исполнителю выдали '+a+'. Сколько ещё в резерве?',c+' reserved. This example allows partial payments. The worker collected '+a+'. How much remains?'),b,c+' − '+a];
  case 10:return [T('Отметка '+x+a+'. Копии A, B и C по порядку — ','Recorded '+x+a+'. Copies A, B and C in order are ')+[0,1,2].map(k=>k===round%3?x+a:x+(c+k)).join(', ')+T('. Выбери букву.','. Pick a letter.'),names[round%3],T('Ищи полное совпадение.','Find the exact match.')];
  case 11:return [T('Сеть A содержит '+a+' записей, сеть B — '+b+'. Без моста добавили запись в A. Сколько в B?','Chain A has '+a+' records and B has '+b+'. An entry is added to A with no bridge. How many are on B?'),b,T('Журналы независимы.','The ledgers are independent.')];
  case 12:return [T('Заказ требует ровно '+a+' единиц. Квитанции A, B и C показывают ','The order needs exactly '+a+' units. Receipts A, B and C show ')+[0,1,2].map(k=>k===round%3?a:c+k).join(', ')+T('. Всё остальное сходится. Выбери букву.','. Other fields match. Pick a letter.'),names[round%3],T('Сравни точную сумму.','Check the exact amount.')];
 }
}
