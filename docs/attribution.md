# How Gambit attributes requests

Gambit has to answer one question for every request and every slice of main-thread time:
**who put this on the page?** This document lists the rules, in the order Gambit applies them,
and what we saw on real stores when we checked each one.

## What we checked

On 4 December 2026 we loaded the home page of 27 public, well-known stores with Lighthouse 13.7
(mobile profile) and kept every request, the main-thread trace and the HTML. Of those 27:

- 18 use a Liquid (Online Store 2.0) theme,
- 7 are headless Shopify storefronts (Hydrogen on Oxygen or similar),
- 2 turned out not to be Shopify stores.

The figures below come from the 18 Liquid stores. We do not publish store names or per-store
results; the point is to know which patterns are reliable.

## The rules

### 1. Ignored

`_lighthouse-eval.js` (Lighthouse's own code), `chrome-extension:`, `data:` and `blob:` URLs.

### 2. Shopify's proxy is unwrapped

Some ScriptTag scripts are served through `https://cdn.shopify.com/proxy/<hash>/<host>/<path>`.
Gambit reads them as `https://<host>/<path>`. **Seen:** 9 of 117 ScriptTag URLs.

### 3. App blocks and app embeds

Shopify wraps every app block and app embed in comments:

```html
<!-- BEGIN app block: shopify://apps/<handle>/blocks/<block>/<uuid> -->
...
<!-- END app block -->
```

Every URL inside the block belongs to that app, and so does the rest of that vendor: the same
third-party-web entity, root domain or host (shared hosting such as `cloudfront.net` is claimed by
full host only). If two apps claim the same vendor, nobody gets it. Files of public library CDNs
(rule 9) and video players (rule 11) are claimed one by one, never the whole vendor.

Inline scripts inside a block also count for the app: Chrome records the line and column of every
script it runs, and Gambit checks whether that position falls inside a block.

**Seen:** all 18 Liquid stores have app blocks (115 in total). 15 blocks contain no URL at all,
which is why the next rules exist.

### 4. Theme app extensions

App files are served from `https://cdn.shopify.com/extensions/<id>/<folder>/assets/<file>`.
The `<id>` is a per-version id, **not** the uuid in the block comment.

- If the id appears inside an app block, the file is that app's.
- App embeds add their scripts **after** the blocks, outside any block. **Seen:** 25 of 49
  extension ids in the HTML were outside every block. For those, Gambit looks at what the script
  loads (an embed that loads `sdk.<vendor>.com` belongs to the app that claims that vendor), then at
  names: folder (`gdpr-backpack-990`) and file name (`consentmo_cookie_consent.js`).
- If nothing matches, the extension becomes its own piece, named after its folder, or
  "App extension <id>" when the folder is only a version or a date.

### 5. Web pixels

`/web-pixels@<build>/web-pixel-<id>@<version>/...` (app pixels), `/web-pixels@<build>/custom/web-pixel-<id>@...`
(custom pixels) and `web-pixel-shopify-*` (Shopify's own). The pixel list in the HTML
(`webPixelsConfigList`) says which are app pixels (`type: APP`) and which are custom (`CUSTOM`).
Requests made inside a pixel's sandbox iframe belong to that pixel.

**Seen:** 276 app pixels and 127 custom pixels across the 18 stores. Strict pixels run in web
workers (352 worker scripts) and lax ones in sandboxed iframes (101). In our traces, each of those
iframes used about 1 ms of main-thread time on the page: Chrome runs them in a separate process. So
pixels show up in KB and requests, and barely in processor time. That is a property of Shopify's
sandbox, not a gap in Gambit.

The page does not say which app owns a pixel, so pixels are named by id ("App pixel 1234"), with
one exception. The pixel list also holds each app pixel's settings, which usually include an account
or pixel ID: a Klaviyo company ID, a Meta pixel ID, a Clarity project ID. When one of those IDs
appears, as a whole word, in the URL of a request that belongs to exactly one app or tag of the page,
the pixel takes its name ("Pixel · Klaviyo Email Marketing SMS"), labelled "named by an ID in its
settings". The pixel stays a piece of its own: the evidence is weaker than an app block.

Only settings that look like IDs count: 6 characters or more, with a digit or with upper and lower
case letters, or 8 digits or more. Words such as `default` or `custom` matched unrelated requests.
Requests to the store's own domain, public library CDNs and shared hosting do not count either.

**Seen:** on 10 December 2026, on 47 pages of 16 stores, 46 of the 168 app pixels that loaded took
a name this way, after 10 different apps and tags. Each app (`apiClientId`) took the same name on
every store where it was named. Matching every setting of 5 characters or more named more pixels,
but some after the wrong app or after a CDN, so the rule above is stricter.

### 6. Legacy ScriptTags

The `asyncLoad` function Shopify prints in the page lists the ScriptTag URLs (`var urls = [...]`).
Each one is an app; if it matches an app with a block (same vendor or name), it joins that app.

**Seen:** all 18 Liquid stores still load ScriptTags (117 in total).

### 7. App proxies

Requests to `/apps/<path>` on the store's own domain go through an app proxy. They join whoever
loaded them; if nobody can be found, they become "App proxy /apps/<path>". **Seen:** 13 of 18 stores.

### 8. Theme, content and Shopify

| Pattern | Owner |
| --- | --- |
| `/cdn/shop/t/<n>/...`, `cdn.shopify.com/s/files/.../t/<n>/assets/` | Theme |
| `cdn.shopify.com/oxygen-v2/...` | Storefront code (headless) |
| `/cdn/shop/files/`, `/products/`, `/collections/`, `/videos/`... and `cdn.shopify.com/s/files/`, `cdn.shopify.com/videos/c/` | Store content |
| `/cdn/shopifycloud/`, `/cdn/wpm/`, `cdn.shopify.com/*`, `*.shopify.com`, `*.shopifysvc.com`, `shop.app`, store endpoints such as `/cart`, `/checkouts`, `/api` | Shopify |
| Inline scripts Shopify prints outside blocks: those marked `data-source-attribution="shopify.…"` (dynamic checkout buttons, the exit interstitial), the loader of the web pixels manager (`var wpmLoader=`) and the loader of legacy ScriptTags (`function asyncLoad`) | Shopify |
| The HTML document (parsing, style, layout, the inline scripts outside blocks that rule 13 does not give to an app or a tag) | Page |
| Work Chrome does not tie to any URL | Browser |

**Seen:** on 40 pages of 14 stores (December 2026), inline scripts outside app blocks took 14.1 s
of processor time, and 6.6 s of it was Shopify's own: 5.2 s for the loader of the web pixels
manager, 0.9 s for the dynamic checkout buttons and 0.4 s for the exit interstitial.

### 9. Public CDNs for libraries and fonts

Anyone can load a file from jsDelivr, cdnjs, unpkg, Google Hosted Libraries
(`ajax.googleapis.com`), the jQuery, Bootstrap and Microsoft CDNs, esm.sh, JSPM, Google Fonts,
Adobe Fonts (Typekit) or Font Awesome, so the CDN says nothing about who chose the file. Such a
file belongs to whoever loaded it:

- the app or tag whose script or stylesheet loaded it (a font follows the stylesheet that asked
  for it);
- the theme, when the page's own HTML or the theme's code loaded it;
- the CDN's name ("JSDelivr CDN"), as a tag, when nothing says who loaded it.

A file of these CDNs inside an app block belongs to that app, but it does not claim the rest of
the CDN. With `--impact`, blocking an app blocks its own files on these CDNs, not the whole CDN,
which the theme may use too.

**Seen:** 13 of those 14 stores load files from these CDNs, 190 in all: 60 loaded by an app, 27 by
a tag, 61 by the theme or the HTML, and 42 with nothing to say who. On one home page, a carousel
library that the theme loads from jsDelivr took 2.5 s of processor time; counted as a tag, it made
the apps look too heavy.

### 10. Name matching

A vendor whose domain or third-party-web name matches **exactly one** installed app is linked to
it, for example `rebuyengine.com` and `rebuy-personalization-engine`. Common words (app, reviews,
marketing, sms, google, facebook...) are ignored so they cannot link anything on their own. These
links are labelled "matched by name" in the report.

### 11. Video players

A YouTube, Vimeo, Wistia, Brightcove or Vidyard player is a known vendor, but a theme section with
a video uses one as often as an app does. So a player goes with whoever loaded it:

- the app whose block holds it or whose script loaded it;
- the theme, when the page's own HTML or the theme's code placed it. The player, its scripts and
  its video stream then go to the *Videos* group of the theme and media section, labelled "Theme
  video player", and do not count towards the verdict;
- the player's name, as a tag, when a tag manager or nothing known loaded it.

**Seen:** on 10 December 2026, on 35 pages of 12 stores with a Liquid theme, video players appeared
on 2 stores, both placed by the page's HTML. On one home page a background video from Vimeo
downloaded 4.3 MB while the page loaded, with almost no processor time. Counted as a tag, it made
the apps look too heavy on its own.

### 12. Everything else

Known vendors from [third-party-web](https://github.com/patrickhulce/third-party-web) become
third-party tags under their name. An unknown host loaded by an app's script belongs to that app
(Gambit follows the initiator chain). Otherwise it becomes a tag named after its domain, even when
a tag manager loaded it: the report should name the vendor, not the container.

### 13. Code pasted into the theme

Apps and agencies often paste code into `theme.liquid` or a snippet instead of using an app block:
an install snippet that loads the vendor's file, a widget's helper, a library. Chrome tells Gambit
which inline script ran, and Gambit gives a script outside app blocks to an app or a tag when its
marks name **exactly one** app or tag already found on the same page:

- its `id`: the first part names the app (`consentmo-…`), the whole id starts with the app's name
  (`back-in-stock-…`), or the first part is the prefix that the app's own block uses for its ids and
  `data-` attributes (`oke-widget-resize` and Okendo's `oke-reviews-settings`);
- a global it defines with the app's or the tag's name (`var Tagalys`, `window.KiwiSizing = …`);
- the URLs in its code, when they belong to that app or tag. The store's own domains, public
  library CDNs and shared hosting (S3, CloudFront...) do not count: they say nothing about who wrote
  the code.

Words of the store's own name never count, since an app may be named after the store. If the marks
name two apps or tags, or none, the script stays with the page. These scripts are labelled "code
pasted in the theme" in the report, as a file of the page with the script's id.

**Seen:** on 10 December 2026, on 35 pages of 12 stores with a Liquid theme, inline scripts outside
app blocks and Shopify's code took 6.1 s of 504 s of processor time. These rules gave 1.3 s of it
to 27 apps and tags. Most of it was a reviews app's widget script (up to 0.37 s on a page) and a
search tool's library (up to 0.30 s). Another 0.16 s was the ScriptTag loader, now Shopify's.
Checking each link by hand, a first version made three wrong ones: to an app named after the store,
through a subdomain of the store, and through the store's own API on shared hosting. The rules
above leave the three with the page. No verdict changed.

## Limits

- Gambit sees one page load of one page (the URL you give it), on a simulated mobile device.
- App names come from the block handle (`judge-me-reviews` becomes "Judge Me Reviews"), which may
  differ from the App Store name.
- Code that an app or an agency pasted into theme files is part of the theme or the page, unless
  it loads a vendor that an app claims, or it is an inline script whose marks name one app or tag
  of the page (rule 13). Pasted code of an app that loads nothing else on the page, or that carries
  no mark, stays with the page. The same goes for a file on a public library CDN that such code
  loads.
- A library loaded by one app and then used by others (a shared jQuery) counts for the app that
  loaded it: Chrome ties the time to the library's file.
- Headless storefronts have no app blocks: apps are recognised only by their vendors.
- Requests that a theme's video player makes to other known vendors (an ad or analytics service
  inside a YouTube player, for instance) are still tags under that vendor's name.
