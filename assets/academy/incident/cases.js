// Static teaching fixtures. The advisory text describes the historical issue.
// Inventory, telemetry, actions and values are fictional and never leave this tab.
export const cases=[
{
 id:'address',name:'pgx · PostgreSQL',date:'2026-12-26',ref:'GitHub Advisory Database · CVE-2026-160082 · GHSA-w38q-8xg6-2cmq',
 title:['Чужое имя в сертификате: кому мы отправляем данные?','Who is receiving our data?'],
 fact:['pgx — это драйвер, который соединяет приложение с базой данных. Сообщается, что в версиях 5.x до 5.14.0 он при некоторых настройках неправильно проверял имя сервера. Запись в базе GitHub пока предварительная (Unreviewed). Это только пример: мы не говорим, что Veraqis использует pgx.','Preliminary GitHub entry (Unreviewed). Some pgx 5.x configurations before 5.14.0 reportedly validate server names incorrectly. This driver connects an app to a database. The scenario does not assume Veraqis uses it.'],
 goal:['Сайт должен соединяться только с db.school. Все каналы зашифрованы, но в одном сертификате стоит другое имя. Найди это соединение.','The app expects db.school. Find the encrypted connection whose certificate carries another name.'],
 metric:['Имя в сертификате','Certificate name'],values:['db.school','other.school','db.school'],bad:1,
 risk:['Шифрование прячет данные в пути, но не говорит, кто на другом конце. Это нужно проверять отдельно.','Encryption protects data in transit. The app must also establish the identity of its peer.'],
 remedy:['Обновить драйвер, проверять имя сервера и цепочку сертификатов','Verify the host and certificate chain and update the driver'],
 wrong:['Принять любой зашифрованный канал','Accept any encrypted connection'],
 test:['Теперь соединение с чужим именем отклоняется, а db.school с доверенным сертификатом принимается.','The model rejects a different name and accepts db.school with a trusted certificate.'],
 result:'db.school',source:'https://github.com/advisories/GHSA-w38q-8xg6-2cmq'
},
{
 id:'networks',name:'ISC Stork',date:'2026-12-09',ref:'ISC · CVE-2026-112196',
 title:['Почему гость видит служебный журнал?','Who can see network events?'],
 fact:['Stork — программа для наблюдения за сетевыми службами. В версиях до 2.6.0 включительно служебные события можно было увидеть, не входя в систему. По данным ISC, ошибка исправлена в версии 2.6.1.','Through Stork 2.6.0, an event stream could expose information without authentication. ISC lists a fix in 2.6.1. Stork helps operators monitor network services.'],
 goal:['Служебный журнал должен видеть только диспетчер. Найди панель, где события из журнала увидел гость.','Only an operator may read private events. Find the panel that sent events to a guest.'],
 metric:['Сколько событий видит гость','Events visible to guest'],values:['0','0','12'],bad:2,
 risk:['Гость уже увидел лишнее. Если закрыть доступ, новых утечек не будет, но старую всё равно нужно расследовать.','A guest already saw private data. Blocking further exposure does not resolve what was already disclosed.'],
 remedy:['Обновить Stork, проверить роли и журнал доступа','Update Stork and review permissions and access records'],
 wrong:['Скрыть кнопку журнала в меню','Hide the log button in the menu'],
 test:['Проверили обе роли: гость видит 0 событий, диспетчер — 12. Прошлые обращения к журналу отмечены для разбора.','Both roles tested. Guest sees 0 events, operator sees 12. Earlier accesses have been flagged for review.'],
 result:'0',source:'https://kb.isc.org/docs/cve-2026-112196'
},
{
 id:'blocks',name:'Bitcoin Core',date:'2026-11-20',ref:'Bitcoin Core · CVE-2026-117348',
 title:['Почему остановился один узел?','Why did one node stall?'],
 fact:['Если узлу снова и снова сообщали о некоторых транзакциях, он мог на время перестать обрабатывать блоки и другие транзакции. Ошибка исправлена в версиях 32.1, 31.3 и 30.5.','Repeated announcements about certain transactions could temporarily stall block and transaction processing on a node. The advisory lists fixes in 32.1, 31.3 and 30.5.'],
 goal:['У трёх узлов последним был блок 120. Два из них уже дошли до блока 126. Найди узел, который отстал.','Three copies started at height 120. Two independent sources now report 126. Find the stale copy.'],
 metric:['Номер последнего блока: было → сейчас','Before → now'],values:['120 → 120','120 → 126','120 → 126'],bad:0,
 risk:['Если отстал один узел, это ещё не значит, что остановилась вся сеть. Причину нужно искать в логах узла и в версии программы.','One lagging node does not prove a network halt. Check logs and software versions to establish the cause.'],
 remedy:['Проверить версию, обновить программу и дождаться синхронизации','Check the version, patch and wait for synchronisation'],
 wrong:['Считать блок 120 последним во всей сети','Declare 120 the latest network block'],
 test:['Отставший узел дошёл до блока 126. Хеши блоков у всех трёх узлов совпали, и следующий блок все они тоже приняли.','Height reached 126. The model matched block fingerprints at equal height and all three nodes processed the next block.'],
 result:'120 → 126',source:'https://bitcoincore.org/en/2026/11/20/disclose-orphan-inv-stall/'
},
{
 id:'rpc',name:'DNS · BIND 9',date:'2026-09-16',ref:'ISC · CVE-2026-19666',
 title:['Сбой DNS: сайт не находит адрес узла','The app cannot find the node'],
 fact:['DNS переводит имя сервера в IP-адрес. Этим занимается, например, программа BIND. По данным ISC, при некоторых настройках DNS64 она аварийно завершалась. В ветке 9.20 это исправлено в версии 9.20.29.','DNS translates a server name into an address. ISC described a BIND resolver crash in certain DNS64 configurations. The listed fix for the 9.20 branch is 9.20.29.'],
 goal:['Два DNS-сервера отвечают за миллисекунды, а третий не успевает ответить и за 1000 мс. Найди его.','Two name services respond within milliseconds. Find the one missing our simulated 1,000 ms deadline.'],
 metric:['Время ответа, мс','Wait, ms'],values:['24','>1000','31'],bad:1,
 risk:['Когда не работает DNS, может показаться, что сломался сам блокчейн. А прошёл ли платёж, по тайм-ауту узнать нельзя.','A name resolution failure can look like a blockchain outage. A timeout cannot tell you if a payment succeeded.'],
 remedy:['Проверить настройку DNS64, обновить BIND и снова запросить адрес','Review DNS64, update the resolver and repeat the lookup'],
 wrong:['Отправить платёж повторно','Send the payment again'],
 test:['DNS снова отвечает, и адрес правильный. Старый платёж проверили отдельно, второй раз его не отправляли.','The name resolves to the expected address. The earlier payment was checked separately without resubmission.'],
 result:'28',source:'https://kb.isc.org/docs/CVE-2026-19666'
},
{
 id:'payment',name:'Ethereum · Geth',date:'2026-02-17',ref:'go-ethereum · CVE-2026-26314 · GHSA-2gjw-fg97-vg3r',
 title:['Узел упал, и квитанции нет: прошёл ли платёж?','Missing receipt after a crash'],
 fact:['Geth — программа для узлов Ethereum. В версиях до 1.16.8 включительно узел мог упасть из-за сообщения, присланного по сети. В версиях 1.16.9 и 1.17.0 это исправлено.','Geth is an Ethereum client. A network message could crash versions through 1.16.8. Releases 1.16.9 and 1.17.0 include the fix.'],
 goal:['Покупатель ждёт подтверждения платежа. Найди узел, который всё время перезапускается. Заказ второй раз не отправляй.','A customer is waiting for confirmation. Find the repeatedly restarting node. Avoid resubmitting the order.'],
 metric:['Перезапуски за минуту','Restarts per minute'],values:['0','0','8'],bad:2,
 risk:['Сбой узла не отменяет платёж. Проверь ту самую транзакцию по номеру, сумме и получателю.','A client crash does not cancel a payment. Check the original transaction ID, amount and recipient.'],
 remedy:['Обновить Geth и сверить квитанцию платежа с другим, независимым узлом','Update the client and compare the original receipt with an independent node'],
 wrong:['Решить, что раз ответа нет, платёж не прошёл','Treat a missing response as a failed payment'],
 test:['Узел больше не перезапускается. Оба узла показывают одну и ту же квитанцию №42, получатель и сумма верные. Второй раз деньги не списали.','No restarts. Both nodes show one receipt #42 with the expected recipient and amount. No double debit.'],
 result:'0',source:'https://github.com/ethereum/go-ethereum/security/advisories/GHSA-2gjw-fg97-vg3r'
},
{
 id:'validators',name:'Solana',date:'2022-06-01',ref:'Solana · Mainnet Beta Outage Report · 2022-06-01',
 title:['Что делать, если замерла вся сеть?','What if the entire network stalls?'],
 fact:['Это случилось на самом деле. Из-за ошибки в обработке особого типа транзакций валидаторы не смогли договориться, и новые блоки перестали появляться. Дата вверху — день сбоя.','Historical incident. A bug involving a special transaction type disrupted validator agreement. Block production stopped. The date shown is the incident date.'],
 goal:['Три независимых наблюдателя отвечают, но номер последнего блока может не расти. Если он не растёт ни у кого, отметь все три карточки.','Three independent monitors respond but their heights are frozen. Select all three if the whole group is stalled.'],
 metric:['Номер последнего блока: два замера','Two readings'],values:['70 → 70','70 → 70','70 → 70'],bad:-1,
 risk:['Если новых блоков нет ни у кого, нужно спросить операторов сети. Сами показания трёх наблюдателей причину не объясняют.','A shared stall calls for operator confirmation. Three readings alone do not prove the cause.'],
 remedy:['Узнать статус сети у операторов и дождаться, пока она восстановится у всех','Check operator status and wait for coordinated recovery'],
 wrong:['Считать ожидающие платежи окончательными','Mark pending payments as final'],
 test:['В нашей модели операторы подтвердили, что сеть работает. Номер блока снова растёт у всех трёх наблюдателей. Старые платежи проверили отдельно.','Simulated operator confirmation received. All three sources show consistent progress again. Earlier payments were reconciled separately.'],
 result:'70 → 73',source:'https://solana.com/news/06-01-22-solana-mainnet-beta-outage-report-2'
}
];
