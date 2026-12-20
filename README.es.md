<p align="center">
  <img src="docs/crown.svg" width="64" alt="">
</p>

<h1 align="center">Gambit</h1>

<p align="center">
  <strong>Descubre qué apps hacen lenta tu tienda Shopify.</strong><br>
  Con una sola orden ves, con palabras sencillas, cuánto tiempo de procesador se llevan las apps y por cuáles empezar.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@red-king-software/gambit"><img src="https://img.shields.io/npm/v/%40red-king-software%2Fgambit?color=c8102e&label=npm" alt="Versión en npm"></a>
  <a href="https://github.com/Red-King-Software/gambit/actions/workflows/ci.yml"><img src="https://github.com/Red-King-Software/gambit/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/node/v/%40red-king-software%2Fgambit?color=4b5563&label=node" alt="Node.js 22.19 o posterior">
  <a href="https://github.com/Red-King-Software/gambit/blob/main/LICENSE"><img src="https://img.shields.io/badge/licencia-MIT-4b5563" alt="Licencia MIT"></a>
</p>

<p align="center">
  <a href="https://red-king-software.github.io/gambit/es/">Web</a>
  &nbsp;·&nbsp;
  <a href="https://red-king-software.github.io/gambit/es/guias/que-app-ralentiza-tu-tienda-shopify/">Guía</a>
  &nbsp;·&nbsp;
  <a href="https://red-king-software.github.io/gambit/es/como-funciona/">Cómo funciona</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Red-King-Software/gambit/blob/main/README.md">Read in English</a>
</p>

![La parte de arriba del informe: una pestaña para cada dispositivo, un veredicto claro, las cifras de la página valoradas como Bien, Mejorable o Mal, y una barra que reparte el tiempo de procesador entre apps y etiquetas y el resto de la página](docs/screenshots/report-summary.es.png)

- **Mide** la tienda con Lighthouse, como un móvil de gama media y como un ordenador.
- **Atribuye** cada script y cada petición de la página a quien la puso: el tema, cada app, cada
  etiqueta, el propio Shopify.
- **Explica** con palabras sencillas cuánto tiempo de procesador se llevan las apps, cuánto pesa
  cada una y por cuál empezar.

## Para quién es

### Tiendas y agencias

Descubre qué apps y etiquetas hacen lenta una tienda en las páginas donde cargan
([varias páginas](#varias-páginas)), estima lo que ganarías sin cada una
([impacto](#lo-que-ganarías-sin-cada-app)), encuentra el código que dejan las apps desinstaladas
([posibles restos](#posibles-restos)) y compara la tienda [antes y después](#antes-y-después) de un
cambio.

```sh
npx @red-king-software/gambit tutienda.com --pages --lang es
```

Guía: [Cómo saber qué app ralentiza tu tienda Shopify](https://red-king-software.github.io/gambit/es/guias/que-app-ralentiza-tu-tienda-shopify/)

### Desarrollo de temas

Mira lo que cuesta el propio tema en la sección [Tema y multimedia](#tema-y-multimedia): sus scripts
y hojas de estilo, las imágenes, los vídeos, las fuentes y el elemento más grande de la pantalla.
Antes de enviar un tema, estima el [requisito de velocidad de la Theme Store](#velocidad-para-la-theme-store):
una puntuación media de rendimiento de Lighthouse de al menos 60 entre la página de inicio, una
colección y un producto, en móvil y en escritorio.

```sh
npx @red-king-software/gambit tutema.myshopify.com --theme-store --runs 3 --lang es
```

Guía: [Cómo comprobar si tu tema cumple el requisito de velocidad de la Shopify Theme Store](https://red-king-software.github.io/gambit/es/guias/requisito-de-velocidad-de-la-theme-store/)

### Desarrollo de apps

Mira lo que cuesta tu app en una tienda, en tiempo de procesador y en datos, en cada página donde
carga. Antes de pedir Built for Shopify, estima su [límite de velocidad](#velocidad-para-built-for-shopify):
la app puede bajar como mucho 10 puntos la puntuación ponderada de Lighthouse en móvil de la página
de inicio, un producto y una colección.

```sh
npx @red-king-software/gambit tutienda.myshopify.com --app "tu app" --runs 3 --lang es
```

Guía: [Cómo probar si tu app cumple el requisito de rendimiento de Built for Shopify](https://red-king-software.github.io/gambit/es/guias/requisito-de-rendimiento-built-for-shopify/)

## Empezar

Necesitas **Node.js 22.19** o posterior y **Google Chrome** (o Chromium).

```sh
npx @red-king-software/gambit tutienda.com --lang es
```

1. Gambit carga la tienda dos veces, como un móvil y como un ordenador. Unos dos minutos, uno por
   dispositivo.
2. Muestra los resultados en el terminal.
3. Pregunta si quieres guardar el informe, y dónde:

```text
¿Guardar el informe? h = HTML, p = PDF, j = JSON, varios a la vez (hp), Intro = no: hp
Carpeta (Intro = C:\Users\tu-usuario): informes
```

<img src="docs/screenshots/progress.es.png" width="620" alt="Gambit midiendo una tienda: móvil hecho, escritorio cargando, 68 % hecho y quedan unos 40 s">

## Tareas habituales

Aquí `gambit` es la forma corta de `npx @red-king-software/gambit`. Para escribir solo `gambit`,
instálalo una vez con `npm install -g @red-king-software/gambit`. Los informes salen en inglés
salvo que añadas `--lang es`.

| Quiero... | Ejecuta |
| --- | --- |
| Medir la portada en móvil y en escritorio | `gambit tutienda.com --lang es` |
| Medir solo un dispositivo | `gambit tutienda.com --mobile` (o `--desktop`) |
| [Medir también una colección y un producto](#varias-páginas) | `gambit tutienda.com --pages` |
| [Elegir yo las páginas](#varias-páginas) | `gambit tutienda.com tutienda.com/products/taza` |
| [Ver lo que ganaría sin cada app](#lo-que-ganarías-sin-cada-app) | `gambit tutienda.com --impact` |
| [Comparar antes y después de un cambio](#antes-y-después) | `gambit compare antes.json despues.json` |
| [Guardar sin que pregunte, en un script o en CI](#opciones) | `gambit tutienda.com --save html,pdf --out informes` |
| [Que falle una comprobación de CI si las apps pesan demasiado](#límites-en-ci) | `gambit tutienda.com --mobile --fail-on heavy` |
| [Comprobar un tema con el requisito de velocidad de la Theme Store](#velocidad-para-la-theme-store) | `gambit tutema.myshopify.com --theme-store --runs 3` |
| [Comprobar una app con el límite de velocidad de Built for Shopify](#velocidad-para-built-for-shopify) | `gambit tutienda.myshopify.com --app "tu app" --runs 3` |
| [Usar los resultados en mi propio código](#usarlo-desde-código) | `import {runGambit} from '@red-king-software/gambit'` |

## Qué obtienes

| Salida | Qué es |
| --- | --- |
| **Terminal** | Un resumen: el veredicto, quién se lleva el tiempo, las cifras de la página, las apps y etiquetas más pesadas, los posibles restos, y el tema y la multimedia. |
| **HTML** | Un solo archivo con una pestaña para cada dispositivo. Puedes abrirlo sin conexión o mandarlo a quien quieras: sin peticiones externas y sin rastreo. |
| **PDF** | El mismo informe, listo para imprimir o adjuntar a un correo, con cada dispositivo en sus propias páginas. Lo genera Chrome. |
| **JSON** | Los datos, para tus propios scripts y para `gambit compare`, un archivo por dispositivo: `gambit-tutienda.com.json` y `gambit-tutienda.com-desktop.json`. |

<img src="docs/screenshots/terminal.es.png" width="560" alt="Resumen en el terminal, con el móvil y el escritorio uno al lado del otro">

## Cómo leer el informe

### Veredicto

El informe empieza por uno de estos tres veredictos. Cuando alguna app o etiqueta pesa más que
*Ligera*, además dice por cuál empezar.

| Veredicto | Cuándo |
| --- | --- |
| **Las apps pesan demasiado** | Al menos una app o etiqueta es muy pesada, o entre todas se llevan la mitad del tiempo de procesador o más. |
| **Las apps pesan bastante** | Al menos una es pesada, o entre todas se llevan una cuarta parte del tiempo de procesador o más. |
| **Las apps pesan poco** | Todo lo demás. |

El tema, Shopify y la página aparecen como contexto, pero nunca cuentan para el veredicto.

### Cifras de la página

La nota de velocidad, el tiempo hasta ver lo principal (LCP), el tiempo sin responder (TBT) y los
datos descargados, cada una valorada como **Bien**, **Mejorable** o **Mal** con los límites que usa
el propio Lighthouse.

### ¿Quién se lleva el tiempo?

Una barra reparte el tiempo de procesador en porcentajes: apps y etiquetas juntas en rojo, y después
Shopify, la propia página (HTML, estilos, scripts en línea), el tema y el trabajo que el navegador
no asocia a ningún archivo, en grises.

El tiempo de procesador es lo que un móvil de gama media dedica a ejecutar código, aplicar estilos y
dibujar la página mientras carga (perfil móvil de Lighthouse: procesador 4 veces más lento y 4G
lento). Lighthouse lo llama trabajo del hilo principal.

### Peso de cada app o etiqueta

Cada app y cada etiqueta recibe un peso según su tiempo de procesador o los datos que descarga, lo
que sea peor:

| Peso | Tiempo de procesador | o datos |
| --- | --- | --- |
| **Muy pesada** | 1000 ms o más | 1000 KB o más |
| **Pesada** | desde 500 ms | desde 500 KB |
| **Algo pesada** | desde 150 ms | desde 200 KB |
| **Ligera** | menos | menos |

![Apps y etiquetas, de más a menos pesadas, cada una con su peso en palabras](docs/screenshots/report-pieces.es.png)

### Posibles restos

Gambit señala código que a menudo se queda atrás al quitar una app: peticiones de apps que fallan
(404, 500...), librerías cargadas más de una vez (dos copias de jQuery, por ejemplo) y ScriptTag
antiguos. Son pistas, no certezas: compruébalas una a una antes de quitar nada.

### Tema y multimedia

Todo lo que carga la página aparte de las apps y las etiquetas, en cuatro grupos: el código del
propio tema (sus scripts y hojas de estilo), las imágenes, los vídeos y las fuentes. Cada grupo
muestra cuántos archivos tiene, su tiempo de procesador y sus datos, y cada archivo tiene un peso
con la misma escala que las apps. La sección dice también cuál es el elemento más grande de la
pantalla (LCP): una imagen, un vídeo o un texto, con su tamaño y quién lo carga.

Las imágenes, los vídeos y las fuentes que carga una app o una etiqueta se quedan con ella. Los
reproductores de YouTube, Vimeo o Wistia cuentan por ahora como etiquetas. Esta sección no cambia
el veredicto.

El informe termina con un pequeño glosario, y en [docs/thresholds.md](docs/thresholds.md) se explica
de dónde salen estas cifras (en inglés).

## Lo que ganarías sin cada app

```sh
npx @red-king-software/gambit tutienda.com --impact --runs 3 --impact-top 5 --lang es
```

Con `--impact`, Gambit vuelve a cargar la tienda bloqueando cada app o etiqueta pesada y compara las
medianas: tiempo de hilo principal, Total Blocking Time, Largest Contentful Paint, puntuación y
bytes. En tu tienda no cambia nada: Chrome bloquea los archivos (`blockedUrlPatterns`). El
resultado es la columna *Si la quitas* del informe.

<details>
<summary>Ruido, mediciones y qué significa bloquear una app</summary>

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

</details>

## Varias páginas

Muchas apps solo cargan en algunas páginas: las reseñas y las ventas cruzadas en las fichas de
producto, los filtros en las colecciones. Mirando solo la portada no aparecen. Añade `--pages` y
Gambit mide también una colección y un producto de la misma tienda:

```sh
npx @red-king-software/gambit tutienda.com --pages --lang es
```

Para elegir tú las páginas, dale varias direcciones de la misma tienda:

```sh
npx @red-king-software/gambit tutienda.com tutienda.com/collections/cafe tutienda.com/products/taza --lang es
```

El resumen empieza por el veredicto de cada página y un mapa de apps: cada app o etiqueta con su
tiempo de procesador en cada página, para que destaquen las que solo cargan en las fichas de
producto. El informe HTML tiene una pestaña *Todas las páginas* con la misma tabla y el mismo mapa,
y una pestaña con el informe completo de cada página.

<details>
<summary>Cómo elige Gambit las páginas, los dispositivos y los nombres de archivo</summary>

Gambit encuentra las páginas en las que ya ha cargado, así que no hace peticiones de más: la primera
colección a la que enlaza la página (o `/collections/all` si no enlaza ninguna) y luego el primer
producto de esa colección. Donde un script dibuja los productos, lee sus direcciones en el código
de la página. Las tarjetas regalo van al final. Si la dirección que le das ya es una colección o un
producto, añade la otra. Una página que no encuentra o no puede cargar se queda fuera, y sigue con
las demás.

Varias páginas se miden solo en móvil, más o menos un minuto cada una. Añade `--desktop` para
escritorio, o `--mobile --desktop` para los dos.

El HTML y el PDF llevan todas las páginas (`gambit-tutienda.com-pages.html`). El JSON es un archivo
por página y dispositivo, con el nombre de la página: `gambit-tutienda.com.json`,
`gambit-tutienda.com-collections-cafe.json`, `gambit-tutienda.com-products-taza.json`. Con `--json`,
Gambit escribe una lista con todas las páginas en el orden en que las midió.

</details>

## Antes y después

```sh
npx @red-king-software/gambit tutienda.com --lang es --save json --out antes
# desinstala una app, cambia el tema...
npx @red-king-software/gambit tutienda.com --lang es --save json --out despues
npx @red-king-software/gambit compare antes/gambit-tutienda.com.json despues/gambit-tutienda.com.json --lang es
```

`gambit compare` pone dos informes JSON uno al lado del otro: las cifras de la página antes y
después, las apps y etiquetas que dejaron de cargar, las nuevas y los mayores cambios. También
guarda la comparación como `gambit-compare-<tienda>.json`.

<details>
<summary>Dispositivos y ruido</summary>

Cada JSON tiene un dispositivo. Para escritorio, compara los archivos `-desktop.json`.

Cada informe suele ser una sola carga, y dos cargas de la misma página sin cambios ya difieren. Los
cambios que no superan lo que medimos entre dos cargas así se marcan *dentro del ruido* (los
márgenes y cómo los medimos están en [docs/thresholds.md](docs/thresholds.md#comparing-two-reports),
en inglés). Gambit avisa también si los dos informes son de páginas, perfiles o versiones de
Lighthouse distintos.

</details>

## Límites en CI

`--fail-on` y `--budget` convierten la medición en una comprobación que pasa o falla, para CI o un
script. Gambit mide como siempre, añade una sección *Límites* al final del resumen y termina con el
código de salida `3` si algo pasa de un límite.

```sh
npx @red-king-software/gambit tutienda.com --mobile --lang es --fail-on heavy --budget time=1s,data=500kb
```

| Límite | Falla cuando |
| --- | --- |
| `--fail-on heavy` | Una app o etiqueta pesa eso o más: `a-bit-heavy` (algo pesada), `heavy` (pesada) o `very-heavy` (muy pesada). |
| `--budget time=1s` | Todas las apps y etiquetas juntas usan más tiempo de procesador (`ms` o `s`). |
| `--budget data=500kb` | Todas las apps y etiquetas juntas descargan más datos (`kb` o `mb`). |
| `--budget share=25%` | Todas las apps y etiquetas juntas se llevan una parte mayor del tiempo de procesador. |

Cada línea de la sección dice qué ha pasado del límite y, si es un total, qué app o etiqueta suma
más. Un límite es un máximo: un valor igual sigue dentro. `--budget` admite varios límites
separados por comas, o puede ponerse más de una vez.

Con varias páginas o los dos dispositivos, Gambit comprueba cada página y dispositivo, y cada línea
dice en cuál se ha pasado. Una página que no se pudo medir no se ha comprobado, así que entonces
termina con `1` aunque las demás estén dentro.

Los tiempos de procesador son los de Lighthouse en móvil, y dos cargas de la misma página difieren:
en 9 de cada 10 tiendas, menos de un 22 % del tiempo de procesador
([docs/thresholds.md](docs/thresholds.md#comparing-two-reports), en inglés). Deja algo de margen
sobre lo que mides hoy, o una comprobación puede fallar solo por el ruido.

Con `--json`, cada informe lleva `budget`: sus límites (`limits`), si ha pasado (`passed`) y lo que
ha fallado (`failures`). Un fallo de tipo (`type`) `grade` nombra la app o etiqueta (`pieceId`,
`name`, `grade`); uno de tipo `time`, `data` o `share` da el valor (`value`) y el límite (`limit`),
en ms, bytes o porcentaje entero, y la app o etiqueta que más suma (`heaviest`). La sección también
sale por stderr, así que se ve en los registros de CI.

## Velocidad para la Theme Store

Para quien desarrolla temas. La Theme Store pide a un tema una puntuación media de rendimiento de
Lighthouse de al menos 60 entre la página de inicio, un producto y una colección, en móvil y en
escritorio ([requisitos](https://shopify.dev/docs/storefronts/themes/store/requirements)).
`--theme-store` lo estima:

```sh
npx @red-king-software/gambit tutema.myshopify.com --theme-store --runs 3 --lang es
```

Gambit mide la página de inicio, encuentra una colección y un producto como hace `--pages`, y mide
cada una en móvil y en escritorio. El resumen termina con una sección *Theme Store*: la media de
cada dispositivo, la puntuación de cada página y si llega a 60. El informe HTML la muestra como una
tabla en su primera pestaña.

- **Mediciones.** Shopify recomienda la mediana de al menos tres mediciones por página. Con
  `--runs 3` cada puntuación es la mediana de tres mediciones de Lighthouse: 18 en total, unos 10
  minutos. Sin esa opción, cada puntuación sale de una sola medición.
- **Un tema sin publicar.** Usa su dirección de vista previa, con `?preview_theme_id=`. La colección
  y el producto que encuentra Gambit la conservan, y la sección dice qué tema mostró Shopify, o
  avisa si una página mostró otro.
- **Solo el tema.** La puntuación cuenta todo lo que hay en la página, también las apps y las
  etiquetas. Mide el tema en una tienda sin apps, como su tienda de demostración o una tienda de
  desarrollo.
- **Una estimación.** Es Lighthouse en tu ordenador o en tu máquina de CI, no la revisión de
  Shopify. Las puntuaciones cambian entre mediciones y entre máquinas, así que deja margen por
  encima de 60.

Termina con el código de salida `3` si un dispositivo no llega a una media de 60, y con `1` si una
página no se pudo encontrar o medir, así que también sirve como comprobación de CI. `--mobile` o
`--desktop` comprueba solo un dispositivo: la sección dice que el otro no se ha medido, y la
ejecución no falla por eso. Con `--json`, cada informe lleva `themeStore`: `minScore`, `passed`,
`previewThemeId` y, para cada dispositivo, sus páginas (`pages`, con `kind`, `url`, `score`, `runs`
y `theme`), lo que falta (`missing`), la media (`average`) y si llega (`passed`).

## Velocidad para Built for Shopify

Para quien desarrolla apps, y para tiendas que quieren comprobar una app. Built for Shopify pide
que una app no baje más de 10 puntos la puntuación de rendimiento de Lighthouse de la tienda
([requisitos](https://shopify.dev/docs/apps/launch/built-for-shopify/requirements)). Shopify mide
la puntuación en móvil de la página de inicio, un producto y una colección antes y después de
instalar la app, y las pondera con un 17 %, un 40 % y un 43 %
([cómo lo prueba Shopify](https://shopify.dev/docs/apps/build/performance/storefront)). `--app` lo
estima:

```sh
npx @red-king-software/gambit tutienda.myshopify.com --app "tu app" --runs 3 --lang es
```

Gambit mide la página de inicio, encuentra una colección y un producto como hace `--pages`, y mide
cada una en móvil. En cada página donde carga la app, vuelve a medir con los archivos de la app
bloqueados. El resumen termina con una sección *Built for Shopify*: cuántos puntos quita la app a
la puntuación ponderada, la puntuación de cada página con ella y sin ella, y un ✓ o un ✗ frente al
límite. El informe HTML la muestra como una tabla en su primera pestaña.

- **El nombre.** Usa el nombre de la app tal como sale en el informe, o parte de él:
  `--app klaviyo` o `--app "judge.me"`. Dan igual las mayúsculas, los espacios y la puntuación. Si
  coinciden varias apps o etiquetas, Gambit las bloquea juntas, y la sección dice qué ha bloqueado.
  Si no coincide ninguna, dice cuáles ha encontrado.
- **Mediciones.** Con `--runs 3`, cada puntuación es la mediana de tres mediciones con la app y
  tres sin ella: hasta 18 en total, unos 10 minutos. Sin esa opción, cada puntuación sale de una
  sola medición, y una no basta para distinguir unos pocos puntos.
- **Una estimación.** Shopify instala la app; Gambit bloquea sus archivos. El código que la app
  añade al tema, como scripts o estilos dentro de la página, sigue cargando, así que la bajada real
  puede ser mayor. Para comprobar tu propia app, mide una tienda de desarrollo con un tema limpio,
  como Horizon, y sin otras apps, como sugiere Shopify.

Termina con el código de salida `3` si la app quita más de 10 puntos, y con `1` si no se ha podido
comprobar: una página no se pudo encontrar o medir, o ninguna app coincide con el nombre. `--app`
mide en móvil, como Shopify, así que no admite `--desktop` solo. Funciona con `--impact`, que sigue
probando las demás apps, y con `--theme-store`. Con `--json`, cada informe lleva `app`: las apps y
etiquetas que ha encontrado en esa página y lo que cambió al bloquearlas (`impact`), y
`builtForShopify`, la misma en todos los informes: `app`, `maxDrop`, `found`, `withApp`,
`withoutApp`, `change`, `passed` y, para cada página, su `kind`, `url`, `weight`, `pieces`,
`withApp`, `withoutApp` y `runs`.

## Opciones

```text
gambit <url-de-la-tienda> [opciones]
gambit <url-de-página> <url-de-página>... [opciones]
gambit compare <antes.json> <después.json> [--lang en|es] [--json] [--out <carpeta>]

  --pages             Mide también una colección y un producto de la tienda
  --theme-store       Comprueba el requisito de velocidad de la Theme Store:
                      media de 60 entre el inicio, una colección y un
                      producto, en móvil y en escritorio
  --app <nombre>      Comprueba el límite de velocidad de Built for Shopify
                      para esta app: puede bajar la puntuación en móvil 10
                      puntos como mucho
  --mobile            Mide solo con el perfil móvil de Lighthouse
  --desktop           Mide solo con el perfil de escritorio de Lighthouse
  --save <formatos>   Guarda sin preguntar: html, pdf, json o all (--save html,pdf)
  --out <carpeta>     Carpeta de los archivos (por defecto, la actual)
  --impact            Vuelve a medir bloqueando cada app y estima la ganancia
  --impact-top <n>    Con --impact, prueba solo las n apps y etiquetas más pesadas
  --runs <n>          Mediciones de Lighthouse por página; el informe usa la
                      mediana (por defecto 1)
  --lang <en|es>      Idioma (por defecto en)
  --json              Escribe el JSON en la salida estándar en vez del resumen
  --fail-on <peso>    Termina con el código 3 si una app o etiqueta pesa esto o
                      más: a-bit-heavy, heavy o very-heavy
  --budget <límites>  Termina con el código 3 si todas las apps y etiquetas
                      juntas pasan de estos límites:
                      time=500ms,data=500kb,share=25%
  --chrome-path <r>   Chrome o Chromium que usar
  -h, --help          Muestra esta ayuda
  -v, --version       Muestra la versión
```

Gambit solo pregunta cuando se ejecuta en un terminal. En un script, en CI o con `--json` guarda
solo lo que diga `--save`, y con los dos dispositivos `--json` escribe una lista con el informe del
móvil primero. Comprueba la carpeta antes de cargar la tienda, así que una errata no te cuesta una
medición.

En CI, en una tubería o con `NO_COLOR` o `TERM=dumb`, escribe una línea por paso en lugar de la
barra de progreso. Los archivos que guarda son enlaces que puedes pulsar en los terminales que los
admiten.

| Código de salida | Significado |
| --- | --- |
| `0` | La medición ha terminado, y las comprobaciones pedidas han pasado: `--fail-on`, `--budget`, `--theme-store`, `--app`. |
| `1` | Ha fallado el análisis o el guardado. Con una comprobación, también si una página no se pudo encontrar o medir, o si ninguna app coincide con `--app`. |
| `2` | Los argumentos no son válidos, o Gambit no puede escribir en la carpeta. |
| `3` | Algo ha pasado de los límites de `--fail-on` o `--budget` ([Límites en CI](#límites-en-ci)), un dispositivo no llega a una media de 60 con `--theme-store` ([Velocidad para la Theme Store](#velocidad-para-la-theme-store)), o la app quita más de 10 puntos con `--app` ([Velocidad para Built for Shopify](#velocidad-para-built-for-shopify)). |

Con `NO_COLOR=1` el terminal sale sin colores, y con `GAMBIT_DEBUG=1` se muestran los errores
completos.

## Cómo sabe Gambit qué app es cada cosa

Shopify deja marcas claras en el HTML y en las URL de una tienda con tema Liquid. Gambit las lee en
un orden fijo, de los bloques de app a los proveedores conocidos, y cada fila del informe dice qué
regla la colocó ("bloque de app en el HTML", "proveedor conocido"...). Al abrir la fila aparecen
todas las reglas que encajaron.

<details>
<summary>Las nueve reglas, por orden</summary>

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

En [docs/attribution.md](docs/attribution.md) están los detalles y lo que vimos al comprobar estos
patrones en tiendas reales (en inglés).

</details>

<details>
<summary>Límites</summary>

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
- El código que una app o una agencia pegó directamente en los archivos del tema cuenta como tema o
  página. Un script en línea solo cuenta para una app o una etiqueta si su id, una variable global
  que define o sus URL nombran exactamente una de las que hay en la misma página.
- Las tiendas headless (Hydrogen y similares) no tienen bloques de app, así que las apps solo se
  reconocen por los dominios de sus proveedores. El informe lo avisa.
- Los nombres de las apps salen del identificador del bloque en el HTML (`judge-me-reviews` pasa a
  "Judge Me Reviews") y pueden no coincidir exactamente con la App Store. Los píxeles web aparecen
  por su número, porque la página no dice de qué app son, salvo que un ID de cuenta de su
  configuración aparezca en las peticiones de exactamente una app o etiqueta de la página.

</details>

## Usarlo desde código

```js
import {runGambit, renderHtml} from '@red-king-software/gambit';

const report = await runGambit('tutienda.com', {lang: 'es'});
console.log(report.verdict, report.pieces.slice(0, 5));
```

El JSON usa códigos cortos en inglés que no cambian con el idioma:

| Campo | Valores |
| --- | --- |
| `verdict` | `too-heavy` (las apps pesan demasiado), `heavy` (pesan bastante) o `light` (pesan poco) |
| `pieces[].grade` | `very-heavy` (muy pesada), `heavy` (pesada), `a-bit-heavy` (algo pesada) o `light` (ligera) |
| `totals.appsPercent` | El porcentaje entero del tiempo de procesador que se llevan entre todas las apps y etiquetas, el mismo que muestra el informe y usa el veredicto. |
| `budget` | Solo con `--fail-on` o `--budget`: `limits`, `passed` y `failures` ([Límites en CI](#límites-en-ci)). `checkBudget(report, limits)` hace la misma comprobación desde código. |
| `themeStore` | Solo con `--theme-store`, la misma en todos los informes de la ejecución ([Velocidad para la Theme Store](#velocidad-para-la-theme-store)). `checkThemeStore(reports)` hace la misma comprobación desde código. |
| `app`, `builtForShopify` | Solo con `--app` ([Velocidad para Built for Shopify](#velocidad-para-built-for-shopify)). `runPages` y `runGambit` admiten la misma opción `app`, y `checkApp(reports)` hace la comprobación. |
| `scores` | Solo con `--runs` de 2 o más: la puntuación de rendimiento de cada medición, en orden. El resto del informe sale de la medición mediana por tiempo de procesador. |
| `themeAndMedia` | `themeCode` (código del tema), `images`, `videos` y `fonts`, cada uno con `count`, `transferBytes`, `mainThreadMs` y sus `files`, de más a menos pesado, cada uno con su `grade`. `lcp` es el elemento más grande de la pantalla: `type` (`image`, `video` o `text`), su archivo y quién lo carga. Los informes de la 0.2 y anteriores no lo tienen. |

<details>
<summary>Escritorio, guardar, varias páginas y comparar desde código</summary>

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

Para comparar dos informes guardados:

```js
import {compareReports, readReport} from '@red-king-software/gambit';

const c = compareReports(readReport('antes.json'), readReport('despues.json'));
console.log(c.pieces.filter(p => p.status === 'gone'), c.page.mainThreadMs);
```

</details>

## Desarrollo

```sh
npm ci
npm run build
npm test            # pruebas unitarias, sin red
npm run test:a11y   # revisión de accesibilidad del informe HTML con axe-core (necesita Chrome)
npm run test:live   # carga tiendas Shopify públicas reales con Lighthouse (necesita Chrome, unos minutos)
```

`npm run test:live` comprueba las reglas de atribución en tiendas reales. Puedes elegir las tiendas
con `GAMBIT_LIVE_STORES=una.com,otra.com`. Para contribuir, consulta
[CONTRIBUTING.md](CONTRIBUTING.md) (en inglés).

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
