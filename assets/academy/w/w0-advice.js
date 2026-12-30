// Lesson 12. The honest adviser: eight customers, two keys mixed into one, a salesman. Bonus: the four questions to take along.
import { steps, Q } from './w0-kit.js';
export function mount(el, o, api) {
  steps(el, o, api, (K, L, h) => ({
    title: L('The honest adviser', 'Честный советчик'),
    steps: [
      { say: L('Eight customers. What do you recommend?', 'Восемь клиентов. Что посоветуешь?'), done: L('Most of them need only the new lock. That is not a pity, that is good news: it is almost free.', 'Большинству хватит нового замка. И это не обидно, а хорошо: он почти ничего не стоит.'),
        enter: (c) => c.stage.append(K.sort(c, [L('new lock', 'новый замок'), L('new lock + light', 'новый замок + свет'), L('quantum network', 'квантовая сеть')], [
          [L('Two friends want to write to each other in safety.', 'Два друга хотят спокойно переписываться.'), 0, L('They have telephones, no glass fibre.', 'У них телефоны, а не стеклянная нитка.')],
          [L('Two quantum computers are to calculate as one.', 'Два квантовых компьютера должны считать как один.'), 2, L('They need linked pairs, no lock.', 'Им нужны связанные пары, а не замок.')],
          [L('An online shop.', 'Интернет-магазин.'), 0, L('Its customers sit everywhere.', 'Его покупатели сидят где угодно.')],
          [L('A bank, two buildings in one city, a fibre of its own. The secrets have to last 50 years, and it wants two different kinds of protection.', 'Банк, два здания в одном городе, своя нитка. Секретам жить 50 лет, и нужны две защиты разного рода.'), 1, L('Short, fixed, own fibre, double protection asked for.', 'Близко, место постоянное, нитка своя, просят двойную защиту.')],
          [L('A telephone in a moving train.', 'Телефон в поезде.'), 0, L('No fibre reaches it.', 'Никакая нитка до него не дотянется.')],
          [L('Telescopes on two continents want to share linked light.', 'Телескопы на двух континентах хотят делить связанный свет.'), 2, L('Linked light cannot be sent as an ordinary file.', 'Связанный свет обычным файлом не пошлёшь.')],
          [L('A car that fetches its updates at night.', 'Машина, которая ночью скачивает обновления.'), 0, L('A new seal is enough for it.', 'Ей хватит новой печати.')],
          [L('A state archive, two houses 20 kilometres apart, own fibre, wants protection twice over.', 'Государственный архив, два дома в 20 километрах, своя нитка, хочет двойную защиту.'), 1, L('Like the bank.', 'Как у банка.')]])) },
      { say: L('Mix a key from the new lock with a key from light. Equal → 0, different → 1.', 'Смешай ключ от нового замка с ключом из света. Одинаковые → 0, разные → 1.'), done: L('Whoever knows only one of the two rows cannot say anything about the third. Even if one lock is broken one day, the other one holds.', 'Кто знает только одну строчку из двух, о третьей не скажет ничего. Даже если один замок однажды сломают, второй удержит.'),
        enter: (c) => c.stage.append(Q.xorset(L, { a: [1, 1, 0, 1], b: [0, 1, 1, 1], names: [L('new lock', 'новый замок'), L('light', 'свет'), L('together', 'вместе')], onok: () => c.win() }).el) },
      { say: L('The salesman talks and talks. What is true?', 'Продавец говорит и говорит. Что из этого правда?'), done: L('Two of six. The rest is silver paper.', 'Два из шести. Остальное — серебряная бумага.'),
        enter: (c) => c.stage.append(K.sort(c, [L('true', 'правда'), L('not true', 'неправда')], [
          [L('“Whoever listens in at the fibre is noticed.”', '«Кто подслушает у нитки, того заметят»'), 0, L('That much is true: he spoils about a quarter.', 'Вот это правда: он испортит примерно четверть.')],
          [L('“That is why you do not have to trust anybody.”', '«Поэтому доверять никому не нужно»'), 1, L('And the houses on the way?', 'А домики по дороге?')],
          [L('“The light also proves who is at the other end.”', '«Свет ещё и докажет, кто на том конце»'), 1, L('For that one needs a seal or a first secret.', 'Для этого нужна печать или первый секрет.')],
          [L('“Nobody can disturb the line.”', '«Помешать линии никто не сможет»'), 1, L('A pair of scissors is enough.', 'Хватит ножниц.')],
          [L('“The new locks also work on an old telephone.”', '«Новые замки работают и на обычном телефоне»'), 0, L('They come with an update.', 'Они приходят с обновлением.')],
          [L('“All authorities recommend quantum keys for everybody.”', '«Все ведомства советуют квантовые ключи всем»'), 1, L('Four of them wrote together: first the new locks.', 'Четыре ведомства написали вместе: сначала новые замки.')]])) },
      { say: L('What do you ask first, before any technology?', 'О чём спрашивать в самом начале, до всякой техники?'), done: L('Whoever knows the answer to that usually knows the rest as well.', 'Кто знает на это ответ, обычно знает и остальное.'),
        enter: (c) => c.stage.append(K.ask(c, [[L('How fast is it?', 'Насколько это быстро?'), L('Good, but not the first question.', 'Хороший вопрос, но не первый.')], [L('What do I want to protect, from whom, and for how long?', 'Что я защищаю, от кого и на сколько лет?'), null], [L('Does it exist in silver?', 'А серебряное есть?'), L('There is always one in silver.', 'Серебряное есть всегда.')]])) },
    ],
    bonus: (box) => { const Z = [L('Who stands in the houses on the way?', 'Кто сидит в домиках по дороге?'), L('How do I know who is at the other end?', 'Откуда я знаю, кто на том конце?'), L('What happens when somebody cuts the line?', 'Что будет, если линию перережут?'), L('What would the new lock cost instead?', 'Сколько стоил бы вместо этого новый замок?')]; box.append(h('p', {}, L('Four questions for the next brochure.', 'Четыре вопроса к следующему буклету.')), h('div', { class: 'k0-out' }, Z.map((z, i) => h('p', {}, `${i + 1}. ${z}`))), K.copy(() => Z.map((z, i) => `${i + 1}. ${z}`).join('\n'))); },
  }));
}
