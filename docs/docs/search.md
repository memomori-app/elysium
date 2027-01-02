---
title: Search, agents and dates
nav: Search and more
description: How search works, what the client script does, the files for language models and crawlers, and where "Last updated" comes from.
---

## Search

Open search from the sidebar, or press <kbd>Ctrl</kbd> <kbd>K</kbd>
(<kbd>⌘</kbd> <kbd>K</kbd> on a Mac).

- The build writes `search-index.json`, with one entry per `h2` and `h3`
  section and one for each page's opening text.
- The client loads MiniSearch and the index on first use, so pages load none
  of it up front.
- An empty search lists the last five pages you opened, then the current
  page's `h2` and `h3` sections. The browser keeps the visited pages in
  `localStorage`, per site. Pages the site no longer has are left out.
- Results that hold every word of the query come up. When there are none, those
  that hold some of the words do. Filler words such as "how" and "the" count
  only on their own.
- Words match by prefix, and `publishing` also finds `publish`. A word of five
  letters or more that the site doesn't use is taken as a typo.
- `instantPages` is found by `instant`, `pages` or the whole name.
- Japanese and Chinese words are found anywhere in a sentence.
- The index holds only each example's output, not its source, so a word in an
  example matches once.

## Client

`startDocs()` from `@memomori-app/elysium/client` is the browser script. The
CLI's theme runs it for you. It:

- keeps the sidebar's scroll position between pages
- marks the current section in "On this page"
- turns to the previous or next page on <kbd>←</kbd> and <kbd>→</kbd>
- opens search on <kbd>Ctrl</kbd> <kbd>K</kbd>
- runs the copy button on each code block
- runs tabs and sliders, and opens the tab, item or slide a link points into
- opens pages without a page load

The arrow keys scroll a code block or table that scrolls sideways instead of
turning the page, and do nothing while you select text. Pass
`{ arrowKeys: false }` or `{ searchKey: false }` to turn off either key, and
`{ instantPages: false }` to load every page in full.

`startDocs()` returns a function that removes every listener it added. Call it
before you run `startDocs()` again, as on a site that swaps pages without a
reload.

A `button` with a `data-copy` attribute copies that text, so you can place
copy buttons of your own:

```html
<button data-copy="npm install @memomori-app/elysium">Copy</button>
```

## Instant pages

A link to another page of the site swaps in that page's content without a page
load. The sidebar, its scroll position and the theme stay as they are. The
script fetches the page when the reader points at the link, so it is often
there before the click.

- Only `.elysium-main` and "On this page" change, along with the page's title
  and the rest of its `head`. When anything else differs, as with another
  [template](template.md), the page loads in full.
- Every page is still a file of its own. It loads as usual without JavaScript,
  and in browsers without the
  [Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API),
  such as Firefox before 147 and Safari before 26.2.

It is on by default. To turn it off, set `instantPages` in `elysium.json`, or
in the options of the Vite plugin, `createDocs` or `buildDocs`:

```json
{ "instantPages": false }
```

> [!WARNING] Scripts of your own
> A script in your template runs once, not on every page. If it changes the
> content, such as one that draws charts, run it again after each swap:
>
> ```js
> document.addEventListener('elysium:page', drawCharts)
> ```

## For agents and crawlers

- `llms.txt` lists every page by section, each with its description and a link
  to its Markdown copy.
- `llms-full.txt` holds every Markdown copy in one file.
- Each page has a Markdown copy at its URL plus `.md`, linked from the page as
  `rel="alternate"` and from its "View as Markdown" button. An `example` fence
  there reads as a plain `md` fence.
- `%% comments %%` and `<!-- comments -->` stay out of the page, search, the
  Markdown copies and any `.md` file in `_assets`. In code they stay as written.
- `sitemap.xml` lists every page with its `lastmod`, when you set a site URL.
  Add it to your `robots.txt`.

## Last updated

`{{.updated}}` and `lastmod` come from the last git commit that touched the
page's file. A page git has not seen gets neither.

> [!WARNING] Shallow clones
> A build without git history, such as a shallow clone in CI, shows the wrong
> date or none. Fetch the full history before you build.

`createDocs`, `buildDocs` and the Vite plugin take an `updated` option to date pages another way. It gets each
page's path inside the folder and returns a `YYYY-MM-DD` date, or `undefined`
for none. Elysium then never runs git.
