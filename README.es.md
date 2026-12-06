# <img src="docs/crown.svg" width="30" alt=""> Gambit

[![CI](https://github.com/Red-King-Software/gambit/actions/workflows/ci.yml/badge.svg)](https://github.com/Red-King-Software/gambit/actions/workflows/ci.yml)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-c8102e)](LICENSE)

Descubre qué apps hacen lenta tu tienda Shopify. [Read in English](README.md).
Guía y web: [red-king-software.github.io/gambit](https://red-king-software.github.io/gambit/es/).

Gambit mide qué apps y etiquetas de terceros ralentizan una tienda Shopify. Carga la tienda con
Lighthouse en un móvil y en un ordenador simulados, averigua quién ha puesto cada script y cada
petición en la página (el tema, cada app, cada etiqueta, el propio Shopify) y te dice, con
palabras sencillas, cuánto tiempo de procesador se llevan las apps y por cuáles empezar.

![La parte de arriba del informe: una pestaña para cada dispositivo, un veredicto claro, las cifras de la página valoradas como Bien, Mejorable o Mal, y una barra que reparte el tiempo de procesador entre apps y etiquetas y el resto de la página](docs/screenshots/report-summary.es.png)

## Empezar

Necesitas Node.js 22.19 o posterior y Google Chrome (o Chromium) instalado.

```sh
npx @red-king-software/gambit tutienda.com --lang es
```

Gambit carga la tienda dos veces, como un móvil de gama media y como un ordenador, y muestra los
resultados en el terminal. Después pregunta si quieres guardar el informe, y dónde:

```text
¿Guardar el informe? h = HTML, p = PDF, j = JSON, varios a la vez (hp), Intro = no: hp
Carpeta (Intro = C:\Users\tu-usuario): informes
```

- **HTML**: un informe en un solo archivo, con una pestaña para cada dispositivo. Puedes abrirlo
  sin conexión o mandarlo a quien quieras. Sin peticiones externas y sin rastreo.
- **PDF**: el mismo informe, listo para imprimir o adjuntar a un correo, con cada dispositivo en
  sus propias páginas. Lo genera Chrome.
- **JSON**: los datos, para tus propios scripts y para `gambit compare`, un archivo por
  dispositivo (`gambit-tutienda.com.json` y `gambit-tutienda.com-desktop.json`).

Cada análisis tarda unos dos minutos, uno por dispositivo. Añade `--mobile` o `--desktop` para
medir solo uno. Los informes salen en inglés salvo que añadas `--lang es`.

Mientras mide, Gambit muestra cada paso con su dispositivo y su tiempo, y una barra con lo que lleva
hecho y, en cuanto termina una medición, lo que queda:

![Gambit midiendo una tienda: móvil hecho, escritorio cargando, 68 % hecho y quedan unos 40 s](docs/screenshots/progress.es.png)

En CI, en una tubería o con `NO_COLOR` o `TERM=dumb`, escribe en su lugar una línea por paso.
Los archivos que guarda son enlaces que puedes pulsar en los terminales que los admiten.

Para guardar sin que pregunte, en un script o en CI, dile qué y dónde:

```sh
npx @red-king-software/gambit tutienda.com --lang es --save html,pdf --out informes
```

Gambit comprueba la carpeta antes de cargar la tienda, así que una errata no te cuesta una
medición.

## Cómo leer el informe

### ¿Quién se lleva el tiempo?

El tiempo de procesador es lo que el móvil dedica a ejecutar
código, aplicar estilos y dibujar la página mientras carga en un móvil de gama media (perfil móvil
de Lighthouse: procesador simulado 4 veces más lento y 4G lento). Lighthouse lo llama trabajo del
hilo principal. Una barra lo reparte en porcentajes: apps y etiquetas juntas en rojo, y después
Shopify, la propia página (HTML, estilos, scripts en línea), el tema y el trabajo que el navegador
no asocia a ningún archivo, en grises.

### Cifras de la página

La nota de velocidad, el tiempo hasta ver lo principal (LCP), el tiempo
sin responder (TBT) y los datos descargados, cada una valorada como Bien, Mejorable o
Mal con los límites que usa el propio Lighthouse.

### Peso de cada app o etiqueta

Cada app y cada etiqueta recibe un peso según su tiempo de
procesador o los datos que descarga, lo que sea peor:

| Peso | Tiempo de procesador | o datos |
| --- | --- | --- |
| Muy pesada | 1000 ms o más | 1000 KB o más |
| Pesada | desde 500 ms | desde 500 KB |
| Algo pesada | desde 150 ms | desde 200 KB |
| Ligera | menos | menos |

### Veredicto

- Las apps pesan demasiado: al menos una app o etiqueta es muy pesada, o entre todas se llevan
  la mitad del tiempo de procesador o más.
- Las apps pesan bastante: al menos una es pesada, o entre todas se llevan una cuarta parte
  del tiempo de procesador o más.
- Las apps pesan poco: todo lo demás.

El tema, Shopify y la página aparecen como contexto, pero nunca cuentan para el veredicto. El
informe termina con un pequeño glosario, y en [docs/thresholds.md](docs/thresholds.md) se explica
de dónde salen estas cifras (en inglés).

![Apps y etiquetas, de más a menos pesadas, cada una con su peso en palabras](docs/screenshots/report-pieces.es.png)

### Posibles restos

Gambit señala código que a menudo se queda atrás al quitar una app:
peticiones de apps que fallan (404, 500...), librerías cargadas más de una vez (dos copias de
jQuery, por ejemplo) y ScriptTag antiguos. Son pistas, no certezas: compruébalas una a una antes
de quitar nada.

## Lo que ganarías sin cada app

```sh
npx @red-king-software/gambit tutienda.com --impact --runs 3 --impact-top 5 --lang es
```

Con `--impact`, Gambit vuelve a cargar la tienda bloqueando cada app o etiqueta pesada (con
`blockedUrlPatterns` de Chrome, así que en tu tienda no cambia nada) y compara las medianas: tiempo
de hilo principal, Total Blocking Time, Largest Contentful Paint, puntuación y bytes.

Los resultados de Lighthouse varían de una medición a otra, incluso en la misma página. Gambit marca
como *dentro del ruido* cualquier ganancia menor que esa variación. Con una medición por prueba
usa el 25 % del tiempo de procesador, lo que medimos entre dos cargas de la misma página sin cambios
([docs/thresholds.md](docs/thresholds.md#comparing-two-reports)), así que solo destacan las ganancias
grandes; con `--runs 3` o más usa la dispersión entre tus propias mediciones de
referencia. Más mediciones dan cifras más estables pero tardan más: en total son unas
`runs x (1 + apps y etiquetas probadas)` ejecuciones de Lighthouse, y para eso existe `--impact-top`.

Bloquear una app es una simulación. La ganancia real al desinstalarla puede ser distinta, por
ejemplo si otra app depende de ella o si la app deja código en el tema. Bloquear un gestor de
etiquetas bloquea también todas las etiquetas que carga, así que su ganancia puede superar su propio
tiempo de hilo principal.

## Varias páginas

Muchas apps solo cargan en algunas páginas: las reseñas y las ventas cruzadas en las fichas de
producto, los filtros en las colecciones. Mirando solo la portada no aparecen. Añade `--pages` y
Gambit mide también una colección y un producto de la misma tienda:

```sh
npx @red-king-software/gambit tutienda.com --pages --lang es
```

Los encuentra en las páginas que ya ha cargado, así que no hace peticiones de más: la primera
colección a la que enlaza la página (o `/collections/all` si no enlaza ninguna) y luego el primer
producto de esa colección. Donde un script dibuja los productos, lee sus direcciones en el código
de la página. Las tarjetas regalo van al final. Si la dirección que le das ya es una colección o un
producto, añade la otra. Una página que no encuentra o no puede cargar se queda fuera, y sigue con
las demás.

Para elegir tú las páginas, dale varias direcciones de la misma tienda:

```sh
npx @red-king-software/gambit tutienda.com tutienda.com/collections/cafe tutienda.com/products/taza --lang es
```

Varias páginas se miden solo en móvil, más o menos un minuto cada una. Añade `--desktop` para
escritorio, o `--mobile --desktop` para los dos.

El resumen empieza por el veredicto de cada página y un mapa de apps: cada app o etiqueta con su
tiempo de procesador en cada página, para que destaquen las que solo cargan en las fichas de
producto. Después vienen las cifras, una fila por página. El informe HTML tiene una pestaña *Todas
las páginas* con la misma tabla y el mismo mapa, y una pestaña con el informe completo de cada
página.

El HTML y el PDF llevan todas las páginas (`gambit-tutienda.com-pages.html`). El JSON es un archivo
por página y dispositivo, con el nombre de la página: `gambit-tutienda.com.json`,
`gambit-tutienda.com-collections-cafe.json`, `gambit-tutienda.com-products-taza.json`. Con `--json`,
Gambit escribe una lista con todas las páginas en el orden en que las midió.

## Antes y después

```sh
npx @red-king-software/gambit tutienda.com --lang es --save json --out antes
# desinstala una app, cambia el tema...
npx @red-king-software/gambit tutienda.com --lang es --save json --out despues
npx @red-king-software/gambit compare antes/gambit-tutienda.com.json despues/gambit-tutienda.com.json --lang es
```

Cada JSON tiene un dispositivo. Para escritorio, compara los archivos `-desktop.json`.

`gambit compare` pone dos informes JSON uno al lado del otro: las cifras de la página antes y
después, las apps y etiquetas que dejaron de cargar, las nuevas y los mayores cambios. También
guarda la comparación como `gambit-compare-<tienda>.json`.

Cada informe suele ser una sola carga, y dos cargas de la misma página sin cambios ya difieren. Los
cambios que no superan lo que medimos entre dos cargas así se marcan *dentro del ruido* (los
márgenes y cómo los medimos están en [docs/thresholds.md](docs/thresholds.md#comparing-two-reports),
en inglés). Gambit avisa también si los dos informes son de páginas, perfiles o versiones de
Lighthouse distintos.

## Opciones

```text
gambit <url-de-la-tienda> [opciones]
gambit <url-de-página> <url-de-página>... [opciones]
gambit compare <antes.json> <después.json> [--lang en|es] [--json] [--out <carpeta>]

  --pages             Mide también una colección y un producto de la tienda
  --mobile            Mide solo con el perfil móvil de Lighthouse
  --desktop           Mide solo con el perfil de escritorio de Lighthouse
  --save <formatos>   Guarda sin preguntar: html, pdf, json o all (--save html,pdf)
  --out <carpeta>     Carpeta de los archivos (por defecto, la actual)
  --impact            Vuelve a medir bloqueando cada app y estima la ganancia
  --impact-top <n>    Con --impact, prueba solo las n apps y etiquetas más pesadas
  --runs <n>          Mediciones de Lighthouse por prueba con --impact (por defecto 1)
  --lang <en|es>      Idioma (por defecto en)
  --json              Escribe el JSON en la salida estándar en vez del resumen
  --chrome-path <r>   Chrome o Chromium que usar
  -h, --help          Muestra esta ayuda
  -v, --version       Muestra la versión
```

Gambit solo pregunta cuando se ejecuta en un terminal. En un script, en CI o con `--json` guarda
solo lo que diga `--save`. Con los dos dispositivos, `--json` escribe una lista con el informe del
móvil primero.

Códigos de salida: `0` si la medición termina, `1` si falla el análisis o el guardado y `2` si los
argumentos no son válidos o Gambit no puede escribir en la carpeta. Con `NO_COLOR=1` el terminal sale sin colores, y con `GAMBIT_DEBUG=1` se muestran los
errores completos.

![Resumen en el terminal, con el móvil y el escritorio uno al lado del otro](docs/screenshots/terminal.es.png)

## Cómo sabe Gambit qué app es cada cosa

Shopify deja marcas claras en el HTML y en las URL de una tienda con tema Liquid, y Gambit las lee
en este orden:

1. **Bloques de app y app embeds**: los comentarios `<!-- BEGIN app block: shopify://apps/<handle>/... -->`.
   Todas las URL de dentro son de esa app, igual que los scripts en línea del bloque.
2. **Extensiones de tema de las apps**: archivos bajo `cdn.shopify.com/extensions/<id>/`.
3. **Píxeles web** (`/web-pixels@.../web-pixel-<id>@...`) y todo lo que cargan en su espacio aislado.
4. **ScriptTag antiguos**, que Shopify enumera en la propia página (`asyncLoad`).
5. **Proxies de app**: `/apps/...` en el dominio de la tienda.
6. **Tema** (`/cdn/shop/t/<n>/`), **contenido de la tienda** (imágenes y archivos) y el propio
   **Shopify**, con los scripts en línea que Shopify escribe en la página.
7. **CDN públicas de librerías y fuentes** (jsDelivr, cdnjs, unpkg, Google Fonts...): el archivo es
   de la app, la etiqueta o el tema que lo cargó.
8. **Proveedores conocidos** del conjunto abierto
   [third-party-web](https://github.com/patrickhulce/third-party-web) (Google Tag Manager, Meta,
   TikTok...).
9. Lo demás es de la app que lo cargó o, si no, de una etiqueta con el nombre de su dominio.

Cada fila del informe dice qué regla la colocó ("bloque de app en el HTML", "proveedor
conocido"...) y, al abrirla, todas las reglas que encajaron. En [docs/attribution.md](docs/attribution.md) están los detalles y lo que vimos al
comprobar estos patrones en tiendas reales (en inglés).

## Límites

- Gambit mide una carga de cada página, en un móvil y un ordenador simulados. Mide también una
  ficha de producto y una colección (`--pages`): muchas apps pesan más ahí.
- En escritorio se usa el perfil de escritorio de Lighthouse: conexión rápida y sin ralentizar el
  procesador. Las cifras de la página usan los límites de escritorio de Lighthouse, pero el peso de
  cada app y el veredicto mantienen los del móvil, así que ahí menos apps parecen pesadas. Compara
  escritorio con escritorio.
- Los resultados cambian de una medición a otra. Compara mediciones hechas en la misma máquina y la
  misma red.
- Los píxeles web se ejecutan aislados (web workers o iframes separados), así que apenas usan el
  hilo principal de la página. Sus peticiones y sus bytes sí cuentan.
- El código que una app o una agencia pegó directamente en los archivos del tema cuenta como tema,
  salvo que cargue un proveedor que Gambit pueda asociar a una app.
- Las tiendas headless (Hydrogen y similares) no tienen bloques de app, así que las apps solo se
  reconocen por los dominios de sus proveedores. El informe lo avisa.
- Los nombres de las apps salen del identificador del bloque en el HTML (`judge-me-reviews` pasa a
  "Judge Me Reviews") y pueden no coincidir exactamente con la App Store. Los píxeles web aparecen
  por su número, porque la página no dice de qué app son.

## Usarlo desde código

```js
import {runGambit, renderHtml} from '@red-king-software/gambit';

const report = await runGambit('tutienda.com', {lang: 'es'});
console.log(report.verdict, report.pieces.slice(0, 5));
```

El JSON usa códigos cortos en inglés que no cambian con el idioma. `verdict` es `too-heavy` (las
apps pesan demasiado), `heavy` (pesan bastante) o `light` (pesan poco). Cada app y etiqueta de
`pieces` tiene un `grade`: `very-heavy` (muy pesada), `heavy` (pesada), `a-bit-heavy` (algo
pesada) o `light` (ligera). `totals.appsPercent` es el porcentaje entero del tiempo de procesador
que se llevan entre todas las apps y etiquetas, el mismo que muestra el informe y usa el
veredicto.

`formFactor: 'desktop'` mide en escritorio. `renderHtml` y `renderTerminal` aceptan un informe o
varios (`renderTerminal` acepta además `width`, 80 por defecto, y `logo: false` para empezar por el
veredicto), y `saveReports` los guarda igual que la línea de comandos (el PDF necesita Chrome):

```js
import {runGambit, saveReports} from '@red-king-software/gambit';

const reports = [await runGambit('tutienda.com', {lang: 'es'}), await runGambit('tutienda.com', {lang: 'es', formFactor: 'desktop'})];
await saveReports(reports, ['html', 'pdf', 'json'], 'informes');
```

`runPages` mide varias páginas, como `--pages` o varias direcciones. Devuelve todos los informes,
página a página, y deja fuera la página que no encuentra o no puede cargar (`onPage` te dice cuál):

```js
import {runPages, saveReports} from '@red-king-software/gambit';

const reports = await runPages(['tutienda.com'], {lang: 'es', discover: true, formFactors: ['mobile']});
await saveReports(reports, ['html', 'json'], 'informes');
```

Para comparar dos informes guardados desde código:

```js
import {compareReports, readReport} from '@red-king-software/gambit';

const c = compareReports(readReport('antes.json'), readReport('despues.json'));
console.log(c.pieces.filter(p => p.status === 'gone'), c.page.mainThreadMs);
```

## Desarrollo

```sh
npm ci
npm run build
npm test            # pruebas unitarias, sin red
npm run test:a11y   # revisión de accesibilidad del informe HTML con axe-core (necesita Chrome)
npm run test:live   # carga tiendas Shopify públicas reales con Lighthouse (necesita Chrome, unos minutos)
```

`npm run test:live` comprueba las reglas de atribución en tiendas reales. Puedes elegir las tiendas
con `GAMBIT_LIVE_STORES=una.com,otra.com`.

## Licencia y marcas

MIT, consulta [LICENSE](LICENSE). Hecho por [Red King Software](https://github.com/Red-King-Software).

Shopify es una marca registrada de Shopify Inc. Gambit es un proyecto independiente de código
abierto y no está afiliado, respaldado ni patrocinado por Shopify Inc. Lighthouse es un proyecto de
Google que se usa aquí bajo la licencia Apache 2.0. Los nombres de apps y proveedores pertenecen a
sus dueños y solo se muestran para identificar el código que sirven. Los iconos del informe son de
[Phosphor Icons](https://phosphoricons.com) (MIT), y su tipografía es
[Instrument Sans](https://github.com/Instrument/instrument-sans), de The Instrument Sans Project
Authors, incrustada en el informe HTML bajo la SIL Open Font License 1.1.

Las capturas de este README son de una tienda pública real medida el 4 y el 5 de diciembre de 2026. No la
nombramos: la idea es enseñar el informe, no juzgar una tienda.
