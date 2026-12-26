// Static teaching fixtures. The advisory text describes the historical issue.
// Inventory, telemetry, actions and values are fictional and never leave this tab.
export const cases=[
{
 id:'address',name:'pgx · PostgreSQL',date:'2026-12-26',ref:'GitHub Advisory Database · CVE-2026-160082 · GHSA-w38q-8xg6-2cmq',
 title:['Кому мы отправляем данные?','Who is receiving our data?'],
 fact:['Предварительная запись GitHub (Unreviewed). Для некоторых настроек pgx 5.x до 5.14.0 описана ошибка проверки имени сервера. Драйвер соединяет приложение с базой данных. Это отдельный компонент, и его наличие в Veraqis здесь не предполагается.','Preliminary GitHub entry (Unreviewed). Some pgx 5.x configurations before 5.14.0 reportedly validate server names incorrectly. This driver connects an app to a database. The scenario does not assume Veraqis uses it.'],
 goal:['Сайт ждёт ответ от db.school. Найди соединение, где имя в сертификате другое, хотя канал зашифрован.','The app expects db.school. Find the encrypted connection whose certificate carries another name.'],
 metric:['Имя в сертификате','Certificate name'],values:['db.school','other.school','db.school'],bad:1,
 risk:['Шифрование скрывает данные в пути, но нужно также подтвердить, с кем установлена связь.','Encryption protects data in transit. The app must also establish the identity of its peer.'],
 remedy:['Проверить имя и доверенную цепочку сертификатов, обновить драйвер','Verify the host and certificate chain and update the driver'],
 wrong:['Принять любой зашифрованный канал','Accept any encrypted connection'],
 test:['В модели чужое имя отклонено, а db.school принимается с доверенным сертификатом.','The model rejects a different name and accepts db.school with a trusted certificate.'],
 result:'db.school',source:'https://github.com/advisories/GHSA-w38q-8xg6-2cmq'
},
{
 id:'networks',name:'ISC Stork',date:'2026-12-09',ref:'ISC · CVE-2026-112196',
 title:['Кто видит журнал сети?','Who can see network events?'],
 fact:['В Stork до 2.6.0 включительно поток служебных событий мог раскрывать сведения без входа. ISC указал исправление в 2.6.1. Stork помогает наблюдать за сетевыми службами.','Through Stork 2.6.0, an event stream could expose information without authentication. ISC lists a fix in 2.6.1. Stork helps operators monitor network services.'],
 goal:['Закрытый журнал разрешён только диспетчеру. Найди панель, где гость получил служебные события.','Only an operator may read private events. Find the panel that sent events to a guest.'],
 metric:['Событий видит гость','Events visible to guest'],values:['0','0','12'],bad:2,
 risk:['Гостю уже показали лишние данные. Ограничение доступа остановит новые выдачи, но прошлые нужно расследовать.','A guest already saw private data. Blocking further exposure does not resolve what was already disclosed.'],
 remedy:['Обновить Stork, проверить роли и журнал доступа','Update Stork and review permissions and access records'],
 wrong:['Скрыть кнопку журнала в меню','Hide the log button in the menu'],
 test:['Проверены две роли. Гость видит 0 событий, диспетчер видит 12. Прошлые обращения отмечены для проверки.','Both roles tested. Guest sees 0 events, operator sees 12. Earlier accesses have been flagged for review.'],
 result:'0',source:'https://kb.isc.org/docs/cve-2026-112196'
},
{
 id:'blocks',name:'Bitcoin Core',date:'2026-11-20',ref:'Bitcoin Core · CVE-2026-117348',
 title:['Почему остановился один узел?','Why did one node stall?'],
 fact:['Повторные уведомления о некоторых транзакциях могли временно остановить обработку блоков и операций на узле. В бюллетене перечислены исправления 32.1, 31.3 и 30.5.','Repeated announcements about certain transactions could temporarily stall block and transaction processing on a node. The advisory lists fixes in 32.1, 31.3 and 30.5.'],
 goal:['Три копии журнала были на высоте 120. Два независимых источника уже показывают 126. Найди отставшую копию.','Three copies started at height 120. Two independent sources now report 126. Find the stale copy.'],
 metric:['Было → сейчас','Before → now'],values:['120 → 120','120 → 126','120 → 126'],bad:0,
 risk:['Отставание одного узла не доказывает остановку всей сети. Причину нужно подтвердить по журналам и версии программы.','One lagging node does not prove a network halt. Check logs and software versions to establish the cause.'],
 remedy:['Сверить версию, применить исправление и дождаться синхронизации','Check the version, patch and wait for synchronisation'],
 wrong:['Объявить 120 последним блоком всей сети','Declare 120 the latest network block'],
 test:['В модели высота достигла 126. На одной высоте совпали и отпечатки блоков, а затем все три узла приняли следующий блок.','Height reached 126. The model matched block fingerprints at equal height and all three nodes processed the next block.'],
 result:'120 → 126',source:'https://bitcoincore.org/en/2026/11/20/disclose-orphan-inv-stall/'
},
{
 id:'rpc',name:'DNS · BIND 9',date:'2026-09-16',ref:'ISC · CVE-2026-19666',
 title:['Сайт не находит адрес узла','The app cannot find the node'],
 fact:['DNS переводит имя сервера в сетевой адрес. ISC описал аварийное завершение службы BIND в некоторых конфигурациях DNS64. Для ветки 9.20 указано исправление 9.20.29.','DNS translates a server name into an address. ISC described a BIND resolver crash in certain DNS64 configurations. The listed fix for the 9.20 branch is 9.20.29.'],
 goal:['Два справочника имён отвечают за миллисекунды. Найди тот, который не отвечает до истечения учебного лимита 1000 мс.','Two name services respond within milliseconds. Find the one missing our simulated 1,000 ms deadline.'],
 metric:['Ожидание, мс','Wait, ms'],values:['24','>1000','31'],bad:1,
 risk:['Сбой поиска имени может выглядеть как отказ блокчейна. Тайм-аут не сообщает, прошёл ли платёж.','A name resolution failure can look like a blockchain outage. A timeout cannot tell you if a payment succeeded.'],
 remedy:['Проверить DNS64, обновить службу и повторить поиск имени','Review DNS64, update the resolver and repeat the lookup'],
 wrong:['Отправить платёж повторно','Send the payment again'],
 test:['Имя снова разрешается, адрес совпал с ожидаемым. Состояние старой операции проверено отдельно без повторной отправки.','The name resolves to the expected address. The earlier payment was checked separately without resubmission.'],
 result:'28',source:'https://kb.isc.org/docs/CVE-2026-19666'
},
{
 id:'payment',name:'Ethereum · Geth',date:'2026-02-17',ref:'go-ethereum · CVE-2026-26314 · GHSA-2gjw-fg97-vg3r',
 title:['Квитанция пропала после сбоя','Missing receipt after a crash'],
 fact:['Geth — программа для работы с Ethereum. В версиях до 1.16.8 включительно сетевое сообщение могло вызвать аварийное завершение. Выпуски 1.16.9 и 1.17.0 содержат исправление.','Geth is an Ethereum client. A network message could crash versions through 1.16.8. Releases 1.16.9 and 1.17.0 include the fix.'],
 goal:['Покупатель ждёт подтверждения. Найди узел, который постоянно перезапускается. Не отправляй заказ повторно.','A customer is waiting for confirmation. Find the repeatedly restarting node. Avoid resubmitting the order.'],
 metric:['Перезапуски за минуту','Restarts per minute'],values:['0','0','8'],bad:2,
 risk:['Падение клиента не отменяет платёж. Проверяй исходную операцию по её номеру, сумме и получателю.','A client crash does not cancel a payment. Check the original transaction ID, amount and recipient.'],
 remedy:['Обновить клиент и сверить исходную квитанцию с независимым узлом','Update the client and compare the original receipt with an independent node'],
 wrong:['Считать отсутствие ответа отказом платежа','Treat a missing response as a failed payment'],
 test:['Перезапусков нет. Оба узла видят одну квитанцию №42 с верным получателем и суммой. Повторного списания нет.','No restarts. Both nodes show one receipt #42 with the expected recipient and amount. No double debit.'],
 result:'0',source:'https://github.com/ethereum/go-ethereum/security/advisories/GHSA-2gjw-fg97-vg3r'
},
{
 id:'validators',name:'Solana',date:'2022-06-01',ref:'Solana · Mainnet Beta Outage Report · 2022-06-01',
 title:['Что делать, если замерла вся сеть?','What if the entire network stalls?'],
 fact:['Исторический инцидент. Ошибка обработки особого типа транзакций нарушила согласование между валидаторами. Выпуск блоков остановился. Дата обозначает сам сбой.','Historical incident. A bug involving a special transaction type disrupted validator agreement. Block production stopped. The date shown is the incident date.'],
 goal:['Три независимых наблюдателя отвечают, но их высоты не меняются. Выбери все три, если отстаёт вся группа.','Three independent monitors respond but their heights are frozen. Select all three if the whole group is stalled.'],
 metric:['Два наблюдения','Two readings'],values:['70 → 70','70 → 70','70 → 70'],bad:-1,
 risk:['Одновременная остановка требует сверки с операторами. Показания трёх датчиков сами по себе не доказывают причину.','A shared stall calls for operator confirmation. Three readings alone do not prove the cause.'],
 remedy:['Сверить статус операторов и дождаться согласованного восстановления','Check operator status and wait for coordinated recovery'],
 wrong:['Считать ожидающие платежи окончательными','Mark pending payments as final'],
 test:['Получено учебное подтверждение операторов. Все три источника снова показывают согласованный рост. Старые платежи сверены отдельно.','Simulated operator confirmation received. All three sources show consistent progress again. Earlier payments were reconciled separately.'],
 result:'70 → 73',source:'https://solana.com/news/06-01-22-solana-mainnet-beta-outage-report-2'
}
];
