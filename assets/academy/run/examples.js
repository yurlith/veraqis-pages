// VERAQIS Code — the example library of the playground. One idea per program, at most 25 short lines, a short output.
// Every program is written once: ⟦English¦Русский⟧ marks the words that differ, so both versions compute the same.
// tools/run_tests/examples_real.mjs runs all of them in a real python3 and node.

export const GROUPS = [
  ['lamps', 'See your program: lamps', 'Программы с лампочками'],
  ['first', 'First steps', 'Первые шаги'],
  ['count', 'How computers count', 'Как считает компьютер'],
  ['crypto', 'Cryptography in toy sizes', 'Криптография в игрушечных размерах'],
  ['quantum', 'Physics and quantum', 'Физика и кванты'],
];

const LIBRARY = [
  { id: 'blink', group: 'lamps', title: ['Blinker', 'Мигалка'], about: ['One lamp: on, off, on, off.', 'Одна лампочка: горит, не горит, горит.'],
    py: `# ⟦Each printed number switches the lamp: 1 is on, 0 is off.¦Печатаешь 1 — лампочка горит, печатаешь 0 — гаснет.⟧
for step in range(6):
    print(1)
    print(0)
`, js: `// ⟦Each printed number switches the lamp: 1 is on, 0 is off.¦Печатаешь 1 — лампочка горит, печатаешь 0 — гаснет.⟧
for (let step = 0; step < 6; step++) {
  console.log(1);
  console.log(0);
}
` },
  { id: 'sos', group: 'lamps', title: ['SOS', 'Сигнал SOS'], about: ['Three short, three long, three short.', 'Три коротких, три длинных, три коротких.'],
    py: `# ⟦A dot is one step of light, a dash is three.¦Точка светит один шаг, тире — три.⟧
signal = "... --- ..."
for sign in signal:
    if sign == ".":
        print(1)
    if sign == "-":
        print(1)
        print(1)
        print(1)
    print(0)
`, js: `// ⟦A dot is one step of light, a dash is three.¦Точка светит один шаг, тире — три.⟧
const signal = "... --- ...";
for (const sign of signal) {
  if (sign === ".") console.log(1);
  if (sign === "-") {
    console.log(1);
    console.log(1);
    console.log(1);
  }
  console.log(0);
}
` },
  { id: 'running', group: 'lamps', title: ['Running light', 'Бегущий огонь'], about: ['Eight lamps, the light runs through them.', 'Восемь лампочек, огонёк бежит по ним.'],
    py: `# ⟦A number lights the lamps it is made of. Doubling moves the light.¦Лампочки показывают число в двоичной записи. Удвоишь его — огонёк сдвинется.⟧
light = 1
while light < 256:
    print(light)
    light = light * 2
`, js: `// ⟦A number lights the lamps it is made of. Doubling moves the light.¦Лампочки показывают число в двоичной записи. Удвоишь его — огонёк сдвинется.⟧
let light = 1;
while (light < 256) {
  console.log(light);
  light = light * 2;
}
` },
  { id: 'lampcount', group: 'lamps', title: ['Counting with lamps', 'Счёт на лампочках'], about: ['From 0 to 15 in binary.', 'Считаем от 0 до 15 в двоичной записи.'],
    py: `# ⟦Watch the lamp on the right: it blinks at every step.¦Следи за правой лампочкой: она мигает на каждом шаге.⟧
for number in range(16):
    print(format(number, "04b"))
`, js: `// ⟦Watch the lamp on the right: it blinks at every step.¦Следи за правой лампочкой: она мигает на каждом шаге.⟧
for (let number = 0; number < 16; number++) {
  console.log(number.toString(2).padStart(4, "0"));
}
` },
  { id: 'hello', group: 'first', title: ['Print', 'Вывести текст и числа'], about: ['Text in quotes, sums without them.', 'Текст — в кавычках, вычисления — без них.'],
    py: `# ⟦A computer reads a program from top to bottom.¦Компьютер читает программу сверху вниз.⟧
print("⟦Hello!¦Привет!⟧")
print(2 + 3)       # ⟦without quotes it calculates¦без кавычек считает⟧
print("2 + 3")     # ⟦in quotes it is just text¦в кавычках это просто текст⟧
`, js: `// ⟦A computer reads a program from top to bottom.¦Компьютер читает программу сверху вниз.⟧
console.log("⟦Hello!¦Привет!⟧");
console.log(2 + 3);     // ⟦without quotes it calculates¦без кавычек считает⟧
console.log("2 + 3");   // ⟦in quotes it is just text¦в кавычках это просто текст⟧
` },
  { id: 'variables', group: 'first', title: ['Variables', 'Переменные'], about: ['A box with a label.', 'Коробка с именем, в которой лежит значение.'],
    py: `# ⟦A variable is a box with a label.¦Переменная — это коробка с надписью.⟧
apples = 5
print("⟦In the box:¦В коробке:⟧", apples)

# ⟦take out 5, add 2, put 7 back¦достаём 5, прибавляем 2, кладём обратно 7⟧
apples = apples + 2
print("⟦Now:¦Стало:⟧", apples)

owner = "⟦Ann¦Аня⟧"       # ⟦text goes in quotes¦текст пишут в кавычках⟧
print("⟦Owner:¦Хозяйка:⟧", owner)
`, js: `// ⟦A variable is a box with a label.¦Переменная — это коробка с надписью.⟧
let apples = 5;
console.log("⟦In the box:¦В коробке:⟧", apples);

// ⟦take out 5, add 2, put 7 back¦достаём 5, прибавляем 2, кладём обратно 7⟧
apples = apples + 2;
console.log("⟦Now:¦Стало:⟧", apples);

const owner = "⟦Ann¦Аня⟧";    // ⟦const: never changes¦const: больше не меняется⟧
console.log("⟦Owner:¦Хозяйка:⟧", owner);
` },
  { id: 'loop', group: 'first', title: ['A loop', 'Цикл'], about: ['Say it once, do it many times.', 'Пишешь один раз, а выполняется много раз.'],
    py: `# ⟦A loop repeats the lines shifted to the right.¦Цикл повторяет строки, сдвинутые вправо.⟧
for n in range(1, 6):      # ⟦n is 1, 2, 3, 4, 5¦n — это 1, 2, 3, 4, 5⟧
    print(n, "x 7 =", n * 7)

total = 0
for n in range(1, 101):
    total = total + n
print("1 + 2 + ... + 100 =", total)
`, js: `// ⟦A loop repeats the lines between { and }.¦Цикл повторяет строки между { и }.⟧
for (let n = 1; n <= 5; n++) {   // ⟦n is 1, 2, 3, 4, 5¦n — это 1, 2, 3, 4, 5⟧
  console.log(n, "x 7 =", n * 7);
}

let total = 0;
for (let n = 1; n <= 100; n++) {
  total = total + n;
}
console.log("1 + 2 + ... + 100 =", total);
` },
  { id: 'condition', group: 'first', title: ['A condition', 'Условие'], about: ['The program chooses.', 'Программа сама выбирает, что выполнить.'],
    py: `# ⟦Only the lines under the first true condition run.¦Выполняются только строки под первым верным условием.⟧
for t in [-5, 8, 25]:
    if t <= 0:
        print(t, "⟦degrees: ice on the road¦градусов: на дороге лёд⟧")
    elif t < 15:
        print(t, "⟦degrees: take a jacket¦градусов: возьми куртку⟧")
    else:
        print(t, "⟦degrees: a T-shirt will do¦градусов: хватит футболки⟧")
`, js: `// ⟦Only the lines under the first true condition run.¦Выполняются только строки под первым верным условием.⟧
for (const t of [-5, 8, 25]) {
  if (t <= 0) {
    console.log(t, "⟦degrees: ice on the road¦градусов: на дороге лёд⟧");
  } else if (t < 15) {
    console.log(t, "⟦degrees: take a jacket¦градусов: возьми куртку⟧");
  } else {
    console.log(t, "⟦degrees: a T-shirt will do¦градусов: хватит футболки⟧");
  }
}
` },
  { id: 'function', group: 'first', title: ['A function', 'Функция'], about: ['A small machine with a name.', 'Кусок программы с именем, который можно вызывать.'],
    py: `# ⟦A small machine: values go in, an answer comes out.¦Функция — маленькая машина: даёшь ей значения, получаешь ответ.⟧
def area(width, height):
    return width * height   # ⟦hands the answer back¦отдаёт ответ⟧

print(area(3, 4))
print(area(10, 2.5))
print(area(3, 4) + area(10, 2.5))
`, js: `// ⟦A small machine: values go in, an answer comes out.¦Функция — маленькая машина: даёшь ей значения, получаешь ответ.⟧
function area(width, height) {
  return width * height;    // ⟦hands the answer back¦отдаёт ответ⟧
}

console.log(area(3, 4));
console.log(area(10, 2.5));
console.log(area(3, 4) + area(10, 2.5));
` },
  { id: 'input', group: 'first', title: ['Input', 'Ввод'], about: ['The program asks, the Input box answers.', 'Программа спрашивает, а ответ берёт из поля «Ввод».'], stdin: [['Ann', '12'], ['Аня', '12']],
    py: `# ⟦input() reads one line from the Input box.¦input() читает одну строку из поля «Ввод».⟧
name = input("⟦Your name: ¦Как тебя зовут? ⟧")
print("⟦Hello,¦Привет,⟧", name + "!")

# ⟦input() gives text, int() makes a number of it¦input() даёт текст, int() делает из него число⟧
number = int(input("⟦A whole number: ¦Целое число: ⟧"))
print(number, "x", number, "=", number * number)
`, js: `// ⟦input() is a helper of this page:¦input() есть только на этой странице:⟧
// ⟦it reads one line from the Input box.¦он читает одну строку из поля «Ввод».⟧
const name = input("⟦Your name: ¦Как тебя зовут? ⟧");
console.log("⟦Hello,¦Привет,⟧", name + "!");

// ⟦Number() makes a number of a text¦Number() делает из текста число⟧
const number = Number(input("⟦A whole number: ¦Целое число: ⟧"));
console.log(number, "x", number, "=", number * number);
` },

  { id: 'binary', group: 'count', title: ['Zeros and ones', 'Нули и единицы: двоичные числа'], about: ['Counting with two digits.', 'Как считать, если есть только две цифры.'],
    py: `# ⟦Two digits are enough. Every place is worth¦Хватает двух цифр. Каждый разряд вдвое⟧
# ⟦twice the one on its right: 8, 4, 2, 1.¦больше соседа справа: 8, 4, 2, 1.⟧
for n in range(9):
    print(n, "=", format(n, "04b"))

value = 0
for digit in "1011":
    value = value * 2 + int(digit)
print("1011 = 8 + 0 + 2 + 1 =", value)
`, js: `// ⟦Two digits are enough. Every place is worth¦Хватает двух цифр. Каждый разряд вдвое⟧
// ⟦twice the one on its right: 8, 4, 2, 1.¦больше соседа справа: 8, 4, 2, 1.⟧
for (let n = 0; n < 9; n++) {
  console.log(n, "=", n.toString(2).padStart(4, "0"));
}

let value = 0;
for (const digit of "1011") {
  value = value * 2 + Number(digit);
}
console.log("1011 = 8 + 0 + 2 + 1 =", value);
` },
  { id: 'text', group: 'count', title: ['Text is numbers', 'Текст — это числа'], about: ['Every letter has a number.', 'У каждой буквы есть номер.'],
    py: `# ⟦A computer keeps letters as numbers. Unicode is¦Компьютер хранит буквы как числа. Unicode —⟧
# ⟦the table where every letter has its number.¦таблица, где у каждой буквы свой номер.⟧
word = "⟦Cat¦Кот⟧"
for letter in word:
    print(letter, ord(letter), format(ord(letter), "b"))

# ⟦the bytes that go into a file¦байты, которые попадут в файл⟧
print(list(word.encode("utf-8")))

# ⟦and back: a number becomes a sign¦и обратно: из числа получаем символ⟧
print(chr(8364))
`, js: `// ⟦A computer keeps letters as numbers. Unicode is¦Компьютер хранит буквы как числа. Unicode —⟧
// ⟦the table where every letter has its number.¦таблица, где у каждой буквы свой номер.⟧
const word = "⟦Cat¦Кот⟧";
for (const letter of word) {
  const number = letter.codePointAt(0);
  console.log(letter, number, number.toString(2));
}

// ⟦the bytes that go into a file¦байты, которые попадут в файл⟧
console.log([...new TextEncoder().encode(word)]);

// ⟦and back: a number becomes a sign¦и обратно: из числа получаем символ⟧
console.log(String.fromCodePoint(8364));
` },
  { id: 'adder', group: 'count', title: ['A half adder', 'Полусумматор'], about: ['Two tiny circuits add two bits.', 'Две крошечные схемы складывают два бита.'],
    py: `# ⟦Two tiny circuits add two bits.¦Две крошечные схемы складывают два бита.⟧
# ⟦The adders in processors are built from them.¦Из них собирают сумматоры в процессорах.⟧
print("a b -> carry sum")
for a in (0, 1):
    for b in (0, 1):
        total = a ^ b    # ⟦XOR: 1 if the bits differ¦XOR: 1, если биты разные⟧
        carry = a & b    # ⟦AND: 1 if both are 1¦AND: 1, если оба равны 1⟧
        print(a, b, "->", carry, "   ", total)
`, js: `// ⟦Two tiny circuits add two bits.¦Две крошечные схемы складывают два бита.⟧
// ⟦The adders in processors are built from them.¦Из них собирают сумматоры в процессорах.⟧
console.log("a b -> carry sum");
for (const a of [0, 1]) {
  for (const b of [0, 1]) {
    const total = a ^ b;   // ⟦XOR: 1 if the bits differ¦XOR: 1, если биты разные⟧
    const carry = a & b;   // ⟦AND: 1 if both are 1¦AND: 1, если оба равны 1⟧
    console.log(a, b, "->", carry, "   ", total);
  }
}
` },
  { id: 'cpu', group: 'count', title: ['A toy processor', 'Игрушечный процессор'], about: ['Four instructions multiply 3 by 4.', 'Четыре команды умножают 3 на 4.'],
    py: `# ⟦Four instructions. It can only add, and still¦Четыре команды. Процессор умеет только складывать,⟧
# ⟦it multiplies 3 by 4.¦и всё же умножает 3 на 4.⟧
program = [
    ("SET", "sum", 0),
    ("SET", "n", 4),
    ("ADD", "sum", 3),
    ("ADD", "n", -1),
    ("JUMP", "n", 2),    # ⟦n is not 0? back to line 2¦n не ноль? назад к строке 2⟧
    ("PRINT", "sum", 0),
]
box = {}                 # ⟦the processor's own boxes¦коробки внутри процессора, регистры⟧
line = 0                 # ⟦which instruction is next¦номер следующей команды⟧
while line < len(program):
    order, name, x = program[line]
    line = line + 1
    if order == "SET":
        box[name] = x
    elif order == "ADD":
        box[name] = box[name] + x
    elif order == "JUMP" and box[name] != 0:
        line = x
    elif order == "PRINT":
        print(name, "=", box[name])
`, js: `// ⟦Four instructions. It can only add, and still¦Четыре команды. Процессор умеет только складывать,⟧
// ⟦it multiplies 3 by 4.¦и всё же умножает 3 на 4.⟧
const program = [
  ["SET", "sum", 0],
  ["SET", "n", 4],
  ["ADD", "sum", 3],
  ["ADD", "n", -1],
  ["JUMP", "n", 2],     // ⟦n is not 0? back to line 2¦n не ноль? назад к строке 2⟧
  ["PRINT", "sum", 0],
];
const box = {};         // ⟦the processor's own boxes¦коробки внутри процессора, регистры⟧
let line = 0;           // ⟦which instruction is next¦номер следующей команды⟧
while (line < program.length) {
  const [order, name, x] = program[line];
  line = line + 1;
  if (order === "SET") box[name] = x;
  if (order === "ADD") box[name] = box[name] + x;
  if (order === "JUMP" && box[name] !== 0) line = x;
  if (order === "PRINT") console.log(name, "=", box[name]);
}
` },

  { id: 'shift', group: 'crypto', title: ['Letter shift', 'Шифр сдвига'], about: ['A very old cipher: the next letter.', 'Очень старый шифр: вместо каждой буквы пишем следующую.'],
    py: `# ⟦Every letter moves one place forward.¦Каждую букву заменяем следующей в алфавите.⟧
# ⟦To read the word, move it back.¦Чтобы прочитать слово, сдвинь буквы обратно.⟧
alphabet = "⟦abcdefghijklmnopqrstuvwxyz¦абвгдеёжзийклмнопрстуфхцчшщъыьэюя⟧"

def shift(word, key):
    result = ""
    for letter in word:
        place = alphabet.index(letter) + key
        # ⟦after the last letter comes the first¦после последней буквы идёт первая⟧
        result = result + alphabet[place % len(alphabet)]
    return result

secret = shift("⟦cat¦кот⟧", 1)
print(secret)
print(shift(secret, -1))
`, js: `// ⟦Every letter moves one place forward.¦Каждую букву заменяем следующей в алфавите.⟧
// ⟦To read the word, move it back.¦Чтобы прочитать слово, сдвинь буквы обратно.⟧
const alphabet = "⟦abcdefghijklmnopqrstuvwxyz¦абвгдеёжзийклмнопрстуфхцчшщъыьэюя⟧";
const size = alphabet.length;

function shift(word, key) {
  let result = "";
  for (const letter of word) {
    const place = alphabet.indexOf(letter) + key;
    // ⟦after the last letter comes the first¦после последней буквы идёт первая⟧
    result = result + alphabet[(place + size) % size];
  }
  return result;
}

const secret = shift("⟦cat¦кот⟧", 1);
console.log(secret);
console.log(shift(secret, -1));
` },
  { id: 'xor', group: 'crypto', title: ['XOR twice', 'XOR: зашифровать и расшифровать'], about: ['The same key locks and opens.', 'Один и тот же ключ и шифрует, и расшифровывает.'],
    py: `# ⟦XOR with the same key twice¦Сделай XOR с одним и тем же ключом два раза,⟧
# ⟦brings the message back.¦и получишь исходное сообщение.⟧
message = 0b10100110
key     = 0b11000011
secret  = message ^ key    # ⟦1 where the bits differ¦1 там, где биты разные⟧
back    = secret ^ key

print(format(message, "08b"), "⟦message¦сообщение⟧")
print(format(key,     "08b"), "⟦key¦ключ⟧")
print(format(secret,  "08b"), "⟦secret¦шифр⟧")
print(format(back,    "08b"), "⟦back again¦снова сообщение⟧")
`, js: `// ⟦XOR with the same key twice¦Сделай XOR с одним и тем же ключом два раза,⟧
// ⟦brings the message back.¦и получишь исходное сообщение.⟧
const message = 0b10100110;
const key     = 0b11000011;
const secret  = message ^ key;   // ⟦1 where the bits differ¦1 там, где биты разные⟧
const back    = secret ^ key;

const bits = (n) => n.toString(2).padStart(8, "0");
console.log(bits(message), "⟦message¦сообщение⟧");
console.log(bits(key), "⟦key¦ключ⟧");
console.log(bits(secret), "⟦secret¦шифр⟧");
console.log(bits(back), "⟦back again¦снова сообщение⟧");
` },
  { id: 'clock', group: 'crypto', title: ['Clock arithmetic', 'Арифметика часов'], about: ['After 12 the hand starts again.', 'После 12 стрелка идёт по новому кругу.'],
    py: `# ⟦After 12 the hand of a clock starts again.¦После 12 стрелка часов идёт по новому кругу.⟧
# ⟦% keeps the remainder; 0 means 12 o'clock.¦% даёт остаток от деления; 0 — это 12 часов.⟧
for hours in [5, 14, 27]:
    print("10 +", hours, "->", (10 + hours) % 12)

# ⟦On a clock with 7 hours the powers of 3 jump¦На часах с 7 делениями степени тройки⟧
# ⟦around. Cryptography makes use of that.¦скачут без порядка. Это нужно криптографии.⟧
print([3 ** n % 7 for n in range(1, 7)])
`, js: `// ⟦After 12 the hand of a clock starts again.¦После 12 стрелка часов идёт по новому кругу.⟧
// ⟦% keeps the remainder; 0 means 12 o'clock.¦% даёт остаток от деления; 0 — это 12 часов.⟧
for (const hours of [5, 14, 27]) {
  console.log("10 +", hours, "->", (10 + hours) % 12);
}

// ⟦On a clock with 7 hours the powers of 3 jump¦На часах с 7 делениями степени тройки⟧
// ⟦around. Cryptography makes use of that.¦скачут без порядка. Это нужно криптографии.⟧
console.log([1, 2, 3, 4, 5, 6].map((n) => 3 ** n % 7));
` },
  { id: 'paint', group: 'crypto', title: ['Mixing paint', 'Обмен ключами: смешиваем краски'], about: ['Two people agree on a secret in the open.', 'Двое договариваются о секрете у всех на виду.'],
    py: `# ⟦Paint is easy to mix and hard to separate.¦Краски легко смешать и трудно разделить.⟧
# ⟦Both get the same colour, and nobody sends it.¦У обоих выходит один цвет, хотя его никто не посылал.⟧
p, g = 23, 5            # ⟦public: everyone may know¦открыто: знают все⟧
anna, boris = 6, 15     # ⟦secret: each keeps one¦секрет: каждый хранит свой⟧

from_anna = g ** anna % p
from_boris = g ** boris % p
print("⟦sent in the open:¦посылают открыто:⟧", from_anna, from_boris)

print("⟦Anna mixes:¦Анна смешивает:⟧", from_boris ** anna % p)
print("⟦Boris mixes:¦Борис смешивает:⟧", from_anna ** boris % p)

# ⟦A toy: the real p has more than 600 digits.¦Это игрушечный пример: в настоящем p больше 600 цифр.⟧
`, js: `// ⟦Paint is easy to mix and hard to separate.¦Краски легко смешать и трудно разделить.⟧
// ⟦Both get the same colour, and nobody sends it.¦У обоих выходит один цвет, хотя его никто не посылал.⟧
const p = 23, g = 5;          // ⟦public: everyone may know¦открыто: знают все⟧
const anna = 6, boris = 15;   // ⟦secret: each keeps one¦секрет: каждый хранит свой⟧

const fromAnna = g ** anna % p;
const fromBoris = g ** boris % p;
console.log("⟦sent in the open:¦посылают открыто:⟧", fromAnna, fromBoris);

console.log("⟦Anna mixes:¦Анна смешивает:⟧", fromBoris ** anna % p);
console.log("⟦Boris mixes:¦Борис смешивает:⟧", fromAnna ** boris % p);

// ⟦A toy: the real p has more than 600 digits.¦Это игрушечный пример: в настоящем p больше 600 цифр.⟧
` },
  { id: 'rsa', group: 'crypto', title: ['Toy RSA', 'Игрушечный RSA'], about: ['One key locks, another one opens.', 'Один ключ запирает, другой открывает.'],
    py: `# ⟦One key locks, another one opens.¦Один ключ запирает, другой открывает.⟧
# ⟦Here n has 4 digits; in a 2048-bit key, 617.¦Здесь в числе n 4 цифры, а в ключе на 2048 бит их 617.⟧
p, q = 61, 53
n = p * q       # ⟦public¦открыто⟧
e = 17          # ⟦public¦открыто⟧

# ⟦secret: easy to find only if you know p and q¦секрет: легко найти, только если знаешь p и q⟧
d = pow(e, -1, (p - 1) * (q - 1))
print("n =", n, "  d =", d)

message = 65
locked = pow(message, e, n)    # ⟦65 to the power e, modulo n¦65 в степени e по модулю n⟧
opened = pow(locked, d, n)
print(message, "->", locked, "->", opened)
`, js: `// ⟦One key locks, another one opens.¦Один ключ запирает, другой открывает.⟧
// ⟦Here n has 4 digits; in a 2048-bit key, 617.¦Здесь в числе n 4 цифры, а в ключе на 2048 бит их 617.⟧
const p = 61, q = 53;
const n = p * q;    // ⟦public¦открыто⟧
const e = 17;       // ⟦public¦открыто⟧

// ⟦secret: easy to find only if you know p and q¦секрет: легко найти, только если знаешь p и q⟧
let d = 1;
while ((d * e) % ((p - 1) * (q - 1)) !== 1) d++;
console.log("n =", n, "  d =", d);

function power(base, times) {    // ⟦multiply, keep the remainder¦умножаем и берём остаток⟧
  let result = 1;
  for (let i = 0; i < times; i++) result = (result * base) % n;
  return result;
}
const message = 65;
const locked = power(message, e);
const opened = power(locked, d);
console.log(message, "->", locked, "->", opened);
` },
  { id: 'hash', group: 'crypto', title: ['A fingerprint of text', 'Хеш: отпечаток текста'], about: ['SHA-256: one letter changes everything.', 'SHA-256: поменяй одну букву, и хеш станет другим.'],
    py: `# ⟦A hash is a fingerprint of a text:¦Хеш — это отпечаток текста:⟧
# ⟦change one letter and all of it changes.¦поменяй одну букву, и он изменится весь.⟧
import hashlib

def fingerprint(text):
    data = text.encode("utf-8")
    return hashlib.sha256(data).hexdigest()

print(fingerprint("⟦cat¦кот⟧")[:32])
print(fingerprint("⟦cut¦кит⟧")[:32])

# ⟦The length is the same for a word and for a book.¦Длина хеша одинаковая и для слова, и для книги.⟧
print(len(fingerprint("⟦cat¦кот⟧")) * 4, "⟦bits¦бит⟧")
`, js: `// ⟦A hash is a fingerprint of a text:¦Хеш — это отпечаток текста:⟧
// ⟦change one letter and all of it changes.¦поменяй одну букву, и он изменится весь.⟧
async function fingerprint(text) {
  const data = new TextEncoder().encode(text);
  // ⟦await: wait until the answer is ready¦await: подождать, пока ответ будет готов⟧
  const hash = await crypto.subtle.digest("SHA-256", data);
  const hex = (byte) => byte.toString(16).padStart(2, "0");
  return [...new Uint8Array(hash)].map(hex).join("");
}

const first = await fingerprint("⟦cat¦кот⟧");
const second = await fingerprint("⟦cut¦кит⟧");
console.log(first.slice(0, 32));
console.log(second.slice(0, 32));

// ⟦The length is the same for a word and for a book.¦Длина хеша одинаковая и для слова, и для книги.⟧
console.log(first.length * 4, "⟦bits¦бит⟧");
` },
  { id: 'passwords', group: 'crypto', title: ['How many passwords?', 'Сколько бывает паролей?'], about: ['Why length beats tricky signs.', 'Почему длина важнее хитрых знаков.'],
    py: `# ⟦Every extra random letter multiplies¦Каждая лишняя случайная буква умножает⟧
# ⟦the number of possible passwords by 26.¦число возможных паролей на 26.⟧
for length in (4, 8, 12, 16):
    print("⟦length¦длина⟧", length, "->", 26 ** length)

tricky = 94 ** 8     # ⟦8 random signs, any on the keyboard¦8 случайных знаков, любых с клавиатуры⟧
long = 26 ** 16      # ⟦16 random small letters¦16 случайных маленьких букв⟧
print("⟦16 letters or 8 tricky signs?¦16 букв или 8 хитрых знаков?⟧")
print("⟦16 letters: more by a factor of¦16 букв: вариантов больше в⟧", long // tricky⟦¦, "раз"⟧)
`, js: `// ⟦Every extra random letter multiplies¦Каждая лишняя случайная буква умножает⟧
// ⟦the number of possible passwords by 26.¦число возможных паролей на 26.⟧
// ⟦The n in 26n marks a number of any size.¦n в записи 26n значит: число любой длины.⟧
for (const length of [4, 8, 12, 16]) {
  const count = 26n ** BigInt(length);
  console.log("⟦length¦длина⟧", length, "->", String(count));
}

// ⟦8 random signs, any on the keyboard¦8 случайных знаков, любых с клавиатуры⟧
const tricky = 94n ** 8n;
// ⟦16 random small letters¦16 случайных маленьких букв⟧
const long = 26n ** 16n;
const more = String(long / tricky);
console.log("⟦16 letters or 8 tricky signs?¦16 букв или 8 хитрых знаков?⟧");
console.log("⟦16 letters: more by a factor of¦16 букв: вариантов больше в⟧", more⟦¦, "раз"⟧);
` },

  { id: 'decay', group: 'quantum', title: ['A qubit runs down', 'Кубит остывает'], about: ['T1: how long state 1 lives.', 'T1: сколько живёт состояние 1.'],
    py: `# ⟦A qubit in state 1 falls back to 0. T1 says¦Кубит из состояния 1 сам падает в 0. T1 говорит,⟧
# ⟦how fast: after T1 only 37% are left.¦как быстро: через время T1 таких лишь 37%.⟧
import math

T1 = 68    # ⟦microseconds, Google's Willow chip, 2024¦микросекунд, чип Google Willow, 2024 год⟧
for t in (0, 17, 34, 68, 136, 204):
    left = math.exp(-t / T1)
    bar = "#" * round(left * 20)
    print(f"{t:4} ⟦us¦мкс⟧ {left:6.1%} {bar}")
`, js: `// ⟦A qubit in state 1 falls back to 0. T1 says¦Кубит из состояния 1 сам падает в 0. T1 говорит,⟧
// ⟦how fast: after T1 only 37% are left.¦как быстро: через время T1 таких лишь 37%.⟧
const T1 = 68;  // ⟦microseconds, Google's Willow chip, 2024¦микросекунд, чип Google Willow, 2024 год⟧

for (const t of [0, 17, 34, 68, 136, 204]) {
  const left = Math.exp(-t / T1);
  const bar = "#".repeat(Math.round(left * 20));
  const percent = (left * 100).toFixed(1).padStart(5);
  console.log(String(t).padStart(4), "⟦us¦мкс⟧", percent + "%", bar);
}
` },
  { id: 'rotation', group: 'quantum', title: ['Turning a qubit', 'Поворот кубита'], about: ['Half a turn makes 1 out of 0.', 'Пол-оборота превращает 0 в 1.'],
    py: `# ⟦A pulse turns a qubit like the hand of a dial:¦Импульс поворачивает кубит, как стрелку:⟧
# ⟦0 degrees is state 0, 180 degrees is state 1.¦0 градусов — состояние 0, 180 — состояние 1.⟧
import math

for angle in (0, 45, 90, 135, 180):
    half = math.radians(angle) / 2
    zero, one = math.cos(half), math.sin(half)   # ⟦amplitudes¦амплитуды⟧
    p0, p1 = zero ** 2, one ** 2     # ⟦squared: chances¦их квадраты: вероятности⟧
    print(f"{angle:3}  P(0) = {p0:.2f}  P(1) = {p1:.2f}")
`, js: `// ⟦A pulse turns a qubit like the hand of a dial:¦Импульс поворачивает кубит, как стрелку:⟧
// ⟦0 degrees is state 0, 180 degrees is state 1.¦0 градусов — состояние 0, 180 — состояние 1.⟧
for (const angle of [0, 45, 90, 135, 180]) {
  const half = (angle * Math.PI) / 180 / 2;
  const zero = Math.cos(half);         // ⟦amplitudes¦амплитуды⟧
  const one = Math.sin(half);
  const p0 = (zero ** 2).toFixed(2);   // ⟦squared: chances¦их квадраты: вероятности⟧
  const p1 = (one ** 2).toFixed(2);
  const name = String(angle).padStart(3);
  console.log(name, " P(0) =", p0, " P(1) =", p1);
}
` },
  { id: 'photons', group: 'quantum', title: ['Heat in a cable', 'Тепло в кабеле'], about: ['Why quantum chips need the cold.', 'Зачем квантовым чипам холод.'],
    py: `# ⟦A warm cable glows with microwaves. Planck's¦Тёплый кабель излучает микроволны. Формула⟧
# ⟦formula counts its thermal photons at 6 GHz.¦Планка даёт число тепловых фотонов на 6 ГГц.⟧
import math

h = 6.62607015e-34    # ⟦Planck constant, J s¦постоянная Планка, Дж с⟧
k = 1.380649e-23      # ⟦Boltzmann constant, J/K¦постоянная Больцмана, Дж/К⟧
f = 6e9               # ⟦hertz¦герц⟧

def photons(T):
    return 1 / (math.exp(h * f / (k * T)) - 1)

print(f"⟦room, 300 K:   ¦комната, 300 К:  ⟧ {photons(300):.4g}")
print(f"⟦fridge, 10 mK: ¦криостат, 10 мК: ⟧ {photons(0.010):.2g}")
`, js: `// ⟦A warm cable glows with microwaves. Planck's¦Тёплый кабель излучает микроволны. Формула⟧
// ⟦formula counts its thermal photons at 6 GHz.¦Планка даёт число тепловых фотонов на 6 ГГц.⟧
const h = 6.62607015e-34;   // ⟦Planck constant, J s¦постоянная Планка, Дж с⟧
const k = 1.380649e-23;     // ⟦Boltzmann constant, J/K¦постоянная Больцмана, Дж/К⟧
const f = 6e9;              // ⟦hertz¦герц⟧

function photons(T) {
  return 1 / (Math.exp((h * f) / (k * T)) - 1);
}

const room = photons(300), cold = photons(0.010);
console.log("⟦room, 300 K:   ¦комната, 300 К:  ⟧", room.toPrecision(4));
console.log("⟦fridge, 10 mK: ¦криостат, 10 мК: ⟧", cold.toPrecision(2));
` },
  { id: 'logical', group: 'quantum', title: ['One good qubit from many', 'Логический кубит: один хороший из многих'], about: ['Error correction: more qubits, fewer errors.', 'Исправление ошибок: больше кубитов — меньше ошибок.'],
    py: `# ⟦Many physical qubits make one logical qubit.¦Из многих физических кубитов делают один логический.⟧
# ⟦Each time the distance d grows by 2,¦Каждый раз, когда расстояние кода d растёт на 2,⟧
# ⟦the error falls 2.14 times.¦ошибка падает в 2,14 раза.⟧
# ⟦Google measured this up to d = 7 (Willow, 2024);¦Google измерил это до d = 7 (Willow, 2024);⟧
# ⟦beyond that it is a forecast.¦дальше — прогноз.⟧
for d in (3, 5, 7, 11, 15, 25):
    qubits = 2 * d * d - 1
    error = 0.030 / 2.14 ** ((d + 1) / 2)
    print(f"d = {d:2} {qubits:5} ⟦qubits, error¦кубитов, ошибка⟧ {error:.1e}")
`, js: `// ⟦Many physical qubits make one logical qubit.¦Из многих физических кубитов делают один логический.⟧
// ⟦Each time the distance d grows by 2,¦Каждый раз, когда расстояние кода d растёт на 2,⟧
// ⟦the error falls 2.14 times.¦ошибка падает в 2,14 раза.⟧
// ⟦Google measured this up to d = 7 (Willow, 2024);¦Google измерил это до d = 7 (Willow, 2024);⟧
// ⟦beyond that it is a forecast.¦дальше — прогноз.⟧
for (const d of [3, 5, 7, 11, 15, 25]) {
  const qubits = String(2 * d * d - 1).padStart(5);
  const error = 0.030 / 2.14 ** ((d + 1) / 2);
  console.log("d =", String(d).padStart(2) + " " + qubits,
    "⟦qubits, error¦кубитов, ошибка⟧", error.toExponential(1));
}
` },
];

const pick = (text, ui) => text.replace(/⟦([^¦⟧]*)¦([^⟧]*)⟧/g, (_, en, ru) => (ui === 'ru' ? ru : en));
/** All examples in one language of the page: [{ id, group, title, about, stdin, py, js }] */
export function examples(ui) {
  const n = ui === 'ru' ? 1 : 0;
  return LIBRARY.map((x) => ({ id: x.id, group: x.group, title: x.title[n], about: x.about[n], stdin: x.stdin ? x.stdin[n] : null, py: pick(x.py, ui), js: pick(x.js, ui) }));
}
