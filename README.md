<div align="center">

<img src="ek_clinics_map/manky.png" width="96" alt="Логотип проекта">

# АльфаСтрахование — клиники по ДМС для АО «Павлик»

**Интерактивная карта медицинских учреждений программы: 15 257 клиник в 1 132 населённых пунктах России**

[![Демо](https://img.shields.io/badge/%D0%BE%D1%82%D0%BA%D1%80%D1%8B%D1%82%D1%8C-%D0%B4%D0%B5%D0%BC%D0%BE-0f766e?style=flat-square)](https://semonoffart.github.io/alpha_ins_med_map/)
[![Лицензия](https://img.shields.io/badge/%D0%BB%D0%B8%D1%86%D0%B5%D0%BD%D0%B7%D0%B8%D1%8F-MIT-2ea44f?style=flat-square)](LICENSE)
[![Данные](https://img.shields.io/badge/%D0%B4%D0%B0%D0%BD%D0%BD%D1%8B%D0%B5-OpenStreetMap-7ebc6f?style=flat-square&logo=openstreetmap&logoColor=white)](https://www.openstreetmap.org)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?style=flat-square&logo=leaflet&logoColor=white)](https://leafletjs.com)
[![Python](https://img.shields.io/badge/Python-3.x-3776ab?style=flat-square&logo=python&logoColor=white)](https://www.python.org)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![Клиник](https://img.shields.io/badge/%D0%BA%D0%BB%D0%B8%D0%BD%D0%B8%D0%BA-15%20257-0f766e?style=flat-square)](#данные)

<img src="ek_clinics_map/preview/map_all.jpg" alt="Скриншот карты клиник" width="100%">

</div>

---

## Что это

Веб-приложение, собранное целиком из файла **«Клиники по программе.xlsx»**: все клиники программы ДМС
на одной карте. Город выбирается в один клик, клиника находится поиском или по адресу, а карточка
показывает всё, что есть в исходной таблице.

Работает **без сервера**: достаточно открыть `ek_clinics_map/index.html` — Leaflet и данные лежат рядом,
интернет нужен только для подложки карты.

## Возможности

| | |
|---|---|
| 🗺 **Карта всей страны** | 1 132 населённых пункта, размер точки зависит от числа клиник |
| 🏙 **Выбор города** | Список с поиском и количеством клиник; Екатеринбург — первым, остальные по числу клиник |
| 🔍 **Поиск** | По бренду, юрлицу, улице и дому — внутри города или по всем городам |
| 🎛 **Фильтр** | Прямой доступ / по ГП, с подсказкой «?» о том, как устроен каждый тип |
| 📍 **Адресные точки** | 8 249 клиник геокодированы до дома в 81 городе, остальные — центром города |
| 🧭 **Три подложки** | Живые тайлы OSM, детальная HOT, спутник Esri |
| 📄 **Памятка застрахованного** | HTML-выжимка по программе ДМС и PDF для печати — без персональных данных |
| 🔗 **Прямые ссылки** | `#city45` — город, `#p1234` — адрес |
| 📱 **Мобильная вёрстка** | Панель списка открывается кнопкой, карта на весь экран |
| ⚡ **Без сборки** | Чистый HTML/CSS/JS, никаких зависимостей в рантайме |
| 👁 **Счётчик просмотров** | В подвале, через visitorbadge.io — без cookie и персональных данных |

## Скриншоты

<table>
<tr>
<td width="50%"><img src="ek_clinics_map/preview/city_ekb.jpg" alt="Екатеринбург"><br><sub><b>Екатеринбург</b> — адресные точки, 491 клиника</sub></td>
<td width="50%"><img src="ek_clinics_map/preview/city_msk.jpg" alt="Москва"><br><sub><b>Москва</b> — 216 клиник по адресам</sub></td>
</tr>
<tr>
<td width="50%"><img src="ek_clinics_map/preview/city_sochi.jpg" alt="Сочи"><br><sub><b>Сочи</b> — 83 клиники вдоль побережья</sub></td>
<td width="50%"><img src="ek_clinics_map/preview/city_magadan.jpg" alt="Магадан"><br><sub><b>Магадан</b> — все 14 клиник программы</sub></td>
</tr>
<tr>
<td width="50%"><img src="ek_clinics_map/preview/picker.jpg" alt="Выбор города"><br><sub><b>Выбор населённого пункта</b> с поиском</sub></td>
<td width="50%"><img src="ek_clinics_map/preview/memo.jpg" alt="Памятка"><br><sub><b>Памятка застрахованного</b> прямо на странице</sub></td>
</tr>
</table>

## Данные

| Показатель | Значение |
|---|---|
| строк в исходной таблице | 15 845 |
| уникальных клиник | **15 257** |
| населённых пунктов | **1 133** |
| точек на карте | 8 584 |
| клиник с адресной точкой (дом) | **8 249 (54 %)** в 81 городе |
| без координат (город не распознан) | 35 |
| коды «Риски» | п — 10 444 · с — 6 016 · г — 1 732 · в — 1 681 · э — 1 226 · а — 131 |

**Как готовились данные.** Город берётся из колонки «Город»; если там прочерк, `NULL` или регион —
определяется по адресу («г. …», «п. …», «пос. …»). Полные дубли строк схлопнуты, коды «Риски» объединены, одноимённые города разведены по регионам (Железногорск Красноярского края и Курской области),
явные опечатки исправлены («Санкт-Петеробург» → Санкт-Петербург, «Краснояррск» → Красноярск,
«Крассного Восстания» → Красного Восстания).

**Координаты** получены геокодированием через [Nominatim](https://nominatim.org) (OpenStreetMap)
с соблюдением лимита 1 запрос/сек. До дома геокодированы 81 город — все миллионники, а также Сочи,
Иркутск, Красноярск, Челябинск, Омск, Томск, Магадан, Улан-Удэ, вся Свердловская область (42 города, 672 из 674 адресов), Железногорск Красноярского края и др.: в этих местах найдено **93 % адресов**
(8 249 из 8 878 клиник). Остальные показаны центром города, точный адрес — в карточке и по ссылке
в Яндекс.Картах.

## Быстрый старт

**Онлайн:** https://semonoffart.github.io/alpha_ins_med_map/ — ничего устанавливать не нужно.

```bash
git clone https://github.com/SemonoffArt/alpha_ins_med_map.git
cd alpha_ins_med_map
```

Откройте **`ek_clinics_map/index.html`** в браузере — всё. Подложка карты подгружается из интернета,
список, поиск и фильтры работают и офлайн.

## Структура

```
alpha_ins_med_map/
├─ ek_clinics_map/            готовое приложение
│  ├─ index.html              открыть в браузере
│  ├─ app.js, styles.css
│  ├─ data.js                 данные (генерируется, ~3,9 МБ)
│  ├─ pamyatka.html/.pdf      памятка застрахованного
│  ├─ manky.png, favicon.ico  логотип и иконка
│  ├─ vendor/                 Leaflet + markercluster (локально)
│  └─ preview/                скриншоты
├─ Клиники по программе.xlsx  исходная таблица
├─ all_records.json           все клиники после разбора
├─ cities_geo.json            координаты населённых пунктов
├─ geo_cache.json             адреса Екатеринбурга (до дома)
├─ addr_cache.json            адреса остальных городов (до дома)
└─ *.py, *.mjs                скрипты сборки
```

## Как это собрано

```bash
python dump_xlsx.py        # xlsx -> dump.json
python extract_all.py      # разбор строк: город, улица, дом, доступ, коды
node   geo_cities.mjs      # координаты городов -> cities_geo.json
node   geocode_addr.mjs    # адреса городов -> addr_cache.json  (MIN_CITIES=100 для порога)
node   geocode_target.mjs  # добор промахов с чисткой опечаток в улицах
python merge_all.py        # всё -> ek_clinics_map/data.js
```

Скрипты идемпотентны и возобновляемы: кеши координат сохраняются, повторный запуск докачивает только
недостающее. Геокодирование никогда не отправляет больше одного запроса в секунду.

## Технологии

- **Leaflet 1.9** + **Leaflet.markercluster** — карта и кластеризация, всё локально в `vendor/`
- **OpenStreetMap / Nominatim** — тайлы и геокодирование
- **Python 3** (openpyxl, pandas) и **Node.js** — пайплайн подготовки данных
- Без фреймворков и сборки: обычные HTML, CSS и ванильный JS

## Автор

**Семёнов Артемий**

[![GitHub](https://img.shields.io/badge/GitHub-SemonoffArt-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/SemonoffArt)
[![Сайт](https://img.shields.io/badge/%D1%81%D0%B0%D0%B9%D1%82-semonoffart.github.io-0f766e?style=flat-square&logo=googlechrome&logoColor=white)](https://semonoffart.github.io/)

## Лицензия

[MIT](LICENSE) © 2026 Artjom Saymon Semonoff

---

<div align="center"><sub>Данные носят информационный характер и не заменяют условия договора страхования.<br>
Персональные данные застрахованных в репозиторий не включаются.</sub></div>









