// Fictional readings for local practice. The numbers are classroom rules, not production limits.
// Each topic has two fundamentals, two calculations and two evidence exercises.
const bank={
 address:[
 ['Что проверяет имя в сертификате?|What is the certificate name checked against?','Ожидаемый адрес сервера|Expected server name','Число запросов|Request count','Остаток счёта|Account balance','Нужно установить, с каким сервером установлено соединение.|Identify the server at the other end.'],
 ['Ожидали shop.test, получили mail.test. Что делать?|Expected shop.test, got mail.test. What now?','Остановить передачу|Stop the transfer','Принять из-за шифрования|Accept because it is encrypted','Изменить имя заказа|Rename the order','Шифрование не устраняет несовпадение имени.|Encryption does not fix a name mismatch.'],
 ['Соединений всего — {s}. Имя совпало в {a} случаях. Сколько не прошло проверку?|Of {s} connections, {a} names matched. How many failed?', 'sub'],
 ['Групп — {a}. В каждой клиентов с ошибкой — {b}. Группы не пересекаются. Сколько клиентов нужно проверить?|Each of {a} disjoint groups has {b} misconfigured clients. How many clients need review?', 'mul'],
 ['Какие две проверки нужны перед возобновлением передачи данных?|Which two checks must pass before resuming data transfer?','Имя совпадает с ожидаемым|The expected host name matches','Цепочка сертификатов доверенная|The certificate chain is trusted','Сайт быстро отвечает|The site responds quickly','У страницы знакомый логотип|The page has a familiar logo','Внешний вид и скорость не удостоверяют сервер.|Appearance and speed do not establish identity.'],
 ['Разреши только соединения с db.test, доверенной цепочкой и действующим сроком.|Allow only db.test connections with a trusted chain and valid dates.','Имя · доверие · срок|Name · trust · validity','db.test · ✓ · ✓','db.test · ✓ · ×','mail.test · ✓ · ✓','db.test · × · ✓','Сверь все три признака для каждой строки.|Check all three properties of every row.']
 ],
 networks:[
 ['Гость видит закрытые события. Что нарушено?|A guest sees private events. What is affected?','Конфиденциальность|Confidentiality','Скорость блока|Block speed','Точность часов|Clock accuracy','Закрытые сведения доступны постороннему.|An unauthorised reader has seen private information.'],
 ['Как ограничить журнал только для сотрудников?|How do you restrict a log to staff?','Проверять права на сервере|Check permissions on the server','Убрать кнопку|Hide the button','Изменить цвет панели|Change the panel colour','Решение о выдаче данных принимает сервер.|The server decides whether to release data.'],
 ['Сеансов в журнале — {s}. Из них разрешены {a}. Сколько сеансов без разрешения?|Of {s} sessions, {a} were authorised. How many lacked permission?', 'sub'],
 ['Скорость выдачи гостю — {a} записей в минуту. Время выдачи — {b} мин. Сколько записей передано, включая повторы?|A guest received {a} entries per minute for {b} minutes. Count all deliveries including repeats.', 'mul'],
 ['Что проверить после ограничения доступа? Выбери два действия.|After restricting access, choose two checks.','Проверить отказ гостю|Check that guest access is denied','Оценить прошлую выдачу данных|Review past disclosures','Удалить историю событий|Delete event history','Считать прежние копии отозванными|Assume earlier copies were recalled','Блокировка новых выдач не возвращает уже полученные данные.|Blocking future access cannot recall earlier data.'],
 ['Отметь все нарушения. Гость и стажёр не должны видеть события. Диспетчер должен увидеть ровно 12.|Select every violation. Guests and trainees must see no events. Operators must see exactly 12.','Роль · событий|Role · events','Гость · 3|Guest · 3','Стажёр · 0|Trainee · 0','Диспетчер · 0|Operator · 0','Диспетчер · 12|Operator · 12','Проверь и лишний доступ, и ошибочный отказ.|Check for excess access and unintended denial.']
 ],
 blocks:[
 ['Высота узлов 130, 125, 130. Кто отстал?|Node heights are 130, 125, 130. Which is behind?','B · 125','A · 130','C · 130','Сравни высоты на одном и том же шаге наблюдения.|Compare heights at the same observation time.'],
 ['Два узла на одной высоте. Что сравнить для проверки блока?|Two nodes have equal height. What should you compare next?','Отпечатки блоков|Block hashes','Размер экрана|Screen sizes','Имена операторов|Operator names','На одной высоте встречаются разные блоки.|Different blocks can occupy the same height.'],
 ['Эталон на высоте {s}, копия на {a}. Сколько блоков отставания?|Reference height is {s}, copy height is {a}. How many blocks behind?', 'sub'],
 ['Отставание в блоках — {p}. Скорость сокращения разрыва — {b} блок/мин. Сколько минут до синхронизации?|A node is {p} blocks behind and closes the gap by {b} blocks per minute. How many minutes until caught up?', 'div'],
 ['Какие показания подтверждают восстановление узла? Выбери два.|Which two readings support node recovery?','Сверены отпечатки на одинаковой высоте|Matching hashes at equal height','Обрабатываются новые блоки|New blocks are being processed','Окно приложения открыто|Application window is open','Старые журналы удалены|Old logs were deleted','Важно совпадение данных и продолжение обработки.|Look for consistent data and ongoing progress.'],
 ['Эталон — блок 208 с отпечатком K7. Выбери все копии, совпавшие с эталоном и принявшие следующий блок.|Reference block 208 has fingerprint K7. Select every matching copy that also accepted the next block.','Высота · отпечаток · следующий|Height · hash · next','208 · K7 · ✓','208 · K8 · ✓','207 · K7 · ✓','208 · K7 · ×','Одного совпадения номера недостаточно. Отпечатки условны.|Height alone is insufficient. Fingerprints are illustrative.']
 ],
 rpc:[
 ['Зачем приложению DNS?|Why does an app need DNS?','Найти адрес по имени|Resolve a name to an address','Подписывать перевод|Sign a transfer','Изменять баланс|Change a balance','DNS похож на адресную книгу.|DNS works like an address book.'],
 ['Ответ не пришёл вовремя. Что известно об оплате?|A request timed out. What is known about payment?','Результат пока неизвестен|Outcome is unknown','Точно списано дважды|Definitely charged twice','Оплата отменена|Payment cancelled','Время ожидания истекло только у наблюдателя.|Only the observer’s waiting period expired.'],
 ['Лимит {a} мс. Ответ занял {s} мс. На сколько миллисекунд превышен лимит?|Limit {a} ms. Response {s} ms. How many ms over the limit?', 'sub'],
 ['Всего запросов — {p}. В каждой группе их по {b}. Сколько групп?|There were {p} requests in complete groups of {b}. How many groups?', 'div'],
 ['После тайм-аута платежа выбери два безопасных действия.|After a payment timeout choose two safe actions.','Проверить разрешение имени сервера|Check name resolution','Найти исходную квитанцию по номеру|Look up the original receipt by ID','Сразу создать второй платёж|Immediately create a second payment','Объявить перевод успешным|Report success immediately','Доступность адреса и итог платежа проверяют отдельно.|Connectivity and payment status need separate checks.'],
 ['Выбери все ответы, где адрес совпал с эталоном R и время не превышает 80 мс.|Select every response matching address R in at most 80 ms.','Адрес · время, мс|Address · time, ms','R · 80','Q · 14','R · 32','R · 81','Ровно 80 допустимо. Быстрый ответ с другим адресом не подходит.|Exactly 80 is allowed. A fast reply with another address fails.']
 ],
 payment:[
 ['Один узел Geth отключился. Что случилось с переводом?|One Geth node crashed. What happened to the transfer?','Нужна проверка квитанции|Check the receipt','Он точно отменён|Definitely cancelled','Получатель изменился|Recipient changed','Сбой наблюдателя не меняет запись автоматически.|A monitor crash does not automatically change a record.'],
 ['Как избежать случайного повторного списания?|How can you avoid an accidental duplicate charge?','Проверить прежний номер операции|Check the original transaction ID','Снова отправить ту же сумму|Send the amount again','Очистить экран|Clear the display','Сначала выясни итог исходного платежа.|Establish the outcome of the original payment first.'],
 ['Заказов в очереди — {s}. Для {a} уже сверили квитанции. Сколько осталось сверить?|Of {s} orders, {a} receipts have been checked. How many remain?', 'sub'],
 ['Перезапусков — {p}. Время наблюдения — {b} мин. Сколько в среднем за минуту?|There were {p} restarts in {b} minutes. What is the average per minute?', 'div'],
 ['Номер операции совпал, исполнение успешно. Какие два поля сверить с заказом на простой перевод монет?|The ID matches and execution succeeded. Which two fields should match a plain coin transfer order?','Адрес получателя|Recipient address','Сумма в согласованных единицах|Amount in agreed units','Цвет кошелька|Wallet colour','Число открытых вкладок|Open tab count','Исполниться мог перевод на другую сумму или другому получателю.|A successful transfer may have a different amount or recipient.'],
 ['Найди запись заказа №42. Нужно успешное исполнение, получатель A, сумма 5. Статус 1 означает успех.|Find order #42 with successful execution, recipient A and amount 5. Status 1 means success.','№ · статус · адрес · сумма|ID · status · address · amount','42 · 1 · A · 5','42 · 1 · B · 5','42 · 0 · A · 5','43 · 1 · A · 5','Сверяй все поля, включая номер исходной операции.|Check every field, including the original transaction ID.']
 ],
 validators:[
 ['Все три датчика отвечают, но блоки не добавляются. Что проверить?|All three monitors respond but blocks stop advancing. What should you check?','Статус сети у операторов|Network status with operators','Цвет кнопки|Button colour','Баланс случайного адреса|A random account balance','Несколько датчиков дают сигнал для расследования, но не устанавливают причину.|Multiple monitors warrant investigation but do not establish cause.'],
 ['Какая пара показывает рост высоты?|Which pair shows height advancing?','70 → 73','70 → 70','70 → 69','Позднее число должно быть больше раннего.|The second number must exceed the first.'],
 ['Высота изменилась с {a} до {s}. Сколько новых блоков добавлено?|Height went from {a} to {s}. How many new blocks were added?', 'sub'],
 ['Площадок — {b}. На каждой по {a} наблюдателей. Сколько наблюдателей всего?|The exercise has {b} sites with {a} monitors each. How many monitors in total?', 'mul'],
 ['Что нужно проверить перед возвратом подтверждений после общего сбоя? Выбери два.|Before resuming confirmations after a shared stall, choose two checks.','Согласованное возобновление роста|Consistent progress across observers','Состояние ожидавших операций|State of pending transactions','Считать все старые заказы оплаченными|Mark all old orders paid','Отключить предупреждения|Disable alerts','Рост сети и итог каждой операции — разные проверки.|Network progress and individual outcomes are separate checks.'],
 ['В учебной модели выбери все датчики с ростом на обоих интервалах и итоговой высотой 75.|Select all monitors that advanced during both intervals and ended at height 75.','Начало → середина → конец|Start → middle → end','70 → 72 → 75','70 → 70 → 75','71 → 74 → 75','70 → 73 → 74','Проверь каждую соседнюю пару и конечную высоту.|Check both consecutive pairs and the final height.']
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
   div:[a,(a*b)+' ÷ '+b,t('Раздели общее число на второе значение.|Divide the total by the second number.')]
  }[r[0]];
  return {question:title.replace(/\{(.)\}/g,(_,k)=>values[k]),answer,why:why+' = '+answer,hint};
 }
 const why=r.pop(),header=n===5?r.shift():'';
 const correct=n===5?(['rpc','networks','validators'].includes(id)?[0,2]:[0]):n===4?[0,1]:[0];
 return {question:title,why,header,options:r,correct};
}
