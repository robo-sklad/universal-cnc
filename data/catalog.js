/*
 * Товары сайта ЧПУ-склад, кроме шпинделей (шпиндели — data/spindles.js).
 * Используется: marketplace.html (карточки), cart.html (артикулы в корзине и в заказе),
 * scripts/build-spindles.js (проверка артикулов и таблица docs/articles.csv).
 *
 * Артикул (поле sku) — постоянный номер товара из 5 цифр, НЕ меняется и НЕ переиспользуется:
 *   1xxxx — станки (оборудование), 2xxxx — шпиндели, 3xxxx — комплектующие, инструмент, расходники, ПО.
 * Новому товару — следующий свободный номер своей группы (у шпинделей скрипт сборки ставит его сам).
 *
 * Массив CATALOG СГЕНЕРИРОВАН из content/catalog/*.json (scripts/sync-content.js) — вручную не правится (станки MACHINES — по-прежнему здесь).
 * Поля товара marketplace: id (ключ корзины, не менять), sku, title, price (₽), cat, desc, [img], [link].
 */
var MACHINES = [
  { id: 'cnc-3040', sku: '10001', slug: 'cnc-3040', title: 'Станок ЧПУ 3040, 1500 Вт', short: 'Настольный фрезерно-гравировальный станок, рабочее поле 300×400×100 мм', price: 199000, cat: 'machines', img: 'equipment-data/cnc-3040/main.jpg', link: 'machines/cnc-3040.html', techLink: 'equipment/cnc-3040.html', description: [
      'Настольный фрезерно-гравировальный станок с ЧПУ. Рабочее поле 300×400×100 мм, шпиндель 1500 Вт с водяным охлаждением.',
      'Управление программой CNCV4 или OpenBuilds CONTROL. Подходит для мастерской и малого производства: дерево, фанера, акрил, ПВХ, алюминий и цветные металлы.'
    ], specs: { workArea: '300 × 400 × 100 мм', spindlePower: '1500 Вт (водяное охлаждение)', rpm: 'до 24 000 об/мин', cooling: 'водяное', drive: 'ШВП (шарико-винтовая передача)', rails: 'профильные рельсы', control: 'программа CNCV4', materials: 'дерево, фанера, акрил, ПВХ, алюминий, цветные металлы', weightPacked: '≈ 52 кг' }, photos: [
      'equipment-data/cnc-3040/main.jpg',
      'equipment-data/cnc-3040/photo-2.jpg',
      'equipment-data/cnc-3040/photo-3.jpg',
      'equipment-data/cnc-3040/photo-4.jpg',
      'equipment-data/cnc-3040/photo-5.jpg',
      'equipment-data/cnc-3040/photo-6.jpg',
      'equipment-data/cnc-3040/photo-7.jpg',
      'equipment-data/cnc-3040/photo-8.jpg',
      'equipment-data/cnc-3040/photo-9.jpg',
      'equipment-data/cnc-3040/photo-10.jpg',
      'equipment-data/cnc-3040/photo-11.jpg'
    ], sections: [
      { id: 'foto', title: 'Фотографии и узлы', paragraphs: [
          'В галерее: общий вид станка, механика (профильные рельсы, шарико-винтовые передачи, Т-образный паз стола), привод оси Z, водоохлаждаемый шпиндель 80 мм, арматура и фиксаторы, схема подключения водяного насоса, мобильное устройство как пульт управления и примеры обработанных изделий. Фото — из карточек этого станка в магазине продавца на Ozon.'
        ] },
      { id: 'razmery-chertezhi', title: 'Размеры и чертежи', paragraphs: [
          'Размеры по данным карточки станка на Ozon (модель 3040, шпиндель 1,5 кВт) и техническому паспорту линейки.'
        ], table: [
          [
            'Рабочее поле (X × Y × Z)',
            '300 × 400 × 100 мм'
          ],
          [
            'Сечение рельс и ШВП (фото Ozon)',
            'X — 25 мм, ШВП 1605; Y — 20 мм, ШВП 1605; Z — 15 мм, ШВП 1204'
          ],
          [
            'Цанга шпинделя',
            'ER11'
          ],
          [
            'Вес с упаковкой',
            '≈ 52 кг'
          ]
        ] },
      { id: 'elektronika', title: 'Электроника и управление', items: [
          { lead: 'Шпиндель:', text: '1500 Вт, водяное охлаждение, до 24 000 об/мин.' },
          { lead: 'Управление:', text: 'программа CNCV4 или OpenBuilds CONTROL, подключение по USB.' },
          { lead: 'Охлаждение:', text: 'водяной насос, устанавливается ниже уровня воды (схема в галерее).' }
        ] }
    ] },
  { id: 'cnc-4060', sku: '10002', slug: 'cnc-4060', title: 'Станок ЧПУ 4060, 1500 Вт', short: 'Настольный фрезерно-гравировальный станок, рабочее поле 400×600×120 мм', price: 239000, cat: 'machines', img: 'equipment-data/cnc-4060/main.jpg', link: 'machines/cnc-4060.html', techLink: 'equipment/cnc-3040.html', description: [
      'Настольный фрезерно-гравировальный станок с ЧПУ. Рабочее поле 400×600×120 мм, шпиндель 1500 Вт с водяным охлаждением.',
      'Управление программой CNCV4 или OpenBuilds CONTROL. Та же линейка, что и станок ЧПУ 3040, с увеличенным рабочим полем.'
    ], specs: { workArea: '400 × 600 × 120 мм', spindlePower: '1500 Вт (водяное охлаждение)', rpm: 'до 24 000 об/мин', cooling: 'водяное', drive: 'ШВП (шарико-винтовая передача)', rails: 'профильные рельсы, двойной привод портала', control: 'программа CNCV4', materials: 'дерево, фанера, акрил, ПВХ, алюминий, цветные металлы', weightPacked: '≈ 62 кг', machineDims: '840 × 650 × 500 мм' }, photos: [
      'equipment-data/cnc-4060/main.jpg',
      'equipment-data/cnc-4060/photo-2.jpg',
      'equipment-data/cnc-4060/photo-3.jpg',
      'equipment-data/cnc-4060/photo-4.jpg',
      'equipment-data/cnc-4060/photo-5.jpg',
      'equipment-data/cnc-4060/photo-6.jpg',
      'equipment-data/cnc-4060/photo-7.jpg',
      'equipment-data/cnc-4060/photo-8.jpg',
      'equipment-data/cnc-4060/photo-9.jpg',
      'equipment-data/cnc-4060/photo-10.jpg'
    ], sections: [
      { id: 'foto', title: 'Фотографии и узлы', paragraphs: [
          'В галерее: общий вид, преимущества конструкции, направляющие — рельсы, привод, ШВП, профиль Т-паз, двойной привод портала, водоохлаждаемый шпиндель 80 мм, схема водяного насоса, реальные фото узлов и таблица параметров модели 4060-15H. Фото — из карточек этого станка в магазине продавца на Ozon.'
        ] },
      { id: 'razmery-chertezhi', title: 'Размеры и чертежи', paragraphs: [
          'Размеры по карточке модели 4060-15H на Ozon и техническому паспорту линейки.'
        ], table: [
          [
            'Рабочее поле (X × Y × Z)',
            '400 × 600 × 120 мм'
          ],
          [
            'Эффективный ход',
            '600 × 400 × 120 мм'
          ],
          [
            'Размеры столешницы',
            '750 × 480 мм'
          ],
          [
            'Внешние габариты',
            '840 × 650 × 500 мм'
          ],
          [
            'Высота портала',
            '100 мм'
          ],
          [
            'Максимальная высота пролёта',
            '90 мм'
          ],
          [
            'Сечение рельс и ШВП',
            'X — 25 мм, ШВП 1605; Y — 20 мм, ШВП 1605; Z — 15 мм, ШВП 1204'
          ],
          [
            'Цанга шпинделя',
            'ER11-A'
          ],
          [
            'Вес с упаковкой',
            '≈ 62 кг'
          ]
        ] },
      { id: 'elektronika', title: 'Электроника и управление', items: [
          { lead: 'Шпиндель:', text: '1,5 кВт, 400 Гц, водяное охлаждение, до 24 000 об/мин.' },
          { lead: 'Привод:', text: 'шаговые двигатели, двойной привод портала, шарико-винтовые передачи.' },
          { lead: 'Питание:', text: '220 В.' },
          { lead: 'Управление:', text: 'программа CNCV4 или OpenBuilds CONTROL.' }
        ] }
    ] },
  { id: 'cnc-6090fx', sku: '10003', slug: 'cnc-6090fx', title: 'Станок ЧПУ 6090FX, 2200 Вт', model: '6090FX-2200FN (600×900 мм) с водяным шпинделем 2,2 кВт', short: 'Настольный фрезерно-гравировальный станок, рабочее поле 600×900×130 мм, серводвигатели с обратной связью и ШВП 2010', price: 559000, cat: 'machines', img: 'equipment-data/cnc-6090fx/main.jpg', link: 'machines/cnc-6090fx.html', techLink: 'equipment-data/cnc-6090fx/passport.html', description: [
      'Настольный высокоточный фрезерно-гравировальный станок с ЧПУ. Рабочее поле 600×900×130 мм, шпиндель 2200 Вт с водяным охлаждением, цанга ER20 под хвостовик до 12,7 мм.',
      'Привод осей — гибридные серводвигатели (60 мм, 3,0 Н·м) с обратной связью и прецизионные ШВП 2010, по всем осям квадратные линейные направляющие 20 мм с удлинёнными каретками. Корпус из авиационного алюминиевого сплава Т6.',
      'Управление — автономный контроллер Weihong / DSP, MACH3 или управляющий промышленный ПК с предустановленной системой ЧПУ (для Weihong входит в комплект). Полное техническое описание — в паспорте (PDF) ниже.'
    ], specs: { workArea: '600 × 900 × 130 мм', spindlePower: '2200 Вт (водяное охлаждение), цанга ER20', rpm: 'от 2 000 до 24 000 об/мин', cooling: 'водяное, две погружные помпы', drive: 'гибридные серводвигатели 3,0 Н·м с обратной связью + ШВП 2010', rails: 'квадратные линейные рельсы 20 мм, усиленные каретки', control: 'Weihong / DSP, MACH3 или промышленный ПК', materials: 'дерево, фанера, МДФ, акрил, ПВХ, алюминий, цветные металлы', weightPacked: '≈ 210 кг (с упаковкой)', machineDims: '1256 × 1048 × 758 мм', packageDims: '1380 × 1100 × 950 мм' }, photos: [
      'equipment-data/cnc-6090fx/main.jpg',
      'equipment-data/cnc-6090fx/photo-2.jpg',
      'equipment-data/cnc-6090fx/photo-3.jpg',
      'equipment-data/cnc-6090fx/photo-4.jpg',
      'equipment-data/cnc-6090fx/photo-5.jpg',
      'equipment-data/cnc-6090fx/photo-6.jpg',
      'equipment-data/cnc-6090fx/photo-7.jpg',
      'equipment-data/cnc-6090fx/photo-8.jpg',
      'equipment-data/cnc-6090fx/photo-9.jpg',
      'equipment-data/cnc-6090fx/photo-10.jpg',
      'equipment-data/cnc-6090fx/photo-11.jpg',
      'equipment-data/cnc-6090fx/photo-12.jpg',
      'equipment-data/cnc-6090fx/photo-13.jpg',
      'equipment-data/cnc-6090fx/photo-14.jpg'
    ], sections: [
      { id: 'foto', title: 'Фотографии и узлы', paragraphs: [
          'В галерее фотографии из технического паспорта 6090FX: общий вид с разных сторон, габаритный чертёж, кабельные цепи и привод портала, шпиндель 2,2 кВт, рабочий стол, вид сзади и упаковка станка.'
        ] },
      { id: 'razmery-chertezhi', title: 'Размеры и чертежи', paragraphs: [
          'Размеры по техническому паспорту 6090FX-2200FN. Габаритный чертёж — в галерее.'
        ], table: [
          [
            'Ход по осям X / Y / Z',
            '600 / 900 / 130 мм'
          ],
          [
            'Клиренс (высота заготовки)',
            '150 мм'
          ],
          [
            'Размер рабочего стола',
            '710 × 1085 мм'
          ],
          [
            'Поворотная 4-я ось A',
            '360° (опция)'
          ],
          [
            'Габариты станка',
            '1256 × 1048 × 758 мм'
          ],
          [
            'Габариты упаковки',
            '1380 × 1100 × 950 мм'
          ],
          [
            'Масса нетто / брутто',
            '170 кг / 210 кг'
          ],
          [
            'Повторяемость позиционирования',
            '≤ 0,015 мм на 200 мм'
          ]
        ] },
      { id: 'elektronika', title: 'Электроника', items: [
          { lead: 'Шпиндель:', text: '2,2 кВт, водяное охлаждение, 2000–24 000 об/мин, цанга ER20.' },
          { lead: 'Двигатели:', text: 'гибридные сервоприводы 60 мм, 3,0 Н·м с обратной связью.' },
          { lead: 'Управление:', text: 'Weihong / MACH3 / автономный DSP-контроллер.' },
          { lead: 'Питание:', text: 'AC 220 В, 50 Гц, мощность 3000 Вт; блок питания Mean Well.' }
        ] }
    ] },
  { id: 'cnc-4040', sku: '10005', slug: 'cnc-4040', title: 'Станок ЧПУ 4040, 2200 Вт', short: 'Настольный фрезерно-гравировальный станок с чугунной станиной, рабочее поле 400×400 мм, шпиндель 2,2 кВт с водяным охлаждением', priceOnRequest: true, cat: 'machines', img: 'equipment-data/cnc-4040/photo-1.jpg', photos: [
      'equipment-data/cnc-4040/photo-1.jpg',
      'equipment-data/cnc-4040/photo-2.jpg',
      'equipment-data/cnc-4040/photo-3.jpg'
    ], link: 'machines/cnc-4040.html', description: [
      'Настольный фрезерно-гравировальный станок с ЧПУ на чугунной станине. Рабочее поле 400×400 мм, шпиндель 2200 Вт с водяным охлаждением (0–24 000 об/мин), цанга ER20.',
      'Оси X/Y/Z на квадратных рельсах 20 мм и ШВП: точность позиционирования 0,02 мм, точность гравировки 0,03 мм. Управление — контроллер Weihong (DSP), команды G-code, совместимость с ArtCAM, Type3, MasterCAM и UG.',
      'Мастерским и рекламным производствам: акрил, ПВХ, МДФ, дерево, композит, алюминий и цветные металлы, гравировка по камню. Чугунная станина держит вибрацию на тяжёлых проходах.'
    ], specs: { workArea: '400 × 400 мм', spindlePower: '2200 Вт, цанга ER20 (водяное охлаждение)', rpm: '0–24 000 об/мин', precision: 'позиционирование 0,02 мм, гравировка 0,03 мм', feedRate: 'до 6 000 мм/мин', cooling: 'водяное, две помпы', drive: 'ШВП, шаговые двигатели', rails: 'квадратные рельсы 20 мм по осям X/Y/Z', control: 'Weihong (DSP), G-code', software: 'ArtCAM, Type3, MasterCAM, UG', materials: 'акрил, ПВХ, МДФ, дерево, композит, алюминий, латунь, камень', power: '220 В, однофазное', weightPacked: '360 кг брутто (340 кг станок)', packageDims: '1080 × 860 × 1530 мм' } },
  { id: 'cnc-6090', sku: '10006', slug: 'cnc-6090', title: 'Станок ЧПУ 6090, 2200 Вт', short: 'Фрезерно-гравировальный станок с чугунной станиной, рабочее поле 600×900 мм, шпиндель 2,2 кВт с водяным охлаждением', priceOnRequest: true, cat: 'machines', img: 'equipment-data/cnc-6090/photo-1.jpg', photos: [
      'equipment-data/cnc-6090/photo-1.jpg',
      'equipment-data/cnc-6090/photo-2.jpg',
      'equipment-data/cnc-6090/photo-3.jpg'
    ], link: 'machines/cnc-6090.html', description: [
      'Фрезерно-гравировальный станок с ЧПУ на чугунной станине. Рабочее поле 600×900 мм, шпиндель 2200 Вт с водяным охлаждением (0–24 000 об/мин), цанга ER20, рабочий стол из нержавеющей стали с Т-пазами.',
      'Оси X/Y/Z на квадратных рельсах 20 мм и ШВП: точность позиционирования 0,03 мм, точность гравировки 0,05 мм. Управление — контроллер Weihong (DSP) или MACH3, команды G-code.',
      'Для рекламных производств и мастерских: акрил, ПВХ, МДФ, дерево, композит, алюминий, латунь, камень. Станок под размер листа 600×900 мм — вывески, таблички, панели, гравировка.'
    ], specs: { workArea: '600 × 900 мм', spindlePower: '2200 Вт, цанга ER20 (водяное охлаждение)', rpm: '0–24 000 об/мин', precision: 'позиционирование 0,03 мм, гравировка 0,05 мм', feedRate: 'до 3 500 мм/мин', cooling: 'водяное, две помпы', drive: 'ШВП, шаговые двигатели', rails: 'квадратные рельсы 20 мм по осям X/Y/Z', control: 'Weihong (DSP) или MACH3, G-code', software: 'ArtCAM, Type3, MasterCAM, UG', materials: 'акрил, ПВХ, МДФ, дерево, композит, алюминий, латунь, камень', power: '220 В, однофазное', weightPacked: '260 кг брутто (240 кг станок)', packageDims: 'уточняется' } },
  { id: 'twotrees-ed1', sku: '10007', slug: 'twotrees-ed1', title: 'Станок ЧПУ TwoTrees ED1, 600 Вт, закрытый корпус', short: 'Настольный станок с ЧПУ в закрытом корпусе: рабочее поле 300×200×120 мм, автосмена 5 инструментов, шпиндель 600 Вт', priceOnRequest: true, cat: 'machines', img: 'equipment-data/twotrees-ed1/photo-1.jpg', photos: [
      'equipment-data/twotrees-ed1/photo-1.jpg',
      'equipment-data/twotrees-ed1/photo-2.jpg',
      'equipment-data/twotrees-ed1/photo-3.jpg'
    ], link: 'machines/twotrees-ed1.html', description: [
      'Настольный фрезерно-гравировальный станок с ЧПУ в полностью закрытом корпусе. Рабочее поле 300×200×120 мм, шпиндель 600 Вт (0–18 000 об/мин), повторяемость позиционирования ±0,01 мм.',
      'Автоматическая смена инструмента на 5 позиций, датчик автоуровня заготовки, встроенная камера и подсветка рабочей зоны, система фильтрации воздуха и пылеудаления. Управление — сенсорный контроллер, CAM-система WeCarver, работа по Wi-Fi, USB и TF-карте.',
      'Закрытый корпус снижает шум и удерживает стружку и пыль — станок рассчитан на учебные аудитории, лаборатории и мастерские, где важны безопасность и чистота. Опционально — поворотная 4-я ось и лазерный модуль.'
    ], specs: { workArea: '300 × 200 × 120 мм', spindlePower: '600 Вт, цанга ER11 (0,5–6 мм)', rpm: '0–18 000 об/мин', precision: 'повторяемость ±0,01 мм', feedRate: 'до 3 000 мм/мин', drive: 'ШВП и рельсовые направляющие, литой алюминиевый корпус', rails: 'рельсовые направляющие по осям X/Y/Z', control: 'сенсорный контроллер, Wi-Fi / USB / TF', software: 'WeCarver CAM, ArtCAM, Fusion 360, Easel, Carveco', materials: 'дерево, фанера, МДФ, акрил, ПВХ, карбон, алюминий, медь, латунь, камень, воск', power: '220 В', machineDims: '630 × 510 × 525 мм', weightPacked: '45 кг (станок); с упаковкой уточняется', packageDims: 'уточняется' } },
  { id: 'xhorse-xm100', sku: '10008', slug: 'xhorse-xm100', title: 'Пятиосевой станок Xhorse3D XM100', short: 'Настольный пятиосевой центр с RTCP и автосменой инструмента — в настольном классе таких единицы', priceOnRequest: true, cat: 'machines', img: 'equipment-data/xhorse-xm100/photo-1.jpg', photos: [
      'equipment-data/xhorse-xm100/photo-1.jpg',
      'equipment-data/xhorse-xm100/photo-2.jpg',
      'equipment-data/xhorse-xm100/photo-3.jpg',
      'equipment-data/xhorse-xm100/photo-4.jpg',
      'equipment-data/xhorse-xm100/photo-5.jpg',
      'equipment-data/xhorse-xm100/photo-6.jpg',
      'equipment-data/xhorse-xm100/photo-7.jpg'
    ], link: 'machines/xhorse-xm100.html', description: [
      'Пятиосевой обрабатывающий центр Xhorse3D Xmachine XM-100 в настольном исполнении: две поворотные оси (A −30…110°, C 360°), кинематика RTCP и скрытый автоматический магазин на 6 инструментов.',
      'Шпиндель 20 000 об/мин с двигателем PMSM и индуктивным энкодером, воздушное охлаждение. Оси X/Y/Z на серводвигателях, линейных направляющих и ШВП; поворотный стол оси C с прямым приводом.',
      'Беспроводной щуп для автоматического центрирования заготовки, автоматическая калибровка осей и автоматическая привязка инструмента. Производитель — Xhorse3D. Цена — по запросу.'
    ], specs: { control: 'ЧПУ-система XMachine-NCS: RTCP, 3+2, сенсорный экран 10″', materials: 'медь, латунь, алюминий, мрамор, нефрит, обсидиан, PC, воск, акрил, дерево', power: '220 В', workArea: 'ход X/Y/Z 156 / 203 / 125 мм; ось A −30…110°, ось C 360°', rpm: '20 000 об/мин', feedRate: 'ускоренный ход X/Y/Z ≥ 4000 мм/мин; оси A/C до 12 об/мин', cooling: 'воздушное', drive: 'серводвигатели, ШВП и линейные направляющие; ось A — гармонический редуктор, ось C — прямой привод', machineDims: '797 × 614 × 580 мм' }, sections: [
      { id: 'razmery-chertezhi', title: 'Размеры и чертежи', paragraphs: [
          'Характеристики и размеры по странице модели XM-100 производителя Xhorse3D. Отдельного чертежа производитель не публикует; размер поворотного стола (100 мм) показан на фото в галерее.'
        ], table: [
          [
            'Габариты станка',
            '797 × 614 × 580 мм'
          ],
          [
            'Ход осей X / Y / Z',
            '156 / 203 / 125 мм'
          ],
          [
            'Ход оси A',
            '−30…110°'
          ],
          [
            'Ход оси C',
            '360°'
          ],
          [
            'Размер поворотного стола',
            '100 мм'
          ],
          [
            'Нагрузка на стол',
            '≤ 10 кг'
          ],
          [
            'Макс. заготовка, 5 осей',
            'цилиндр Ø140 × 120 мм; параллелепипед 110 × 110 × 120 мм'
          ],
          [
            'Макс. заготовка, 3+2',
            '150 × 150 × 120 мм'
          ],
          [
            'Макс. заготовка, 3 оси',
            '150 × 200 × 120 мм'
          ],
          [
            'Масса станка',
            'около 130 кг'
          ]
        ] },
      { id: 'elektronika', title: 'Электроника', items: [
          { lead: 'Система ЧПУ:', text: 'XMachine-NCS: RTCP, 3+2, компенсация ошибок, сенсорный экран 10″ и панель управления с маховиком.' },
          { lead: 'Шпиндель:', text: '20 000 об/мин, двигатель PMSM, индуктивный энкодер, управление по EtherCAT, воздушное охлаждение.' },
          { lead: 'Приводы:', text: 'серводвигатели; ось C — прямой привод с энкодерами.' },
          { lead: 'Магазин:', text: 'скрытый автоматический магазин на 6 инструментов.' },
          { lead: 'Номинальная мощность:', text: '2,2 кВт.' }
        ] }
    ] },
  { id: 'xhorse-xm100-wc', sku: '10009', slug: 'xhorse-xm100-wc', title: 'Пятиосевой станок Xhorse3D XM-100, водяное охлаждение', short: 'Та же пятиосевая база XM100, но со шпинделем на водяном охлаждении — для длинной непрерывной работы', priceOnRequest: true, cat: 'machines', img: 'equipment-data/xhorse-xm100-wc/photo-1.jpg', photos: [
      'equipment-data/xhorse-xm100-wc/photo-1.jpg',
      'equipment-data/xhorse-xm100-wc/photo-2.jpg',
      'equipment-data/xhorse-xm100-wc/photo-3.jpg'
    ], link: 'machines/xhorse-xm100-wc.html', description: [
      'Пятиосевой настольный центр с RTCP и автосменой инструмента, версия с водяным охлаждением шпинделя.',
      'Водяное охлаждение держит температуру при многочасовой обработке алюминия и латуни. Цена и полные характеристики — по запросу.'
    ], specs: { control: 'RTCP, 5 осей, автосмена инструмента', cooling: 'водяное охлаждение шпинделя', materials: 'алюминий, латунь, медь, пластик, дерево', power: '220 В' } },
  { id: 'xhorse-wm100', sku: '10010', slug: 'xhorse-wm100', title: 'Пятиосевой станок Xhorse3D WM100', short: 'Пятиосевой настольный центр WM100 — водяное охлаждение и тот же формат «станок на верстак»', priceOnRequest: true, cat: 'machines', img: 'equipment-data/xhorse-wm100/photo-1.jpg', photos: [
      'equipment-data/xhorse-wm100/photo-1.jpg',
      'equipment-data/xhorse-wm100/photo-2.jpg',
      'equipment-data/xhorse-wm100/photo-3.jpg',
      'equipment-data/xhorse-wm100/photo-4.jpg',
      'equipment-data/xhorse-wm100/photo-5.jpg',
      'equipment-data/xhorse-wm100/photo-6.jpg',
      'equipment-data/xhorse-wm100/photo-7.jpg',
      'equipment-data/xhorse-wm100/photo-8.jpg',
      'equipment-data/xhorse-wm100/photo-9.jpg'
    ], link: 'machines/xhorse-wm100.html', description: [
      'Пятиосевой настольный центр Xhorse3D Xmachine WM-100: одновременная пятиосевая обработка, RTCP и сервоприводный магазин на 6 инструментов.',
      'Высокомоментный шпиндель 1,5 кВт, 20 000 об/мин; двойная система охлаждения — воздух для дерева и пластика, масляный туман для металлов. Лазерный 3D-сканирующий модуль для бесконтактного определения положения заготовки, беспроводной щуп, встроенная камера.',
      'Жёсткая литая рама, самоцентрирующиеся тиски, закрытый корпус со сбором стружки и СОЖ. Производитель — Xhorse3D. Цена — по запросу.'
    ], specs: { control: 'XMachine-NCS, сенсорный экран, панель управления, встроенная камера', cooling: 'двойная система: воздух или масляный туман', power: '100–240 В AC, номинальная мощность 2,2 кВт', workArea: 'ход X/Y/Z 156 / 200 / 125 мм; ось A −30…110°, ось C 360°', spindlePower: '1,5 кВт, высокомоментный мотор-шпиндель', rpm: '20 000 об/мин', precision: 'повторяемость X/Y/Z 0,01 мм; точность RTCP 0,05 мм; позиционирование поворотных осей ±15″', feedRate: 'ускоренный ход X/Y/Z 6000 мм/мин', drive: 'серводвигатели и оптические энкодеры', materials: 'титан, алюминий, нержавеющая сталь, латунь, медь, дерево, POM, ABS, нефрит, карбон, ювелирный воск', machineDims: '797 × 614 × 580 мм', packageDims: '995 × 790 × 795 мм' }, sections: [
      { id: 'razmery-chertezhi', title: 'Размеры и чертежи', paragraphs: [
          'Характеристики и размеры по таблице спецификаций WM-100 производителя Xhorse3D.'
        ], table: [
          [
            'Габариты станка',
            '797 × 614 × 580 мм'
          ],
          [
            'Габариты упаковки',
            '995 × 790 × 795 мм'
          ],
          [
            'Ход осей X / Y / Z',
            '156 / 200 / 125 мм'
          ],
          [
            'Ход оси A',
            '−30…110°'
          ],
          [
            'Ход оси C',
            '360°'
          ],
          [
            'Размер рабочего стола',
            '150 мм'
          ],
          [
            'Нагрузка на стол',
            '≤ 12 кг'
          ],
          [
            'Макс. диаметр инструмента',
            '6 мм'
          ],
          [
            'Рабочая зона, 5 осей одновременно',
            'параллелепипед 110 × 110 × 120 мм; цилиндр Ø140 × 120 мм'
          ],
          [
            'Рабочая зона, 3+2',
            '150 × 150 × 120 мм'
          ],
          [
            'Рабочая зона, 3 оси',
            '150 × 200 × 120 мм'
          ],
          [
            'Масса нетто / брутто',
            'около 130 кг / около 200 кг'
          ]
        ] },
      { id: 'elektronika', title: 'Электроника', items: [
          { lead: 'Система ЧПУ:', text: 'XMachine-NCS, сенсорный экран и панель управления (фото в галерее).' },
          { lead: 'Шпиндель:', text: '1,5 кВт, 20 000 об/мин, номинальный момент 0,6 Н·м, максимальный 1,3 Н·м.' },
          { lead: 'Приводы:', text: 'серводвигатели и оптические энкодеры; максимальная скорость оси A 18 об/мин, оси C 180 об/мин.' },
          { lead: 'Магазин:', text: 'сервоприводный магазин на 6 инструментов.' },
          { lead: 'Позиционирование:', text: 'лазерное сканирование, беспроводной щуп, привязка инструмента.' },
          { lead: 'Питание:', text: '100–240 В AC, номинальная мощность 2,2 кВт.' }
        ] }
    ] },
  { id: 'pocket-nc-zy120', sku: '10011', slug: 'pocket-nc-zy120', title: 'Пятиосевой станок Pocket NC ZY120', short: 'Компактный пятиосевик формата Pocket NC — самый маленький способ получить пять осей на столе', priceOnRequest: true, cat: 'machines', img: 'equipment-data/pocket-nc-zy120/photo-1.jpg', photos: [
      'equipment-data/pocket-nc-zy120/photo-1.jpg',
      'equipment-data/pocket-nc-zy120/photo-2.jpg',
      'equipment-data/pocket-nc-zy120/photo-3.jpg'
    ], link: 'machines/pocket-nc-zy120.html', description: [
      'Настольный пятиосевой станок в формате Pocket NC: две поворотные оси в компактном корпусе, обработка мелких точных деталей.',
      'Подходит для ювелирки, мелкой механики, прототипов и обучения пятиосевой обработке. Цена и характеристики — по запросу.'
    ], specs: { control: '5 осей, RTCP', materials: 'алюминий, латунь, воск, пластик, дерево', power: '220 В' } },
  { id: 'desktop-5ax-rtcp', sku: '10013', slug: 'desktop-5ax-rtcp', title: 'Пятиосевой станок RTCP 3+2, настольный', short: 'Настольный пятиосевик с RTCP и отслеживанием вершины инструмента — под сложные мелкие детали', priceOnRequest: true, cat: 'machines', img: 'equipment-data/desktop-5ax-rtcp/photo-1.jpg', photos: [
      'equipment-data/desktop-5ax-rtcp/photo-1.jpg',
      'equipment-data/desktop-5ax-rtcp/photo-2.jpg',
      'equipment-data/desktop-5ax-rtcp/photo-3.jpg'
    ], link: 'machines/desktop-5ax-rtcp.html', description: [
      'Пятиосевой настольный станок с RTCP и режимом 3+2: наклонно-поворотный модуль и коррекция вершины инструмента.',
      'Для деталей, которые нельзя обработать за три оси: каналы, поднутрения, сложные профили. Цена и характеристики — по запросу.'
    ], specs: { control: 'RTCP, 3+2, 5 осей', power: '220 В' } },
  { id: 'zhuotian-t20', sku: '10014', slug: 'zhuotian-t20', title: 'Пятиосевой станок Zhuotian T20', short: 'Пять осей, сухая и мокрая обработка, магазин на 12 инструментов — зуботехника и мелкая ювелирка', priceOnRequest: true, cat: 'machines', img: 'equipment-data/zhuotian-t20/photo-1.jpg', photos: [
      'equipment-data/zhuotian-t20/photo-1.jpg',
      'equipment-data/zhuotian-t20/photo-2.jpg',
      'equipment-data/zhuotian-t20/photo-3.jpg',
      'equipment-data/zhuotian-t20/photo-4.jpg',
      'equipment-data/zhuotian-t20/photo-5.jpg',
      'equipment-data/zhuotian-t20/photo-6.jpg',
      'equipment-data/zhuotian-t20/photo-7.jpg',
      'equipment-data/zhuotian-t20/photo-8.jpg',
      'equipment-data/zhuotian-t20/photo-9.jpg',
      'equipment-data/zhuotian-t20/photo-10.jpg',
      'equipment-data/zhuotian-t20/photo-11.jpg'
    ], link: 'machines/zhuotian-t20.html', description: [
      'Пятиосевой зуботехнический станок Zotion (Zhuotian) T20: сухая и мокрая обработка на одном станке, магазин на 12 инструментов, шпиндель до 60 000 об/мин.',
      'Материалы: цирконий, воск, ПММА, PEEK, стеклокерамика, титановые премил-абатменты. Автоматическая калибровка, продолжение обработки после отключения питания, фрезерование под 90°.',
      'Требуется сжатый воздух без масла и воды. Производитель — Zotion. Цена — по запросу.'
    ], specs: { control: '5 осей, магазин на 12 инструментов, команды NC, встроенная панель', materials: 'цирконий, воск, ПММА, композиты, пластик', power: '220 В', workArea: 'ось A 360°, ось B +25…135°; диски диаметром 98 мм', spindlePower: '850 Вт', rpm: '60 000 об/мин', cooling: 'сухая и мокрая обработка' }, sections: [
      { id: 'razmery-chertezhi', title: 'Размеры и чертежи', paragraphs: [
          'Характеристики по странице модели T20 производителя Zotion. Диапазоны поворота осей A и B показаны на схеме в галерее; схема автокалибровки — рядом.',
          'У производителя есть модификации T20D (сухая) и T20W (мокрая); их габариты приведены для справки и могут отличаться от базовой T20.'
        ], table: [
          [
            'Модель',
            'T20'
          ],
          [
            'Число осей',
            '5'
          ],
          [
            'Режим обработки',
            'сухая и мокрая'
          ],
          [
            'Диапазон поворота',
            'ось A: 360°; ось B: +25…135°'
          ],
          [
            'Магазин инструментов',
            '12 позиций'
          ],
          [
            'Заготовка',
            'диски диаметром 98 мм (указано для T20D)'
          ],
          [
            'Сжатый воздух',
            'без масла и воды'
          ],
          [
            'Габариты модификаций',
            'T20D (сухая): 420 × 540 × 580 мм; T20W (мокрая): 420 × 500 × 580 мм'
          ],
          [
            'Масса (T20D)',
            '50 кг'
          ]
        ] },
      { id: 'elektronika', title: 'Электроника', items: [
          { lead: 'Шпиндель:', text: '850 Вт, до 60 000 об/мин.' },
          { lead: 'Управление:', text: 'встроенная панель с экраном и кнопками, команды NC-кода.' },
          { lead: 'Функции:', text: 'автоматическая калибровка, память при отключении питания.' },
          { lead: 'Питание:', text: '220 В AC, 50–60 Гц, до 850 Вт.' }
        ] }
    ] },
  { id: 'jingyan-540', sku: '10015', slug: 'jingyan-540', title: 'Вертикальный обрабатывающий центр Jingyan 540', short: 'Настольный сверлильно-фрезерный центр с магазином на 8 инструментов — под металл и пресс-формы', priceOnRequest: true, cat: 'machines', img: 'equipment-data/jingyan-540/photo-1.jpg', photos: [
      'equipment-data/jingyan-540/photo-1.jpg',
      'equipment-data/jingyan-540/photo-2.jpg',
      'equipment-data/jingyan-540/photo-3.jpg'
    ], link: 'machines/jingyan-540.html', description: [
      'Компактный вертикальный обрабатывающий центр: сверление, фрезерование, резьба, магазин на 8 инструментов.',
      'Для мелкой серии металлических деталей, пресс-форм и оснастки — там, где ручной смены инструмента уже не хватает. Цена и характеристики — по запросу.'
    ], specs: { control: 'магазин на 8 инструментов', materials: 'алюминий, сталь, латунь, пластик', power: '220 В' } },
  { id: 'yunjia-p53', sku: '10016', slug: 'yunjia-p53', title: 'Пятиосевой фрезер Yunjia P53', short: 'Пятиосевой фрезер для циркония с лицензионным ПО и пылесосом в комплекте', priceOnRequest: true, cat: 'machines', img: 'equipment-data/yunjia-p53/photo-1.jpg', photos: [
      'equipment-data/yunjia-p53/photo-1.jpg',
      'equipment-data/yunjia-p53/photo-2.jpg',
      'equipment-data/yunjia-p53/photo-3.jpg',
      'equipment-data/yunjia-p53/photo-4.jpg',
      'equipment-data/yunjia-p53/photo-5.jpg',
      'equipment-data/yunjia-p53/photo-6.jpg',
      'equipment-data/yunjia-p53/photo-7.jpg',
      'equipment-data/yunjia-p53/photo-8.jpg',
      'equipment-data/yunjia-p53/photo-9.jpg',
      'equipment-data/yunjia-p53/photo-10.jpg'
    ], link: 'machines/yunjia-p53.html', description: [
      'Пятиосевой зуботехнический фрезер Yunjia (UP3D) P53 для сухой обработки: пять осей одновременно, автоматическая смена инструмента, магазин на 11 позиций.',
      'Материалы: цирконий, воск, ПММА, PEEK, мягкий кобальт-хром, композиты. Диски диаметром 98 мм высотой 10–30 мм и блоки до 40 × 20 × 20 мм. Зажим BK-1 для быстрой смены дисков и блоков, фрезерование под 90°.',
      'Автоматическая калибровка в одно касание, продолжение с места остановки, контроль ресурса инструмента. В комплекте лицензионное ПО и промышленный пылесос. Цена — по запросу.'
    ], specs: { control: '5 осей одновременно, магазин на 11 инструментов, автосмена (воздух > 0,5 МПа)', materials: 'цирконий, воск, ПММА, PEEK, мягкий кобальт-хром, композиты', power: 'AC 100–240 В, максимальная мощность 1,1 кВт', workArea: 'X/Y/Z 167 / 200 / 90 мм; ось A ±30°, ось B ±360°', spindlePower: '0,35 кВт (макс.)', rpm: '40 000 об/мин', feedRate: 'до 3000 мм/мин', cooling: 'сухая обработка, охлаждение шпинделя сжатым воздухом 0,15–0,20 МПа', software: 'UPCAM, MillBox', machineDims: '443,5 × 718 × 628,5 мм' }, sections: [
      { id: 'razmery-chertezhi', title: 'Размеры и чертежи', paragraphs: [
          'Характеристики по брошюре производителя P53. На схеме фрезы в галерее обозначены размеры D1 (диаметр режущей части), D2 (диаметр хвостовика), L1 (общая длина), L3 (длина режущей части), L4 (длина хвостовика).'
        ], table: [
          [
            'Габариты станка',
            '443,5 × 718 × 628,5 мм'
          ],
          [
            'Масса',
            '87 кг'
          ],
          [
            'Зона обработки X / Y / Z',
            '167 / 200 / 90 мм'
          ],
          [
            'Поворотные оси',
            'A ±30°, B ±360°'
          ],
          [
            'Заготовки',
            'диски Ø98 мм, высота 10–30 мм; блоки до 40 × 20 × 20 мм'
          ],
          [
            'Диаметр зажима инструмента',
            'Ø4,0 мм'
          ],
          [
            'Магазин инструментов',
            '11 позиций'
          ]
        ] },
      { id: 'elektronika', title: 'Электроника и пневматика', items: [
          { lead: 'Шпиндель:', text: 'до 0,35 кВт, до 40 000 об/мин, охлаждение сжатым воздухом 0,15–0,20 МПа.' },
          { lead: 'Смена инструмента:', text: 'автоматическая, давление воздуха > 0,5 МПа.' },
          { lead: 'Питание:', text: 'AC 100–240 В, максимальная мощность 1,1 кВт.' },
          { lead: 'ПО:', text: 'UPCAM, MillBox; удалённый контроль, индикация ресурса инструмента.' }
        ] }
    ] },
  { id: 'cnc-6060-4ax', sku: '10017', slug: 'cnc-6060-4ax', title: 'Четырёхосевой станок 6060', short: 'Четвёртая поворотная ось для объёмной резки: вазы, печати, фигурки, балясины', priceOnRequest: true, cat: 'machines', img: 'equipment-data/cnc-6060-4ax/photo-1.jpg', photos: [
      'equipment-data/cnc-6060-4ax/photo-1.jpg',
      'equipment-data/cnc-6060-4ax/photo-2.jpg',
      'equipment-data/cnc-6060-4ax/photo-3.jpg'
    ], link: 'machines/cnc-6060-4ax.html', description: [
      'Станок 6060 с четвёртой поворотной осью: объёмная резка цилиндрических и сложных заготовок.',
      'Дерево, камень, мягкие металлы: вазы, печати, статуэтки, балясины, элементы декора. Цена и характеристики — по запросу.'
    ], specs: { workArea: '600 × 600 мм', control: '4 оси, поворотная ось', materials: 'дерево, камень, акрил, мягкие металлы', power: '220 В' } }
];

/* CMS:START — сгенерировано scripts/sync-content.js из content/catalog/*.json; правьте карточки в админке или в content/, а не здесь */
var CATALOG = [
  {"id":"frezy-set","sku":"30001","slug":"komplekt-frez-dlya-chpu-10-sht","title":"Комплект фрез для ЧПУ (10 шт)","price":4200,"cat":"tools","desc":"По дереву, акрилу, пластику","link":"catalog/komplekt-frez-dlya-chpu-10-sht.html"},
  {"id":"freza-6mm","sku":"30002","slug":"freza-spiralnaya-6-mm-odnozakhodnaya","title":"Фреза спиральная 6 мм однозаходная","price":890,"cat":"tools","desc":"Для дерева и акрила","link":"catalog/freza-spiralnaya-6-mm-odnozakhodnaya.html"},
  {"id":"guides-hgr15","sku":"30003","slug":"lineynye-napravlyayushchie-hgr15-komplekt","title":"Линейные направляющие HGR15 комплект","price":9200,"cat":"mechanics","desc":"Для осей X/Y, высокая точность","link":"catalog/lineynye-napravlyayushchie-hgr15-komplekt.html"},
  {"id":"ballscrew-1605","sku":"30004","slug":"shvp-1605-500-mm-s-gaykoy","title":"ШВП 1605 (500 мм) с гайкой","price":6800,"cat":"mechanics","desc":"Шарико-винтовая передача","link":"catalog/shvp-1605-500-mm-s-gaykoy.html"},
  {"id":"driver-tb6600","sku":"30005","slug":"drayver-shagovogo-dvigatelya-tb6600","title":"Драйвер шагового двигателя TB6600","price":2900,"cat":"electronics","desc":"4 А, надёжный","link":"catalog/drayver-shagovogo-dvigatelya-tb6600.html"},
  {"id":"stepper-nema23","sku":"30006","slug":"shagovyy-dvigatel-nema-23-2-8-nm","title":"Шаговый двигатель NEMA 23 (2.8 Нм)","price":4500,"cat":"electronics","desc":"Для станков ЧПУ","link":"catalog/shagovyy-dvigatel-nema-23-2-8-nm.html"},
  {"id":"coolant-5l","sku":"30008","slug":"sozh-dlya-chpu-5-l","title":"СОЖ для ЧПУ (5 л)","price":1200,"cat":"consumables","desc":"Смазочно-охлаждающая жидкость","link":"catalog/sozh-dlya-chpu-5-l.html"},
  {"id":"cncv4","sku":"30009","slug":"programma-cncv4-rasshirennaya","title":"Программа CNCV4 (расширенная)","price":0,"cat":"software","desc":"Управление станками ЧПУ","link":"program/CNCV4.html"},
  {"id":"freza-3mm","sku":"30010","slug":"freza-kontsevaya-3-mm","title":"Фреза концевая 3 мм","price":450,"cat":"tools","desc":"Концевая фреза, диаметр 3 мм","link":"catalog/freza-kontsevaya-3-mm.html"},
  {"id":"coupler","sku":"30011","slug":"mufta-soedinitelnaya-8x8","title":"Муфта соединительная 8x8","price":650,"cat":"mechanics","desc":"Соединительная муфта 8×8 мм","link":"catalog/mufta-soedinitelnaya-8x8.html"},
  {"id":"controller-grbl","sku":"30012","slug":"kontroller-grbl-na-arduino","title":"Контроллер GRBL на Arduino","price":3200,"cat":"electronics","desc":"Контроллер на Arduino с прошивкой GRBL","link":"catalog/kontroller-grbl-na-arduino.html"},
  {"id":"collet-set","sku":"30013","slug":"nabor-tsang-er11-13-sht","title":"Набор цанг ER11 (13 шт)","price":1800,"cat":"consumables","desc":"Для шпинделей с ER11","link":"catalog/nabor-tsang-er11-13-sht.html"},
  {"id":"bit-set","sku":"30014","slug":"nabor-sverel-dlya-chpu","title":"Набор свёрел для ЧПУ","price":980,"cat":"tools","desc":"Набор свёрел для станков ЧПУ","link":"catalog/nabor-sverel-dlya-chpu.html"}
];
/* CMS:END */

// Старые ключи корзины (cart.html) → id товара в каталоге, чтобы в корзине тоже был виден артикул
var CATALOG_ALIASES = { 'guides-hgr': 'guides-hgr15', 'ballscrew': 'ballscrew-1605', 'coolant': 'coolant-5l', 'cncv4-license': 'cncv4' };

// Копирование артикула в буфер обмена (кнопка «Копировать» рядом с артикулом)
function copySku(sku, btn) {
  function done() {
    if (!btn) return;
    var old = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', old);
    btn.textContent = 'Скопировано';
    setTimeout(function () { btn.textContent = old; }, 1500);
  }
  function fallback() {
    var t = document.createElement('textarea');
    t.value = sku; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(t); done();
  }
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(sku).then(done, fallback);
  else fallback();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MACHINES: MACHINES, CATALOG: CATALOG, CATALOG_ALIASES: CATALOG_ALIASES };
}
