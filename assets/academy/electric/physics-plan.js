// The same bilingual concept is displayed in the lab. A stage may describe future work.
export const plan=T=>[
 [T('Заряд, напряжение и ток','Charge, voltage and current'),
 T('Почему на разомкнутом ключе есть напряжение, хотя ток равен нулю? Измерь напряжение на ключе до и после замыкания. Проверь, что там, где провода расходятся, ток не теряется.','Why can an open switch have voltage but no current? Measure potential difference before and after closing it. Check that current is conserved at each junction.'),T('Опыты 1–4','Experiments 1–4')],
 [T('Работа, мощность и нагрев','Work, power and heating'),
 T('Какая часть энергии источника попадает в нагрузку? Измени сечение медного провода и сравни нагрев за одно и то же время. Проверь, что вся выделившаяся энергия либо осталась в меди, либо ушла в воздух.','How much source energy reaches the load? Change the copper cross-section and compare heating over equal times. Check that heat generated equals energy stored plus energy released to air.'),T('Опыт 5 и медный провод','Experiment 5 and the copper lab')],
 [T('Время и запасённая энергия','Time and stored energy'),
 T('Почему после переключения конденсатор ещё заряжен? Сравни напряжение через время RC с тем, что даёт формула с экспонентой. Потом проверь, почему ток через катушку не меняется скачком.','Why does a capacitor stay charged after switching? Compare its voltage after RC with exponential decay. Then check why current through an inductor cannot jump here.'),T('Опыты с конденсатором и катушкой','RC and RL experiments')],
 [T('Переменный ток и три фазы','AC and three phases'),
 T('Чем пик отличается от действующего значения? Сравни синусоиды. Проверь, что у источника напряжение между фазами в √3 раз больше фазного. Найди сумму токов в симметричной звезде.','How does peak differ from RMS? Compare sine waves. Check the √3 source voltage ratio and the sum of currents in a balanced star.'),T('Опыты 7–11','Experiments 7–11')],
 [T('Перегрузка и защита','Overload and protection'),
 T('Почему короткий импульс и долгая нагрузка нагревают провод по-разному? Чтобы смоделировать автомат, нужны кривые именно этого изделия. По ним проверяют, срабатывает ли он за время, которое указал изготовитель.','Why does a pulse heat differently from a sustained load? A breaker model needs device-specific curves and trip times checked against the manufacturer’s range.'),T('Опыт 6 упрощён · кривые автоматов добавим позже','Experiment 6 simplified · trip curves planned')],
 [T('От поля к машине','From fields to machines'),
 T('Как электрическая энергия становится движением? Измени магнитное поле, переключи реле и проверь баланс мощности трансформатора и двигателя.','How does electricity produce motion? Change the field, switch a relay and check transformer and motor power balances.'),T('Шесть опытов','Six experiments')]
];
