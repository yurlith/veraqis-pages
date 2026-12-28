// One worked example, a new case and an executable rule for each existing lab.
export function course(T){
 return [
 ['ledger',T('Кому принадлежит билет?','Who owns the ticket?'),
 T('Запись хранит факт, а состояние отвечает на вопрос «что верно сейчас?». После передачи от Ани к Лене владельцем стала Лена. Старое фото билета осталось у Ани.','A record describes an event. State tells us what is true now. After Anya transfers her ticket to Lena, Lena owns it. Anya still has the photo.'),
 T('Лена передала билет Максу. Чьё имя покажет проверка?','Lena transfers the ticket to Max. Whose name does the check show?'),T('Макс','Max'),T('Посмотри на получателя последней принятой передачи.','Look at the recipient of the last accepted transfer.'),
 'owner(previous, recipient)','recipient',[[['A','B'],'B'],[['B','C'],'C'],[['C','A'],'A']],
 T('Функция получает старого владельца previous и получателя recipient уже принятой передачи. После return напиши имя переменной, которую надо вернуть.','The function receives the previous owner and the recipient of an accepted transfer. Write the name of the variable to return after return.')],
 ['address',T('Кто может сделать запись?','Who can write?'),
 T('Адрес указывает на аккаунт. Подпись связывает запрос с ключом. Право на действие проверяется отдельно. Если владелец A, даже правильно подписанный запрос от B не передаёт билет.','An address identifies an account. A signature links a request to a key. Permission is separate. If A owns the ticket, even a valid signature from B cannot transfer it.'),
 T('Владелец B. Кто вправе передать билет по нашему правилу — A или B?','B is the owner. Under our rule, who can transfer it, A or B?'),'B',T('Отправитель должен совпасть с владельцем.','The sender must match the owner.'),
 'allowed(owner, sender)','owner === sender',[[['A','B'],false],[['B','B'],true],[['A','A'],true]],
 T('Подпись уже проверена. Сравни два адреса. Оператор === означает точное равенство и даёт true или false.','The signature has been checked. Compare two addresses. The === operator means strict equality and returns true or false.')],
 ['payment',T('Запрос или результат?','Request or result?'),
 T('Пользователь нажал «Купить». В очереди запрос ещё может не пройти. Из четырёх заявок две исполнены, одна ждёт и одна отклонена. Счётчик успешных операций равен двум.','A click on Buy sends a request. A queued request may still fail. Of four requests, two succeeded, one waits and one failed. The success count is two.'),
 T('Отправлено 8 запросов. 3 ждут, 1 отклонён. Сколько успешно исполнено?','Eight requests were sent. Three are pending and one failed. How many succeeded?'),'4',T('Вычти обе группы из общего числа.','Subtract both groups from the total.'),
 'success(total, pending, failed)','total - pending - failed',[[[8,3,1],4],[[1,1,0],0],[[9,0,2],7]],
 T('Вычти pending и failed из total. Знак минус работает как в обычной арифметике. Исполнение и окончательность различаются.','Subtract pending and failed from total. Minus works like ordinary arithmetic. Execution and finality are separate.')],
 ['blocks',T('Как заметить подмену?','How do we notice an edit?'),
 T('Хеш — короткий отпечаток данных. У блока № 20 отпечаток K7. Поле parent в блоке № 21 должно содержать K7. Одинаковый номер страницы ещё ничего не говорит о её содержимом.','A hash is a fingerprint of data. Block 20 has fingerprint K7. The parent field of block 21 must contain K7. Matching page numbers alone tell us nothing about contents.'),
 T('У блока 58 условный хеш M9. Что ожидаешь в parent блока 59?','Block 58 has illustrative hash M9. What should the parent of block 59 contain?'),'M9',T('Скопируй отпечаток, а не номер.','Use the fingerprint, not the number.'),
 'linked(hash, parent)','hash === parent',[[['M9','M9'],true],[['M9','58'],false],[['K7','M9'],false]],
 T('Сравни hash предыдущего блока с полем parent следующего. Это проверка одной связи, а не всей сети.','Compare the earlier hash with the next parent. This checks one link only.')],
 ['validators',T('Кто согласует результат?','Who agrees on the result?'),
 T('Узлы проверяют правила. В этой учебной сети для принятия блока нужны три подписи из четырёх. Две подписи не подходят. У других сетей правила могут отличаться.','Nodes check the rules. This teaching network needs three of four signatures to accept a block. Two are insufficient. Other networks can use different rules.'),
 T('Один узел отключён, остальные подписали. Сколько подписей получили?','One node is offline and the rest signed. How many signatures are there?'),'3',T('Вычти один из четырёх.','Subtract one from four.'),
 'quorum(count, needed)','count >= needed',[[[3,3],true],[[2,3],false],[[4,3],true],[[2,2],true]],
 T('Порог needed включён. Оператор >= означает «больше или равно».','The threshold needed is inclusive. The operator >= means greater than or equal.')],
 ['finality',T('Когда выдать товар?','When should we deliver?'),
 T('Включённую запись иногда вытесняет другая версия истории. Глубина — сколько блоков от операции до вершины включительно. Блок 10 при вершине 12 имеет глубину 3. Это не гарантия окончательности.','A different history can replace a recorded operation. Depth counts blocks from inclusion through the tip. Block 10 at tip 12 has depth 3. Depth alone does not guarantee finality.'),
 T('Операция в блоке 80. Вершина 84. Найди глубину.','The operation is in block 80. The tip is 84. Find the depth.'),'5',T('Перечисли номера от 80 до 84, включая оба края.','Count from 80 to 84 including both ends.'),
 'depth(tip, block)','tip - block + 1',[[[84,80],5],[[9,9],1],[[20,18],3]],
 T('Оба номера проверены. Вычти block из tip и прибавь единицу за сам блок.','Both heights are valid. Subtract block from tip and add one for the block itself.')],
 ['fees',T('Кто оплачивает запись?','Who pays for a record?'),
 T('Свой токен приложению нужен не всегда. Даже без него публичная сеть может брать плату. Если отправили 8 единиц и комиссия 2 в той же валюте, отправитель потратил 10.','An app does not always need its own token. A public network may still charge fees. Sending 8 units with a fee of 2 in the same currency costs the sender 10.'),
 T('Списано 19. Получатель получил 16. Найди комиссию в этих единицах.','The sender spent 19. The recipient received 16. Find the fee in these units.'),'3',T('Вычти сумму получателя из списания.','Subtract what arrived from what left.'),
 'fee(debit, received)','debit - received',[[[19,16],3],[[6,5],1],[[7,7],0]],
 T('В учебном примере обе величины — небольшие целые числа. Для больших сумм в минимальных единицах используй BigInt.','Both inputs here are small integers. Use BigInt for large amounts in base units.')],
 ['rpc',T('Как приложение читает сеть?','How does an app read a network?'),
 T('RPC — способ задать узлу вопрос из программы. Узел может вернуть число в системе с основанием 16. После 9 идут A, B, C, D, E, F. Поэтому 0x10 означает 16, а 0x11 означает 17.','RPC lets a program ask a node a question. Numbers can arrive in base 16, with A through F following 9. So 0x10 means 16 and 0x11 means 17.'),
 T('Узел вернул 0x12. Запиши значение обычным числом.','The node returned 0x12. Write it in decimal.'),'18',T('Одна шестнадцатка и ещё две единицы.','One group of sixteen plus two units.'),
 'decimal(hex)','BigInt(hex).toString()',[[['0x12'],'18'],[['0x0'],'0'],[['0x20000000000001'],'9007199254740993']],
 T('BigInt(hex) читает целое без округления. Метод .toString() вернёт его десятичную запись строкой.','BigInt(hex) reads the integer exactly. The .toString() method returns its decimal representation as text.')],
 ['escrow',T('Когда разрешить выплату?','When is release allowed?'),
 T('Смарт-контракт исполняет правила программы. В примере заказчик вносит 10 единиц. Пока он не подтвердил приёмку, исполнитель не может забрать их. Повторное получение запрещено.','A smart contract executes programmed rules. Here the client deposits 10 units. The worker cannot withdraw before approval and cannot collect twice.'),
 T('Заказ приняли, выплату уже получили. Сколько раз ещё можно получить её?','The job was approved and paid. How many further withdrawals are allowed?'),'0',T('Выплата по этому заказу однократная.','This order pays out only once.'),
 'release(approved, paid)','approved && !paid',[[[true,false],true],[[false,false],false],[[true,true],false],[[false,true],false]],
 T('Нужны оба условия. && означает «и», !paid означает «ещё не выплачено». Депозит уже внесён.','Both conditions must hold. && means and, !paid means not paid yet. The deposit is in place.')],
 ['document',T('Как проверить документ?','How do we check a document?'),
 T('Хеш вычисляют по байтам. Отметка помогает сравнить версию с исходной. Она не доказывает правдивость текста. Сам документ оставляем вне публичной сети.','A hash is computed from bytes. A recorded hash helps compare a version with the original. It does not prove a claim is true. Keep the document off the public chain.'),
 T('Исходный отпечаток T8. У копии A он T9, у B он T8. Какую копию выбрать — A или B?','The original has fingerprint T8. A has T9, B has T8. Which matches, A or B?'),'B',T('Сверь каждый символ с исходным образцом.','Match every character against the reference.'),
 'matches(saved, current)','saved !== "" && saved === current',[[['T8','T8'],true],[['T8','T9'],false],[['',''],false]],
 T('Пустая строка означает отсутствие отметки. Сначала проверь saved !== "", затем сравни обе строки.','An empty string means no record. Check saved !== "" first, then compare the strings.')],
 ['networks',T('В какой сети искать?','Which network should we use?'),
 T('У сети есть свой номер, chain ID. У Ethereum Mainnet он 1, у Base — 8453. Одинаковый адрес в двух сетях не означает одинаковый баланс. Мосту нужны отдельные проверки доставки.','A network has a chain ID. Ethereum Mainnet uses 1 and Base uses 8453. An identical address does not imply identical balances. A bridge requires separate delivery checks.'),
 T('Заказ оформлен в Base. Какой chain ID ожидает приложение?','The order specifies Base. Which chain ID should the app expect?'),'8453',T('Найди номер Base в примере.','Look up Base in the example.'),
 'rightNetwork(expected, actual)','expected === actual',[[[8453,1],false],[[1,1],true],[[8453,8453],true]],
 T('Сравни идентификаторы до обработки данных. Здесь на входе два числа.','Compare identifiers before processing data. Both inputs are numbers here.')],
 ['mission',T('Собери проверку заказа','Build an order check'),
 T('Нужны правильная сеть, успешная операция, совпадение получателя и точная сумма. Для боевого сервиса нужны также проверка актива, окончательность и защита от повторного зачёта.','Check network, success, recipient and exact amount. Production services also need asset checks, finality and duplicate prevention.'),
 T('Из 6 квитанций две из другой сети, ещё одна с ошибкой. Остальные подходят. Сколько осталось?','Of six receipts, two use the wrong chain and a third failed. All others match. How many remain?'),'3',T('Убери две неверные сети и одну ошибку.','Remove two wrong-chain receipts and one failure.'),
 'accept(networkOK, success, recipientOK, amount, due)','networkOK && success && recipientOK && amount === due',[[[true,true,true,5,5],true],[[false,true,true,5,5],false],[[true,false,true,5,5],false],[[true,true,false,5,5],false],[[true,true,true,4,5],false]],
 T('Соедини три логических признака и сравнение amount с due оператором &&. Затем проверь приложение на отказах.','Join the three flags and the comparison of amount with due using &&. Test the app with failures too.')]
 ].map(([slug,title,example,question,answer,hint,signature,solution,cases,guide],i)=>({slug,title,example,question,answer,hint,signature,solution,cases,guide,i}))
}

// Additional exercises use fresh inputs and show the reasoning after each attempt.
export function variation(n,T,round){
 const a=2+(round*7+n*3)%17,b=1+(round*3+n)%5,c=a+b;
 const names=['A','B','C','D'],x=names[round%4],y=names[(round+1)%4],z=names[(round+2)%4];
 switch(n){
  case 1:return [T('Билет перешёл от '+x+' к '+y+'. Запрос от '+y+' к '+z+' отклонён. У кого билет?','The ticket moved from '+x+' to '+y+'. The request from '+y+' to '+z+' failed. Who owns it?'),y,T('Отклонённая передача не меняет владельца.','A rejected transfer does not change ownership.')];
  case 2:return [T('Адрес '+x+' передал предмет адресу '+y+'. Чья подпись нужна для следующей передачи владельцем?',x+' transferred an item to '+y+'. Whose signature is needed for the next owner transfer?'),y,T('Право перешло к получателю.','The recipient now owns the item.')];
  case 3:return [T('В очереди '+a+', исполнено '+b+', отказов 2. Сколько всего запросов?',a+' pending, '+b+' successful, 2 failed. How many total requests?'),c+2,a+' + '+b+' + 2'];
  case 4:return [T('Отпечаток блока '+a+' равен '+x+c+'. Что записать в parent блока '+(a+1)+'?','Block '+a+' has fingerprint '+x+c+'. What is the parent field for block '+(a+1)+'?'),x+c,T('Нужен отпечаток предыдущего блока.','Use the previous fingerprint.')];
  case 5:return [T('Правило требует '+c+' подписей. Есть '+a+'. Сколько ещё нужно?','The rule needs '+c+' signatures. You have '+a+'. How many more?'),b,c+' − '+a];
  case 6:return [T('Блок '+a+' имеет глубину '+b+'. Какой номер у вершины?','Block '+a+' has depth '+b+'. What is the tip height?'),c-1,a+' + '+b+' − 1'];
  case 7:return [T('Перевод '+a+', комиссия '+b+' в той же валюте. Сколько спишут?','Transfer '+a+' with a fee of '+b+' in the same currency. Total debit?'),c,a+' + '+b];
  case 8:return [T('Запиши в десятичной системе ','Convert to decimal ')+ '0x'+(16*b+a%10).toString(16),16*b+a%10,b+' × 16 + '+a%10];
  case 9:return [T('Зарезервировано '+c+'. В задаче разрешены частичные выплаты. Исполнителю выдали '+a+'. Сколько ещё в резерве?',c+' reserved. This example allows partial payments. The worker collected '+a+'. How much remains?'),b,c+' − '+a];
  case 10:return [T('Отметка '+x+a+'. Копии A, B и C по порядку — ','Recorded '+x+a+'. Copies A, B and C in order are ')+[0,1,2].map(k=>k===round%3?x+a:x+(c+k)).join(', ')+T('. Выбери букву.','. Pick a letter.'),names[round%3],T('Ищи полное совпадение.','Find the exact match.')];
  case 11:return [T('Сеть A содержит '+a+' записей, сеть B — '+b+'. Без моста добавили запись в A. Сколько в B?','Chain A has '+a+' records and B has '+b+'. An entry is added to A with no bridge. How many are on B?'),b,T('Журналы независимы.','The ledgers are independent.')];
  case 12:return [T('Заказ требует ровно '+a+' единиц. Квитанции A, B и C показывают ','The order needs exactly '+a+' units. Receipts A, B and C show ')+[0,1,2].map(k=>k===round%3?a:c+k).join(', ')+T('. Остальные поля верны. Выбери букву.','. Other fields match. Pick a letter.'),names[round%3],T('Сравни точную сумму.','Check the exact amount.')];
 }
}
