// The same bilingual concept is displayed in the lab. A stage may describe future work.
export const plan=T=>[
 [T('Заряд, напряжение и ток','Charge, voltage and current'),
 T('Почему на разомкнутом ключе есть напряжение, хотя ток равен нулю? Измерь разность потенциалов до и после замыкания. Проверь, что в узле ток не теряется.','Why can an open switch have voltage but no current? Measure potential difference before and after closing it. Check that current is conserved at each junction.'),T('Опыты 1–4','Experiments 1–4')],
 [T('Работа, мощность и нагрев','Work, power and heating'),
 T('Какая часть энергии источника попадает в нагрузку? Измени сечение меди и сравни нагрев за одинаковое время. Проверь, что выделившаяся энергия равна накопленной и отданной воздуху в сумме.','How much source energy reaches the load? Change the copper cross-section and compare heating over equal times. Check that heat generated equals energy stored plus energy released to air.'),T('Опыт 5 и медный провод','Experiment 5 and the copper lab')],
 [T('Время и запасённая энергия','Time and stored energy'),
 T('Почему после переключения конденсатор ещё заряжен? Сравни напряжение через RC с экспонентой. Затем исследуем катушку и непрерывность тока через неё.','Why does a capacitor stay charged after switching? Compare its voltage after RC with exponential decay. Later we will investigate current continuity in an inductor.'),T('RC работает · переходный процесс RL запланирован','RC available · RL transient planned')],
 [T('Переменный ток и три фазы','AC and three phases'),
 T('Чем пик отличается от действующего значения? Сравни синусоиды. Проверь соотношение √3 у источника и сумму токов симметричной звезды.','How does peak differ from RMS? Compare sine waves. Check the √3 source voltage ratio and the sum of currents in a balanced star.'),T('Опыты 7–11','Experiments 7–11')],
 [T('Перегрузка и защита','Overload and protection'),
 T('Почему краткий импульс и длительная нагрузка дают разный нагрев? Для модели автомата нужны кривые конкретного изделия и проверка времени срабатывания в указанном изготовителем диапазоне.','Why does a pulse heat differently from a sustained load? A breaker model needs device-specific curves and trip times checked against the manufacturer’s range.'),T('Опыт 6 упрощён · кривые запланированы','Experiment 6 simplified · trip curves planned')],
 [T('От поля к машине','From fields to machines'),
 T('Как электрическая энергия становится движением? Сначала проверим отношение напряжений трансформатора, затем баланс электрической мощности, потерь и механической работы двигателя.','How does electricity produce motion? First verify the transformer voltage ratio, then reconcile electrical input, losses and mechanical output in a motor.'),T('Запланировано','Planned')]
];
