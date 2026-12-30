// VERAQIS Code — one plain sentence about an error, in the language of the page. The engine's own report is always shown as
// well: this only says what it means and what to try. Rules are tried from top to bottom; {1}, {2} are the groups of a match,
// they and everything in `backticks` are shown as code.

const PY = [
  // ---- the program cannot be read
  ['TabError', /./, 'Tabs and spaces are mixed at the start of the lines. Use spaces only.', 'В начале строк смешаны табуляция и пробелы. Используй только пробелы.'],
  ['IndentationError', /expected an indented block/, 'The lines that belong to the line with the colon must be shifted to the right: put 4 spaces in front of them.', 'Строки, которые относятся к строке с двоеточием, нужно сдвинуть вправо: поставь перед ними 4 пробела.'],
  ['IndentationError', /unexpected indent/, 'This line is shifted to the right, but nothing above asks for it. Remove the spaces at its start.', 'Эта строка сдвинута вправо, хотя выше для этого нет причины. Убери пробелы в её начале.'],
  ['IndentationError', /./, 'The start of this line does not line up with any line above. Lines of one block need the same number of spaces.', 'Отступ этой строки не совпадает ни с одной строкой выше. У строк одного блока должно быть одинаковое число пробелов.'],
  ['SyntaxError', /^'(.)' was never closed/, 'The bracket {1} on this line was opened but never closed. Add its pair.', 'Скобка {1} в этой строке открыта, но не закрыта. Добавь ей пару.'],
  ['SyntaxError', /^unmatched '(.)'/, 'The closing bracket {1} has no opening one. Remove it or add its pair.', 'Для закрывающей скобки {1} нет открывающей. Убери её или добавь пару.'],
  ['SyntaxError', /closing parenthesis '(.)' does not match opening parenthesis '(.)'/, 'The brackets do not match: {2} was opened, but {1} closes it.', 'Скобки не совпадают: открыта {2}, а закрывает её {1}.'],
  ['SyntaxError', /unterminated .*string/, 'A text in quotes has no closing quote.', 'У текста в кавычках нет закрывающей кавычки.'],
  ['SyntaxError', /expected ':'/, 'A colon `:` is missing at the end of this line.', 'В конце этой строки не хватает двоеточия `:`.'],
  ['SyntaxError', /Missing parentheses in call to '(\w+)'/, '{1} needs brackets: `{1}(…)`.', 'После {1} нужны скобки: `{1}(…)`.'],
  ['SyntaxError', /Maybe you meant '=='/, 'One sign `=` stores a value. To compare two values, write `==` (two signs).', 'Один знак `=` записывает значение. Чтобы сравнить два значения, пиши `==` (два знака).'],
  ['SyntaxError', /cannot assign to/, 'On the left of `=` there must be a name, as in `x = 5`.', 'Слева от `=` должно стоять имя, например `x = 5`.'],
  ['SyntaxError', /invalid (?:non-printable )?character '?(.+?)'? \(?U\+|invalid character '(.+?)'/, 'There is a character here that Python does not use, often a curly quote “ ” or a long dash copied from a text. Type it on the keyboard instead.', 'Здесь стоит символ, которого в Python нет: часто это кавычки « » или длинное тире, скопированные из текста. Набери их на клавиатуре.'],
  ['SyntaxError', /forgot a comma/, 'Something is missing between two values here, most often a comma.', 'Между двумя значениями чего-то не хватает, чаще всего запятой.'],
  ['SyntaxError', /leading zeros/, 'A whole number cannot start with 0. Write `7`, not `07`.', 'Целое число не может начинаться с 0. Пиши `7`, а не `07`.'],
  ['SyntaxError', /invalid (?:decimal|binary|hexadecimal|octal) literal|invalid digit/, 'A number and letters are glued together here. A name cannot start with a digit.', 'Здесь слиплись цифры и буквы. Имя не может начинаться с цифры.'],
  ['SyntaxError', /'return' outside function/, '`return` works only inside a function, in the lines shifted under `def`.', '`return` работает только внутри функции — в строках, сдвинутых под `def`.'],
  ['SyntaxError', /'(break|continue)' (?:outside|not properly)/, '{1} works only inside a loop.', '{1} работает только внутри цикла.'],
  ['SyntaxError', /./, 'Python cannot read this line. Look here and one line above for a missing bracket, quote, comma or colon.', 'Python не может прочитать эту строку. Поищи здесь и строкой выше пропущенную скобку, кавычку, запятую или двоеточие.'],
  // ---- names
  ['UnboundLocalError', /variable '(.+?)'/, 'Inside the function the name {1} is used before it gets a value there.', 'Внутри функции имя {1} используется раньше, чем получает там значение.'],
  ['NameError', /name '(.+?)'/, 'Python does not know the name {1}. Check the spelling, capital letters included, or give it a value above this line.', 'Python не знает имени {1}. Проверь, нет ли опечатки (большие и маленькие буквы различаются), или задай ему значение выше.'],
  // ---- types
  ['TypeError', /can only concatenate str \(not "(\w+)"\)/, 'The sign `+` cannot join text and a value of type {1}. Turn the value into text first: `str(…)`.', 'Знак `+` не может соединить текст и значение типа {1}. Сначала преврати значение в текст: `str(…)`.'],
  ['TypeError', /unsupported operand type\(s\) for (\S+)(?: or \S+)?: '(.+?)' and '(.+?)'/, 'The operation {1} does not work between the types {2} and {3}. Convert one of them first, for example with `int(…)` or `str(…)`.', 'Операция {1} не работает между типами {2} и {3}. Сначала преобразуй одно из значений, например через `int(…)` или `str(…)`.'],
  ['TypeError', /not supported between instances of '(.+?)' and '(.+?)'/, 'Values of the types {1} and {2} cannot be compared. If one of them came from `input()`, turn it into a number: `int(…)`.', 'Значения типов {1} и {2} нельзя сравнить. Если одно из них пришло из `input()`, преврати его в число: `int(…)`.'],
  ['TypeError', /missing \d+ required/, 'The function was called with fewer values than it needs.', 'Функции передали меньше значений, чем ей нужно.'],
  ['TypeError', /takes .* arguments? (?:but|\()/, 'The function was called with a different number of values than it accepts.', 'Функции передали не столько значений, сколько она принимает.'],
  ['TypeError', /unexpected keyword argument '(.+?)'/, 'The function has no parameter called {1}.', 'У функции нет параметра с именем {1}.'],
  ['TypeError', /'(.+?)' object is not callable/, 'There are brackets after something that is not a function (its type is {1}). Perhaps a variable has the same name as a function.', 'Скобки стоят после значения, которое не функция (его тип — {1}). Возможно, переменная названа так же, как функция.'],
  ['TypeError', /'NoneType'/, 'The value here is `None`, that is “nothing”. Often a function has no `return`, so it gives nothing back.', 'Значение здесь — `None`, то есть «ничего». Часто это значит, что в функции нет `return` и она ничего не вернула.'],
  ['TypeError', /'(.+?)' object is not subscriptable/, 'Square brackets take an item out of a list, a text or a dictionary, but this value has the type {1}.', 'Квадратные скобки достают элемент из списка, текста или словаря, а у этого значения тип {1}.'],
  ['TypeError', /'(str|tuple)' object does not support item assignment/, 'A value of type {1} cannot be changed piece by piece. Build a new one instead.', 'Значение типа {1} нельзя менять по частям. Собери вместо него новое.'],
  ['TypeError', /'(.+?)' object is not iterable/, '`for` needs something to walk through: a list, a text or `range(…)`. This value has the type {1}.', 'Циклу `for` нужно то, что можно перебирать: список, текст или `range(…)`. У этого значения тип {1}.'],
  ['TypeError', /'(.+?)' has no len|object of type '(.+?)' has no len/, '`len(…)` counts the items of a list or the letters of a text. This value has neither.', '`len(…)` считает элементы списка или буквы текста. У этого значения нет ни того, ни другого.'],
  ['TypeError', /./, 'An operation got a value of the wrong type, for example a text instead of a number.', 'Операция получила значение не того типа, например текст вместо числа.'],
  // ---- values
  ['JSONDecodeError', /./, 'This text is not valid JSON.', 'В этом тексте JSON записан с ошибкой.'],
  ['ValueError', /invalid literal for int\(\) with base (\d+): (.+)|could not convert string to float: (.+)/, 'This text is not a number, so it cannot be converted: {2}{3}', 'Этот текст — не число, поэтому его нельзя преобразовать: {2}{3}'],
  ['ValueError', /values to unpack/, 'The number of names on the left of `=` differs from the number of values on the right.', 'Слева от `=` имён не столько, сколько значений справа.'],
  ['ValueError', /is not in list|substring not found|not in tuple/, 'The value you are looking for is not there. Check with `in` first.', 'Такого значения там нет. Сначала проверь через `in`.'],
  ['UnicodeError', /./, 'A character does not fit into the chosen encoding. `utf-8` can hold them all.', 'В выбранной кодировке такого символа нет. В `utf-8` есть все.'],
  ['ValueError', /./, 'The type is right, but the function cannot work with this value.', 'Тип подходит, но с таким значением функция работать не может.'],
  ['ZeroDivisionError', /./, 'Division by zero. Check the divisor before you divide.', 'Деление на ноль. Проверь делитель до того, как делить.'],
  ['IndexError', /./, 'There is no item with this number. Counting starts at 0, so the last item has the number `len(…) − 1`.', 'Элемента с таким номером нет. Счёт начинается с 0, поэтому номер последнего элемента — `len(…) − 1`.'],
  ['KeyError', /([\s\S]+)/, 'The dictionary has no key {1}. Check the spelling, or ask with `in` first.', 'В словаре нет ключа {1}. Проверь написание или сначала узнай через `in`, есть ли он там.'],
  ['AttributeError', /'NoneType' object has no attribute '(.+?)'/, 'The value before `.{1}` is `None`, that is “nothing”. Often a function did not return anything.', 'Значение перед `.{1}` — `None`, то есть «ничего». Часто это значит, что функция ничего не вернула.'],
  ['AttributeError', /(?:'(.+?)' object|module '(.+?)') has no attribute '(.+?)'/, '{1}{2} has nothing called {3}. Check the spelling.', 'У {1}{2} нет ничего с именем {3}. Проверь написание.'],
  // ---- limits of this place
  ['ModuleNotFoundError', /'(turtle|tkinter|pygame|curses)/, 'There is no {1} here: programs with windows and drawings do not run in this sandbox. Text programs do.', 'Модуля {1} здесь нет: программы с окнами и рисунками в этой песочнице не работают. Текстовые — работают.'],
  ['ModuleNotFoundError', /'(.+?)'/, 'There is no module {1} here. You have Python’s own library (`math`, `random`, `datetime`, `hashlib` and so on), without extra packages.', 'Модуля {1} здесь нет. Доступна стандартная библиотека Python (`math`, `random`, `datetime`, `hashlib` и так далее), без дополнительных пакетов.'],
  ['ImportError', /cannot import name '(.+?)'/, 'The module has nothing called {1}. Check the spelling.', 'В модуле нет ничего с именем {1}. Проверь написание.'],
  ['RecursionError', /./, 'The function keeps calling itself. It needs a case in which it returns an answer without calling itself again.', 'Функция вызывает сама себя без остановки. Нужен случай, в котором она возвращает ответ и больше себя не вызывает.'],
  ['EOFError', /./, '`input()` is waiting for a line, but the “Input” box has no more lines. Add one line for every `input()`.', '`input()` ждёт строку, но в поле «Ввод» строки закончились. Добавь по одной строке на каждый `input()`.'],
  ['MemoryError', /./, 'The program asked for more memory than there is.', 'Программа попросила больше памяти, чем есть.'],
  ['OverflowError', /./, 'The number is too large for this operation.', 'Число слишком велико для этой операции.'],
  ['AssertionError', /./, '`assert` checks that something is true, and it was not.', '`assert` проверяет, что условие верно, а оно оказалось неверным.'],
  ['FileNotFoundError', /./, 'There is no such file. Every run starts with an empty folder, so the program has to create the file first.', 'Такого файла нет. Каждый запуск начинается с пустой папки, поэтому файл сначала нужно создать в самой программе.'],
  ['OSError', /unreachable|urlopen|getaddrinfo|resolution|emscripten|not supported|refused/, 'There is no network and there are no other programs in this sandbox.', 'В этой песочнице нет сети и других программ.'],
  ['RuntimeError', /start new thread/, 'Threads do not run in this sandbox: a program does one thing at a time.', 'Потоки в этой песочнице не работают: программа может делать только одно дело за раз.'],
];

const JS = [
  ['ImportBlocked', /./, 'There is no network in this sandbox, so `import(…)` is switched off. The word `import` with a bracket after it is not accepted even inside a text or a comment.', 'В этой песочнице нет сети, поэтому `import(…)` отключён. Слово `import` со скобкой после него не принимается даже внутри текста или комментария.'],
  ['EvalError', /./, 'This sandbox runs only the program you see: turning text into new code (`eval`, `Function`) is switched off.', 'Песочница запускает только ту программу, которую ты видишь: превращать текст в новый код (`eval`, `Function`) здесь нельзя.'],
  ['EOFError', /./, '`input()` is waiting for a line, but the “Input” box has no more lines. Add one line for every `input()`.', '`input()` ждёт строку, но в поле «Ввод» строки закончились. Добавь по одной строке на каждый `input()`.'],
  ['SyntaxError', /JSON/, 'This text is not valid JSON.', 'В этом тексте JSON записан с ошибкой.'],
  ['SyntaxError', /import statement|declarations may only appear|Unexpected token 'export'|Unexpected keyword 'export'/, '`import` and `export` connect several files. Here a program is a single file and has only the language itself.', '`import` и `export` связывают несколько файлов. Здесь программа — один файл, и доступен только сам язык.'],
  ['SyntaxError', /after argument list/, 'A closing bracket `)` is missing here, or a comma between two values.', 'Здесь не хватает закрывающей скобки `)` или запятой между двумя значениями.'],
  ['SyntaxError', /already been declared|redeclaration of|Cannot declare/, 'This name is declared twice. Write `let` or `const` only the first time.', 'Это имя объявлено дважды. `let` или `const` пишут только в первый раз.'],
  ['SyntaxError', /Missing initializer in const|missing = in const/, 'A `const` needs its value at once: `const x = 5`.', 'Для `const` значение нужно сразу: `const x = 5`.'],
  ['SyntaxError', /await is only valid|await/, '`await` works only inside a function marked `async`.', '`await` работает только внутри функции с пометкой `async`.'],
  ['SyntaxError', /left-hand side/, 'On the left of `=` there must be a name, as in `x = 5`. To compare two values, write `===`.', 'Слева от `=` должно стоять имя, например `x = 5`. Чтобы сравнить два значения, пиши `===`.'],
  ['SyntaxError', /Invalid or unexpected token|unterminated|not terminated|illegal character/i, 'A closing quote is missing, or there is a character JavaScript does not use, such as a curly quote “ ” copied from a text.', 'Не хватает закрывающей кавычки, или здесь стоит символ, которого в JavaScript нет: например, кавычки « », скопированные из текста.'],
  ['SyntaxError', /end of (?:input|script)|Unexpected (?:EOF|end)/i, 'The program ends too early: a bracket or a quote was opened but not closed.', 'Программа закончилась слишком рано: какая-то скобка или кавычка открыта, но не закрыта.'],
  ['SyntaxError', /Unexpected (?:identifier|token) '(.+)'$/, 'JavaScript did not expect {1} here. Look just before it for a missing bracket, comma, quote or sign.', 'JavaScript не ждал здесь {1}. Посмотри прямо перед этим местом: не пропущены ли скобка, запятая, кавычка или знак.'],
  ['SyntaxError', /./, 'JavaScript cannot read this line. Look here and one line above for a missing bracket, quote or comma.', 'JavaScript не может прочитать эту строку. Поищи здесь и строкой выше пропущенную скобку, кавычку или запятую.'],
  ['ReferenceError', /^(?:Can't find variable: )?(print)\b/, 'JavaScript itself has no `print()`. To print, write `console.log(…)`.', 'В самом JavaScript нет `print()`. Чтобы напечатать, пиши `console.log(…)`.'],
  ['ReferenceError', /^(?:Can't find variable: )?(input)\b/, 'JavaScript itself has no `input()`. In a task the values come in as function parameters.', 'В самом JavaScript нет `input()`. В задаче значения приходят как параметры функции.'],
  ['ReferenceError', /^(?:Can't find variable: )?(document|window|alert|prompt|confirm|location)\b/, 'There is no {1} here: the program runs on its own, without a web page. Print with `console.log(…)`.', 'Здесь нет {1}: программа работает сама по себе, без веб-страницы. Печатай через `console.log(…)`.'],
  ['ReferenceError', /^(?:Can't find variable: )?(fetch|XMLHttpRequest|WebSocket|EventSource|importScripts|navigator|Worker|localStorage|sessionStorage|indexedDB|caches)\b/, 'There is no {1} in this sandbox: programs here cannot use the network or the browser’s storage.', 'В этой песочнице нет {1}: программам недоступны ни сеть, ни хранилище браузера.'],
  ['ReferenceError', /^(?:Can't find variable: )?(require|process|module|exports|Buffer|__dirname)\b/, '{1} belongs to Node.js, not to the language itself, so it is not here.', '{1} — это часть Node.js, а не самого языка, поэтому здесь его нет.'],
  ['ReferenceError', /^await\b/, '`await` with a bracket right after it is read as a call of a function named await. Store the value first: `const p = …; await p;`', 'Если сразу после `await` стоит скобка, это читается как вызов функции с именем await. Сначала сохрани значение: `const p = …; await p;`'],
  ['ReferenceError', /before initialization|lexical declaration '(.+?)'|uninitialized variable/, 'The variable is used above the line that declares it. Move the declaration up.', 'Переменная используется выше строки, где она объявлена. Перенеси объявление наверх.'],
  ['ReferenceError', /^(?:Can't find variable: )?([^\s]+?)(?: is not defined)?$/, 'JavaScript does not know the name {1}. Check the spelling, capital letters included, or declare it above: `let {1} = …`', 'JavaScript не знает имени {1}. Проверь, нет ли опечатки (большие и маленькие буквы различаются), или объяви его выше: `let {1} = …`'],
  ['TypeError', /constant variable|invalid assignment to const|readonly property/, 'A `const` never changes. If the value has to change, declare it with `let`.', '`const` не меняется. Если значение должно меняться, объяви его через `let`.'],
  ['TypeError', /(?:read|set) propert(?:y|ies) of (undefined|null)(?: \((?:reading|setting) '(.+?)'\))?/, 'The value in front of `.{2}` is {1}: nothing has been stored there yet.', 'Значение перед `.{2}` — {1}: туда ещё ничего не записали.'],
  ['TypeError', /can't access property|is (undefined|null)\b|(undefined|null) is not an object/, 'The value in front of the dot is empty: nothing has been stored there yet.', 'Значение перед точкой пустое: туда ещё ничего не записали.'],
  ['TypeError', /^(.+?) is not a function/, '{1} is called like a function, but it is not one. Check the spelling.', '{1} вызывают как функцию, но это не функция. Проверь написание.'],
  ['TypeError', /is not iterable/, '`for … of` needs something to walk through: an array or a text.', 'Циклу `for … of` нужно то, что можно перебирать: массив или текст.'],
  ['TypeError', /BigInt/, 'Big numbers (`10n`) and ordinary ones cannot be mixed in one operation. Write both with `n`, or convert with `BigInt(…)`.', 'Большие числа (`10n`) и обычные нельзя смешивать в одном действии. Пиши оба с `n` или преобразуй через `BigInt(…)`.'],
  ['TypeError', /./, 'An operation got a value of the wrong type.', 'Операция получила значение не того типа.'],
  ['RangeError', /call stack|recursion/, 'The function keeps calling itself. It needs a case in which it returns an answer without calling itself again.', 'Функция вызывает сама себя без остановки. Нужен случай, в котором она возвращает ответ и больше себя не вызывает.'],
  ['InternalError', /recursion/, 'The function keeps calling itself. It needs a case in which it returns an answer without calling itself again.', 'Функция вызывает сама себя без остановки. Нужен случай, в котором она возвращает ответ и больше себя не вызывает.'],
  ['RangeError', /./, 'A number is outside the range that is allowed here.', 'Такое число здесь не подходит: оно слишком большое или слишком маленькое.'],
];

const BRACKET = {
  unclosed: ['The bracket {1} on this line was opened but never closed. Add its pair.', 'Скобка {1} в этой строке открыта, но не закрыта. Добавь ей пару.'],
  extra: ['The closing bracket {1} has no opening one. Remove it or add its pair.', 'Для закрывающей скобки {1} нет открывающей. Убери её или добавь пару.'],
};
const NO_INPUT = ['Nothing is typed in here: in this task the values come in as function parameters, so `input()` has nothing to read.', 'Здесь ничего не вводят с клавиатуры: в этой задаче значения приходят как параметры функции, поэтому `input()` читать нечего.'];

/** error: { name, kinds, message, subject } from the runner. Returns [[text, isCode], …], empty when there is nothing useful to add. */
export function explain(error, lang, ui = 'en', { task = false } = {}) {
  const parts = ([en, ru], groups = []) => (ui === 'ru' ? ru : en).split(/(`[^`]*`|\{\d\})/).filter(Boolean).map((p) => {
    const fill = p.replace(/\{(\d)\}/g, (_, n) => { const g = groups[n] ?? ''; return g.length > 60 ? `${g.slice(0, 60)}…` : g; });
    return /^[`{]/.test(p) ? [fill.replace(/`/g, ''), true] : [fill, false];
  }).filter(([t]) => t);
  const lost = /^(unclosed|extra) (.)$/.exec(error.subject || '');
  if (lang === 'js' && lost) return parts(BRACKET[lost[1]], [, lost[2]]);
  if (task && error.name === 'EOFError') return parts(NO_INPUT);
  for (const kind of lang === 'py' && error.kinds?.length ? error.kinds : [error.name]) {
    for (const [name, re, ...text] of lang === 'py' ? PY : JS) { const m = name === kind && re.exec(error.message || ' '); if (m) return parts(text, m); }
  }
  return [];
}
