# Геоданные и лицензии

Область демо — посёлок Дубровицы в городском округе Подольск Московской области. Центр взят по метке населённого пункта в OpenStreetMap. Учебные предложения созданы непосредственно в [tools/examples.py](../tools/examples.py).

## Карта и здания

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Геоданные, производные векторные тайлы, расчёты близости и данные о зданиях предоставлены на условиях [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Срез для подложки и строений получен через [Overpass API](https://overpass-api.de/) 1 января 2027 года. Исходные запросы и алгоритмы сборки находятся в [tools](../tools/).

В наборе 16 921 контур здания с небольшим запасом площади за пределами круга. Внутри радиуса 4,5 км найдено 12 995 контуров. Для 162 прямо задана высота. У 2 767 использованы сведения об этажности. Остальные 10 066 оценены по типу и размеру строения. Оценки не являются результатом обмера.

## Поверхность

[Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/) предоставлена в рамках [условий Copernicus](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). Обязательное уведомление включено в [NOTICE.txt](../web/dem/NOTICE.txt). В проекте использованы Terrain RGB, цифровая сетка, изолинии через 10 м и цветной слой. Данные преобразованы в Web Mercator. Профили получены из той же модели поверхности.

## Спутник

[EOxCloudless](https://cloudless.eox.at/) by [EOX IT Services GmbH](https://eox.at/) (Contains modified Copernicus Sentinel data 2025). [Условия использования](https://cloudless.eox.at/documentation/license). Снимок получен в масштабе порядка 10 м на пиксель из WMS EOX. Обзорный снимок и материал с его отображением в [ролике про импорт](../media/import.mp4) распространяются на условиях [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Видео добавляет интерфейс, подписи и метки к отображаемой мозаике. Коммерческое использование этого слоя требует отдельного решения по лицензии.

Внешние панорамы и подробный спутниковый вид загружаются через виджет Яндекс Карт при выборе соответствующей команды. Эти изображения в репозиторий не включены.

## Земля, газ и вода

[Справочник источников](land-and-utilities.md) содержит ссылки на НСПД, ГИСОГД и Геопортал Московской области, сервисы газификации и подключения к инженерным сетям. Реальные выписки, координаты границ частных участков и документы на сети в демо не публикуются. Категории земель и ВРИ в примерах вымышлены.

## Компоненты

- [polygon-clipping 0.15.7](https://www.npmjs.com/package/polygon-clipping/v/0.15.7) считает пересечения и объединения полигонов. Локальная сборка UMD взята из пакета без ссылки на отладочную карту. [Условия MIT](../web/vendor/polygon-clipping-LICENSE.md).

- [MapLibre GL JS](../web/vendor/maplibre-LICENSE.txt) отвечает за рендеринг карты.
- [PDF.js](https://mozilla.github.io/pdf.js/) версии 6.5.438 читает текстовый слой выбранного PDF в браузере. В `web/vendor/` лежат исходные сборки `build/pdf.min.mjs` и `build/pdf.worker.min.mjs` из пакета `pdfjs-dist`. [Лицензия Apache 2.0](../web/vendor/pdfjs-LICENSE.txt).
- [Lucide](../web/vendor/lucide-LICENSE.txt) используется для значков.
- [Inter](../web/fonts/inter-LICENSE.txt) и [Manrope](../web/fonts/manrope-LICENSE.txt) используются локально.
- Зависимости инструментов сборки указаны в [package-lock.json](../package-lock.json) и [requirements.txt](../requirements.txt). Указанные выше права на сторонние данные и компоненты сохраняются.
