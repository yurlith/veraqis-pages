// Lesson 12. The honest adviser: eight customers, two keys mixed into one, a salesman. Bonus: the four questions to take along.
import { steps, Q } from './w0-kit.js';
export function mount(el, o, api) {
  steps(el, o, api, (K, L, h) => ({
    title: L('The honest adviser', 'Честный советчик'),
    steps: [
      { say: L('Eight customers. What do you recommend?', 'Восемь клиентов. Что посоветуешь?'), done: L('Most of them need only the new lock. That is not a pity, that is good news: it is almost free.', 'Большинству хватит постквантового ключа. И это хорошо: он почти ничего не стоит.'),
        enter: (c) => c.stage.append(K.sort(c, [L('new lock', 'постквантовый ключ'), L('new lock + light', 'постквантовый + квантовый'), L('quantum network', 'квантовая сеть')], [
          [L('Two friends want to write to each other in safety.', 'Два друга хотят спокойно переписываться.'), 0, L('They have telephones, no glass fibre.', 'У них телефоны, а не своё оптоволокно.')],
          [L('Two quantum computers are to calculate as one.', 'Два квантовых компьютера должны считать как один.'), 2, L('They need linked pairs, no lock.', 'Им нужны запутанные пары, а не шифрование.')],
          [L('An online shop.', 'Интернет-магазин.'), 0, L('Its customers sit everywhere.', 'Его покупатели могут быть где угодно.')],
          [L('A bank, two buildings in one city, a fibre of its own. The secrets have to last 50 years, and it wants two different kinds of protection.', 'Банк: два здания в одном городе, между ними своё оптоволокно. Секреты надо хранить 50 лет, и нужны две защиты разного рода.'), 1, L('Short, fixed, own fibre, double protection asked for.', 'Здания близко, оптоволокно своё, и банк просит двойную защиту.')],
          [L('A telephone in a moving train.', 'Телефон в поезде.'), 0, L('No fibre reaches it.', 'Оптоволокно к нему не проведёшь.')],
          [L('Telescopes on two continents want to share linked light.', 'Телескопам на двух континентах нужны общие запутанные фотоны.'), 2, L('Linked light cannot be sent as an ordinary file.', 'Запутанные фотоны обычным файлом не отправишь.')],
          [L('A car that fetches its updates at night.', 'Автомобиль, который ночью скачивает обновления.'), 0, L('A new seal is enough for it.', 'Ему хватит постквантовой цифровой подписи.')],
          [L('A state archive, two houses 20 kilometres apart, own fibre, wants protection twice over.', 'Государственный архив: два здания в 20 километрах друг от друга, своё оптоволокно, нужна двойная защита.'), 1, L('Like the bank.', 'Тут всё как у банка.')]])) },
      { say: L('Mix a key from the new lock with a key from light. Equal → 0, different → 1.', 'Объедини постквантовый ключ с квантовым, бит за битом. Одинаковые → 0, разные → 1.'), done: L('Whoever knows only one of the two rows cannot say anything about the third. Even if one lock is broken one day, the other one holds.', 'Кто знает только один ключ из двух, ничего не узнает об общем ключе. Даже если одну защиту однажды взломают, вторая выдержит.'),
        enter: (c) => c.stage.append(Q.xorset(L, { a: [1, 1, 0, 1], b: [0, 1, 1, 1], names: [L('new lock', 'постквантовый ключ'), L('light', 'квантовый ключ'), L('together', 'общий ключ')], onok: () => c.win() }).el) },
      { say: L('The salesman talks and talks. What is true?', 'Продавец расхваливает квантовую линию. Что из этого правда?'), done: L('Two of six. The rest is silver paper.', 'Правдивы два утверждения из шести. Остальное — просто реклама.'),
        enter: (c) => c.stage.append(K.sort(c, [L('true', 'правда'), L('not true', 'неправда')], [
          [L('“Whoever listens in at the fibre is noticed.”', '«Если кто-то подслушивает линию, это заметят»'), 0, L('That much is true: he spoils about a quarter.', 'Вот это правда: он испортит примерно четверть битов.')],
          [L('“That is why you do not have to trust anybody.”', '«Поэтому доверять никому не нужно»'), 1, L('And the houses on the way?', 'А доверенные узлы по дороге?')],
          [L('“The light also proves who is at the other end.”', '«Фотоны ещё и докажут, кто на другом конце линии»'), 1, L('For that one needs a seal or a first secret.', 'Для этого нужна цифровая подпись или общий секрет, о котором договорились заранее.')],
          [L('“Nobody can disturb the line.”', '«Помешать линии никто не сможет»'), 1, L('A pair of scissors is enough.', 'Оптоволокно можно просто перерезать.')],
          [L('“The new locks also work on an old telephone.”', '«Постквантовая криптография работает и на обычном телефоне»'), 0, L('They come with an update.', 'Она приходит с обновлением.')],
          [L('“All authorities recommend quantum keys for everybody.”', '«Все ведомства советуют квантовые ключи всем»'), 1, L('Four of them wrote together: first the new locks.', 'Четыре ведомства написали вместе: сначала постквантовая криптография.')]])) },
      { say: L('What do you ask first, before any technology?', 'Какой вопрос надо задать первым, ещё до разговора о технике?'), done: L('Whoever knows the answer to that usually knows the rest as well.', 'Когда есть ответ на этот вопрос, остальное решить гораздо легче.'),
        enter: (c) => c.stage.append(K.ask(c, [[L('How fast is it?', 'Насколько это быстро?'), L('Good, but not the first question.', 'Хороший вопрос, но не первый.')], [L('What do I want to protect, from whom, and for how long?', 'Что я защищаю, от кого и на сколько лет?'), null], [L('Does it exist in silver?', 'А есть такое же, но серебряное?'), L('There is always one in silver.', 'Серебряное есть всегда, но защиты это не добавит.')]])) },
    ],
    bonus: (box) => { const Z = [L('Who stands in the houses on the way?', 'Кто управляет узлами по дороге?'), L('How do I know who is at the other end?', 'Как я узнаю, кто на другом конце линии?'), L('What happens when somebody cuts the line?', 'Что будет, если линию перережут?'), L('What would the new lock cost instead?', 'Сколько стоила бы вместо этого постквантовая защита?')]; box.append(h('p', {}, L('Four questions for the next brochure.', 'Четыре вопроса, которые стоит задать следующему продавцу.')), h('div', { class: 'k0-out' }, Z.map((z, i) => h('p', {}, `${i + 1}. ${z}`))), K.copy(() => Z.map((z, i) => `${i + 1}. ${z}`).join('\n'))); },
  }));
}
