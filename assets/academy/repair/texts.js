// The files in the sample archives. Written for this page.
import { RU } from '../../chain/quantum/ui.js';
const page = RU ? `Лампу на маяке зажигали в сумерках. Смотритель записывал в книгу час, потом ветер, потом высоту прилива. Так он делал каждый вечер девятнадцать лет подряд.

Внизу страницы он добавлял ещё кое-что: число. Он брал букву за буквой, вплетал их в расчёт и записывал итог. Дело было небыстрое, и гости спрашивали, зачем это.

«Бумага мокнет, — отвечал он. — Приходят мыши. Молодой писарь переписывает книгу и думает о своём. Изменится одна буква, и никто не заметит: фраза ведь по-прежнему понятная. А число заметит».

Однажды зимой книгу затребовала контора порта. Судно село на мель, и хозяева хотели знать, горела ли лампа. В копии стояло: зажгли в девять. Смотритель помнил, что в семь.

Страницу пересчитали буква за буквой. Число не сошлось. Где-то на странице была ошибка, но где, число не говорило.

Писарь начал сверху. Менял букву, считал всё заново и качал головой. Менял следующую. К полуночи он дошёл до третьей строки, а страница была длинная.

Смотритель посмотрел на это и попросил оба числа: то, что внизу страницы, и то, что получилось сейчас. Сравнил их, подумал минуту и открыл тонкую книжечку с таблицами.

«Строка четырнадцать, — сказал он. — Первое слово после запятой».
` : `The lamp in the tower was lit at dusk. The keeper wrote the hour into the book, then the wind, then the height of the tide. He had done so every evening for nineteen years.

At the bottom of the page he added one more thing: a number. He took letter after letter, worked them into a sum and wrote down the result. It was slow work, and visitors asked what it was for.

“Paper gets wet,” he said. “Mice come. A young clerk copies the book and thinks of something else. One letter changes and nobody notices, because the sentence still makes sense. The number notices.”

One winter the harbour office sent for the book. A ship had run aground, and its owners wanted to know whether the lamp had been burning. The copy said that it was lit at nine. The keeper remembered seven.

They did the sum for that page again, letter by letter. The number did not fit. Somewhere on the page there was a mistake, but the number did not say where.

The clerk began at the top. He changed one letter, did the whole sum again and shook his head. He changed the next. By midnight he had reached the third line, and it was a long page.

The keeper watched him for a while. Then he asked for both numbers, the one at the bottom of the page and the one they had just worked out. He compared them, thought for a minute and opened a thin booklet full of tables.

“Line fourteen,” he said. “The first word after the comma.”
`;
const N = RU ? { ok: ['прочти-меня.txt', 'С этим файлом всё в порядке.\n'], note: 'записка.txt', page: 'маяк.txt', photo: 'чип.jpg' } : { ok: ['read-me.txt', 'Nothing is wrong with this file.\n'], note: 'note.txt', page: 'lighthouse.txt', photo: 'chip.jpg' };
const first = { name: N.ok[0], text: N.ok[1] };
export const SAMPLES = { note: [first, { name: N.note, text: RU ? 'Жду в 12:00.' : 'See you at noon.' }], page: [first, { name: N.page, text: page }], packed: [first, { name: N.page, text: page }], photo: [first, { name: N.photo }], two: [first, { name: N.page, text: page }] };
export const LINE = RU ? 'Лампу на маяке зажгли в сумерках.' : 'The lamp in the tower was lit at dusk.';
/** Two lines with nothing in common except their length in bytes. */
export const PAIR = RU ? ['Лампу зажгли в сумерках', 'Хлеб, соль и три верёвки'] : ['The lamp was lit at dusk.', 'Bread, salt and two ropes'];
