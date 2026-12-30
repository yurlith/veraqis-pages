// Fictional readings for local practice. The numbers are classroom rules, not production limits.
// Each topic has two fundamentals, two calculations and two evidence exercises.
const bank={
 address:[
 ['С чем нужно сравнить имя в сертификате?|What is the certificate name checked against?','С именем нужного сервера|Expected server name','С числом запросов|Request count','С балансом счёта|Account balance','Так ты узнаёшь, к тому ли серверу подключился.|Identify the server at the other end.'],
 ['Мы подключались к shop.test, а в сертификате стоит mail.test. Что делать?|Expected shop.test, got mail.test. What now?','Остановить передачу данных|Stop the transfer','Продолжить: канал же зашифрован|Accept because it is encrypted','Изменить имя заказа|Rename the order','Шифрование не поможет, если на другом конце чужой сервер.|Encryption does not fix a name mismatch.'],
 ['Всего было соединений: {s}. Имя совпало в {a} из них. Сколько соединений не прошло проверку?|Of {s} connections, {a} names matched. How many failed?', 'sub'],
 ['Групп клиентов: {a}. В каждой группе клиентов с ошибкой в настройках: {b}. Ни один клиент не входит в две группы сразу. Сколько клиентов нужно проверить?|Each of {a} disjoint groups has {b} misconfigured clients. How many clients need review?', 'mul'],
 ['Что должно быть верно, прежде чем снова передавать данные? Выбери два ответа.|Which two checks must pass before resuming data transfer?','Имя в сертификате то, которое нужно|The expected host name matches','Цепочке сертификатов можно доверять|The certificate chain is trusted','Сайт быстро отвечает|The site responds quickly','У страницы знакомый логотип|The page has a familiar logo','По внешнему виду и скорости нельзя понять, чей это сервер.|Appearance and speed do not establish identity.'],
 ['Отметь соединения, которые можно разрешить: имя db.test, цепочка доверенная, срок не истёк.|Allow only db.test connections with a trusted chain and valid dates.','Имя · доверие · срок|Name · trust · validity','db.test · ✓ · ✓','db.test · ✓ · ×','mail.test · ✓ · ✓','db.test · × · ✓','В каждой строке проверь все три признака.|Check all three properties of every row.']
 ],
 networks:[
 ['Гость видит закрытые события. Что нарушено?|A guest sees private events. What is affected?','Конфиденциальность|Confidentiality','Скорость выпуска блоков|Block speed','Точность часов|Clock accuracy','Закрытые сведения увидел посторонний.|An unauthorised reader has seen private information.'],
 ['Как сделать, чтобы журнал видели только сотрудники?|How do you restrict a log to staff?','Проверять права на сервере|Check permissions on the server','Убрать кнопку|Hide the button','Изменить цвет панели|Change the panel colour','Кому отдать данные, решает сервер. Спрятанная кнопка никого не остановит.|The server decides whether to release data.'],
 ['В журнале записано сеансов: {s}. Из них с разрешением: {a}. Сколько сеансов прошло без разрешения?|Of {s} sessions, {a} were authorised. How many lacked permission?', 'sub'],
 ['Журнал отправлял гостю записи {b} мин. Записей в минуту: {a}. Сколько всего записей ушло гостю, считая повторы?|A guest received {a} entries per minute for {b} minutes. Count all deliveries including repeats.', 'mul'],
 ['Доступ гостям закрыли. Что сделать дальше? Выбери два действия.|After restricting access, choose two checks.','Проверить, что гостя больше не пускает|Check that guest access is denied','Выяснить, что гость уже успел увидеть|Review past disclosures','Удалить историю событий|Delete event history','Считать, что старые копии исчезли сами|Assume earlier copies were recalled','Если закрыть доступ, данные, которые гость уже получил, назад не вернутся.|Blocking future access cannot recall earlier data.'],
 ['Отметь все нарушения. Гость и стажёр не должны видеть события. Диспетчер должен увидеть ровно 12.|Select every violation. Guests and trainees must see no events. Operators must see exactly 12.','Роль · сколько событий видит|Role · events','Гость · 3|Guest · 3','Стажёр · 0|Trainee · 0','Диспетчер · 0|Operator · 0','Диспетчер · 12|Operator · 12','Ищи и лишний доступ, и ошибочный запрет.|Check for excess access and unintended denial.']
 ],
 blocks:[
 ['У трёх узлов последние блоки — 130, 125 и 130. Какой узел отстал?|Node heights are 130, 125, 130. Which is behind?','B · 125','A · 130','C · 130','Сравнивай номера последних блоков в один и тот же момент.|Compare heights at the same observation time.'],
 ['У двух узлов одинаковый номер последнего блока. Что сравнить, чтобы убедиться, что и сам блок тот же?|Two nodes have equal height. What should you compare next?','Хеши блоков|Block hashes','Размер экрана|Screen sizes','Имена операторов|Operator names','Под одним и тем же номером могут оказаться разные блоки.|Different blocks can occupy the same height.'],
 ['Исправный узел дошёл до блока {s}, а наш — до блока {a}. На сколько блоков отстал наш узел?|Reference height is {s}, copy height is {a}. How many blocks behind?', 'sub'],
 ['Узел отстал от сети. Разрыв в блоках: {p}. За минуту он сокращается на {b}. Через сколько минут узел догонит сеть?|A node is {p} blocks behind and closes the gap by {b} blocks per minute. How many minutes until caught up?', 'div'],
 ['По каким признакам видно, что узел снова работает? Выбери два.|Which two readings support node recovery?','Хеши блоков с одинаковым номером совпадают|Matching hashes at equal height','Узел обрабатывает новые блоки|New blocks are being processed','Окно приложения открыто|Application window is open','Старые журналы удалены|Old logs were deleted','Важно, чтобы данные совпадали и новые блоки продолжали обрабатываться.|Look for consistent data and ongoing progress.'],
 ['Правильный блок — номер 208 с хешем K7. Отметь все копии, где блок такой же и следующий блок уже принят.|Reference block 208 has fingerprint K7. Select every matching copy that also accepted the next block.','Номер · хеш · следующий принят|Height · hash · next','208 · K7 · ✓','208 · K8 · ✓','207 · K7 · ✓','208 · K7 · ×','Одинакового номера мало, хеш тоже должен совпасть. Хеши здесь условные.|Height alone is insufficient. Fingerprints are illustrative.']
 ],
 rpc:[
 ['Зачем приложению DNS?|Why does an app need DNS?','Найти адрес по имени|Resolve a name to an address','Подписывать перевод|Sign a transfer','Изменять баланс|Change a balance','DNS работает как адресная книга: по имени находит адрес.|DNS works like an address book.'],
 ['Ты ждёшь ответа о платеже, но он не пришёл вовремя. Что известно о самом платеже?|A request timed out. What is known about payment?','Пока неизвестно, прошёл ли он|Outcome is unknown','Деньги точно списали дважды|Definitely charged twice','Платёж отменён|Payment cancelled','Время ожидания истекло только у тебя. О самом платеже это ничего не говорит.|Only the observer’s waiting period expired.'],
 ['Лимит {a} мс. Ответ занял {s} мс. На сколько миллисекунд превышен лимит?|Limit {a} ms. Response {s} ms. How many ms over the limit?', 'sub'],
 ['Всего было запросов: {p}. Их разбили на группы по {b}. Сколько получилось групп?|There were {p} requests in complete groups of {b}. How many groups?', 'div'],
 ['Платёж отправлен, но ответ не пришёл. Выбери два безопасных действия.|After a payment timeout choose two safe actions.','Проверить, находит ли DNS адрес сервера|Check name resolution','Найти квитанцию этого платежа по номеру|Look up the original receipt by ID','Сразу создать второй платёж|Immediately create a second payment','Сообщить, что перевод прошёл|Report success immediately','Доступен ли сервер и прошёл ли платёж — это два разных вопроса.|Connectivity and payment status need separate checks.'],
 ['Правильный адрес — R. Отметь все ответы, где адрес верный, а время не больше 80 мс.|Select every response matching address R in at most 80 ms.','Адрес · время, мс|Address · time, ms','R · 80','Q · 14','R · 32','R · 81','Ровно 80 мс подходит. А быстрый ответ с другим адресом не годится.|Exactly 80 is allowed. A fast reply with another address fails.']
 ],
 payment:[
 ['Перевод отправлен, и тут один узел Geth отключился. Что стало с переводом?|One Geth node crashed. What happened to the transfer?','Неизвестно, нужно проверить квитанцию|Check the receipt','Он точно отменён|Definitely cancelled','У него сменился получатель|Recipient changed','Сбой одного узла сам по себе не меняет запись в блокчейне.|A monitor crash does not automatically change a record.'],
 ['Как не заплатить случайно второй раз?|How can you avoid an accidental duplicate charge?','Проверить первый платёж по его номеру|Check the original transaction ID','Снова отправить ту же сумму|Send the amount again','Очистить экран|Clear the display','Сначала узнай, чем закончился первый платёж.|Establish the outcome of the original payment first.'],
 ['Заказов в очереди: {s}. Квитанции уже проверили у {a} из них. У скольких заказов осталось проверить?|Of {s} orders, {a} receipts have been checked. How many remain?', 'sub'],
 ['За {b} мин узел перезапускался много раз, всего перезапусков: {p}. Сколько это в среднем за минуту?|There were {p} restarts in {b} minutes. What is the average per minute?', 'div'],
 ['Заказ оплатили обычным переводом монет. Номер транзакции совпал, и выполнилась она успешно. Какие ещё два поля нужно сверить с заказом?|The ID matches and execution succeeded. Which two fields should match a plain coin transfer order?','Адрес получателя|Recipient address','Сумма в тех же единицах|Amount in agreed units','Цвет кошелька|Wallet colour','Число открытых вкладок|Open tab count','Успешным мог быть перевод на другую сумму или другому получателю.|A successful transfer may have a different amount or recipient.'],
 ['Найди запись, которая подходит к заказу №42: получатель A, сумма 5, выполнено успешно. Статус 1 означает успех.|Find order #42 with successful execution, recipient A and amount 5. Status 1 means success.','№ · статус · получатель · сумма|ID · status · address · amount','42 · 1 · A · 5','42 · 1 · B · 5','42 · 0 · A · 5','43 · 1 · A · 5','Сверяй все поля, в том числе номер.|Check every field, including the original transaction ID.']
 ],
 validators:[
 ['Все три наблюдателя отвечают, но новых блоков нет. Что проверить?|All three monitors respond but blocks stop advancing. What should you check?','Статус сети у операторов|Network status with operators','Цвет кнопки|Button colour','Баланс случайного адреса|A random account balance','Наблюдатели показывают, что проблема есть, но не объясняют, откуда она взялась.|Multiple monitors warrant investigation but do not establish cause.'],
 ['Номер последнего блока записали дважды. В какой паре видно, что появились новые блоки?|Which pair shows height advancing?','70 → 73','70 → 70','70 → 69','Второе число должно быть больше первого.|The second number must exceed the first.'],
 ['Номер последнего блока вырос с {a} до {s}. Сколько новых блоков добавилось?|Height went from {a} to {s}. How many new blocks were added?', 'sub'],
 ['Узлы-наблюдатели стоят на нескольких площадках. Площадок: {b}. Наблюдателей на каждой: {a}. Сколько наблюдателей всего?|The exercise has {b} sites with {a} monitors each. How many monitors in total?', 'mul'],
 ['Сеть ожила после общего сбоя. Что сделать, прежде чем снова подтверждать платежи? Выбери два ответа.|Before resuming confirmations after a shared stall, choose two checks.','Убедиться, что новые блоки видят все наблюдатели|Consistent progress across observers','Проверить платежи, которые ждали во время сбоя|State of pending transactions','Считать все старые заказы оплаченными|Mark all old orders paid','Отключить предупреждения|Disable alerts','Сеть может снова работать, а отдельный платёж — не пройти. Поэтому проверяют и сеть, и платежи.|Network progress and individual outcomes are separate checks.'],
 ['Номер последнего блока записали три раза. Отметь всех наблюдателей, у которых он вырос оба раза и в конце равен 75.|Select all monitors that advanced during both intervals and ended at height 75.','Начало → середина → конец|Start → middle → end','70 → 72 → 75','70 → 70 → 75','71 → 74 → 75','70 → 73 → 74','Сравни соседние числа и проверь последнее.|Check both consecutive pairs and the final height.']
 ]
};
export const ids=Object.keys(bank);
export function problem(id,n,ru,a,b){
 const t=s=>s.split('|')[ru?0:1]??s.split('|')[0];
 const [title,...r]=bank[id][n].map(t);
 if(n===2||n===3){
  const values={a,b,s:a+b,p:a*b};
  const [answer,why,hint]={
   sub:[b,(a+b)+' − '+a,t('Найди разность.|Find the difference.')],
   mul:[a*b,a+' × '+b,t('Умножь размер группы на число групп.|Multiply group size by group count.')],
   div:[a,(a*b)+' ÷ '+b,t('Раздели общее число на второе.|Divide the total by the second number.')]
  }[r[0]];
  return {question:title.replace(/\{(.)\}/g,(_,k)=>values[k]),answer,why:why+' = '+answer,hint};
 }
 const why=r.pop(),header=n===5?r.shift():'';
 const correct=n===5?(['rpc','networks','validators'].includes(id)?[0,2]:[0]):n===4?[0,1]:[0];
 return {question:title,why,header,options:r,correct};
}
