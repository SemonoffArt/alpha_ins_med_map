# Клиники на карте

Проект: интерактивная карта клиник из файла «Клиники по программе.xlsx».

## Структура

```
Клиники_на_карте/
├─ ek_clinics_map/            ← готовое приложение
│  ├─ index.html              открыть в браузере
│  ├─ app.js, styles.css
│  ├─ data.js                 данные (генерируется, ~3,7 МБ)
│  ├─ manky.png               логотип в шапке
│  ├─ favicon.ico             иконка вкладки
│  ├─ pamyatka.pdf            PDF-версия выжимки (без персональных данных)
│  ├─ pamyatka.html           выжимка памятки для страницы (без персональных данных)
│  ├─ vendor/                 Leaflet + markercluster (локально)
│  ├─ preview/                скриншоты
│  └─ README.md               описание данных и приложения
├─ Клиники по программе.xlsx  исходная таблица
├─ all_records.json           все клиники после разбора таблицы
├─ cities_geo.json            координаты населённых пунктов
├─ geo_cache.json             адреса Екатеринбурга (до дома)
├─ addr_cache.json            адреса остальных городов (до дома)
├─ dump.json                  «сырое» содержимое xlsx
└─ *.py, *.mjs                скрипты сборки
```

## Как обновить данные

Запускать из этой папки (Python/Node из DSH-рантайма):

```bash
python dump_xlsx.py        # xlsx -> dump.json
python extract_all.py      # dump.json -> all_records.json
node   geo_cities.mjs      # координаты городов -> cities_geo.json
node   geocode_addr.mjs    # адреса городов -> addr_cache.json
python merge_all.py        # всё -> ek_clinics_map/data.js
```

`geocode_addr.mjs` поддерживает переменную окружения `MIN_CITIES` — порог по числу клиник в городе
(по умолчанию 300). Пример: `MIN_CITIES=100 node geocode_addr.mjs`.
## Автор

**Семёнов Артемий** — GitHub: https://github.com/SemonoffArt · Сайт: https://semonoffart.github.io/

