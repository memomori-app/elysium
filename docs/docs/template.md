---
title: Template
description: The placeholders a page template can use, how to change part of Elysium's own, and how a page picks its own.
---

The template is the HTML shell around each page. Elysium uses its own unless
you give one:

- `--template` on the command line
- `"template"` in `elysium.json`
- the Vite plugin's `template` option

Point it at a file to wrap every page, or at a [folder](#a-template-per-page)
that pages pick from. With none of these, Elysium uses a `_templates` folder
beside the pages if there is one.

The template is a [Go template](https://pkg.go.dev/text/template). A
placeholder is a field, written with a leading dot: `{{.title}}`.

Elysium never reads text in the page as template code. A placeholder it does
not know fails the build, so a typo never reaches readers.

## Placeholders

| Placeholder           | Value                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `{{.lang}}`           | `lang`, such as `en`                                                                                                                     |
| `{{.title}}`          | the page title, escaped                                                                                                                  |
| `{{.badge}}`          | the page's [badge](pages.md#badges), escaped, or empty                                                                                   |
| `{{.documentTitle}}`  | `Install — Acme` for the `<title>`, or the title alone when it is the site name                                                          |
| `{{.description}}`    | the page description, escaped, or empty                                                                                                  |
| `{{.name}}`           | the site name, escaped                                                                                                                   |
| `{{.url}}`            | `siteUrl` plus the page route                                                                                                            |
| `{{.home}}`           | the route of the root page                                                                                                               |
| `{{.base}}`           | the base, such as `/docs`, or empty                                                                                                      |
| `{{.markdown}}`       | the route of the Markdown copy                                                                                                           |
| `{{.markdownLink}}`   | a "View as Markdown" button that opens the copy                                                                                          |
| `{{.image}}`          | the URL of the page's social card; empty without `og`                                                                                    |
| `{{.updated}}`        | a `p.elysium-updated` with the last commit date                                                                                          |
| `{{.nav}}`            | a `details` menu for phones and a sticky `nav`, each with the search button                                                              |
| `{{.navPages}}`       | the page links alone, for a [nav of your own](#a-nav-of-your-own)                                                                        |
| `{{.sidebar}}`        | `{{.nav}}` under the [header](build.md#header); on phones a bar whose menu slides in                                                     |
| `{{.search}}`         | the search button alone, for a page without `{{.nav}}`                                                                                   |
| `{{.searchIcon}}`     | the search button as an icon, for a header                                                                                               |
| `{{.content}}`        | the rendered page; wrap it in `.charon`                                                                                                  |
| `{{.contentsInline}}` | "On this page" above the content; `docs.css` hides it                                                                                    |
| `{{.contents}}`       | the "On this page" column                                                                                                                |
| `{{.footer}}`         | the previous and next links                                                                                                              |
| `{{.meta}}`           | the icon, description, Open Graph and Twitter tags, with the card if `og` is set                                                         |
| `{{.head}}`           | extra head tags: the KaTeX stylesheet, the `font` stylesheet and family, your `stylesheets` and `scripts`, and the `instantPages` switch |
| `{{.themeScript}}`    | the script that applies the reader's saved light or dark; empty without the theme button                                                 |
| `{{.frontmatter}}`    | the page's [frontmatter](#frontmatter), every string escaped                                                                             |
| `{{.labels}}`         | the [labels](labels.md), escaped, such as `{{.labels.search}}`                                                                           |

Search and <kbd>Ctrl</kbd> <kbd>K</kbd> work on a page that has the search
button, from `{{.sidebar}}`, `{{.nav}}`, `{{.search}}` or `{{.searchIcon}}`.

## The default

Elysium's own template:

```go-template
<!doctype html>
<html lang="{{.lang}}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{{.documentTitle}}</title>
    <link rel="canonical" href="{{.url}}" />
    <link rel="alternate" type="text/markdown" href="{{.markdown}}" />
    <link rel="stylesheet" href="{{.base}}/_elysium/index.css" />
    {{.meta}}
    {{.head}}
    {{.themeScript}}
    {{block "elysium-head" .}}{{end}}
    <script type="module" src="{{.base}}/_elysium/index.js"></script>
  </head>
  <body>
    {{block "elysium-body" .}}
    <main class="elysium-layout">
      {{.sidebar}}
      <div class="elysium-main">
        <article class="charon">
          <div class="elysium-title">
            <h1>{{.title}}{{with .badge}} <span class="elysium-badge">{{.}}</span>{{end}}</h1>
            {{.markdownLink}}
          </div>
          {{with .description}}<p class="elysium-description">{{.}}</p>{{end}}
          {{.contentsInline}}
          {{.content}}
        </article>
        {{.updated}}
        {{.footer}}
      </div>
      {{.contents}}
    </main>
    {{end}}
  </body>
</html>
```

The package ships it as `templates/elysium.html`, with its layout in
`docs-layout.css`. Set the logo, links and theme button in the
[`header`](build.md#header) option, without a template. A template with a header
of its own uses `{{.nav}}` in place of `{{.sidebar}}`.

### Change part of it

Every template can call the default as `elysium` and fill its two blocks:

- `elysium-head` goes at the end of the `head`.
- `elysium-body` replaces the docs layout.

This template adds a stylesheet and keeps the rest:

```go-template
{{template "elysium" .}}
{{define "elysium-head"}}<link rel="stylesheet" href="/brand.css" />{{end}}
```

To change more, copy the default and edit it.

## Logic

Every placeholder but `{{.frontmatter}}` and `{{.labels}}` is a string, and an
empty one is false, so the template can branch on it:

```go-template
{{with .description}}<meta name="description" content="{{.}}" />{{end}}
{{if .image}}<meta property="og:image" content="{{.image}}" />{{end}}
```

- `{{define}}` and `{{template}}` name a block and reuse it.
- `{{- ` and ` -}}` trim the white space beside an action.
- `{{/* a note */}}` is a comment.

Values hold finished HTML, escaped where the table says so: print them as they
are.

## A template per page

Make the template a folder:

```text
docs/
  _templates/
    _base.html   the shell the templates share
    page.html    the docs layout
    home.html    the home page
    blog/
      post.html  a blog post
```

A page names its template in frontmatter, by its path in the folder:

```md
---
template: home
---
```

- `template: blog/post` picks `blog/post.html`; the `.html` is optional.
- A page that names no template uses `page.html`, or Elysium's own template
  when the folder has no `page.html`. So a folder with only `home.html`
  changes the home page alone.

### Shared files

Files that start with `_` are shared: every template can call them by their
path, and a page cannot pick one. Leave a `{{block}}` open in a shared file and
fill it from each template:

```go-template
{{/* _base.html */}}
<!doctype html>
<html lang="{{.lang}}">
  <head>
    <title>{{.documentTitle}}</title>
    <link rel="stylesheet" href="{{.base}}/_elysium/index.css" />
    {{.meta}}
    {{.head}}
    <script type="module" src="{{.base}}/_elysium/index.js"></script>
  </head>
  <body>
    {{block "body" .}}{{end}}
  </body>
</html>
```

```go-template
{{/* home.html */}}
{{template "_base.html" .}}
{{define "body"}}
<main class="home">
  <header>
    <h1>{{.name}}</h1>
    {{.search}}
  </header>
  <article class="charon">{{.content}}</article>
</main>
{{end}}
```

Each template gets its own copy of the shared files, so the `body` that
`home.html` defines never reaches a page on `page.html`.

A template prints what it holds outside its `{{define}}`s, here the call to
`_base.html` and the line breaks around it. So a template that calls no shared
file is a whole page of its own.

### Checks

The build checks every template and lists every problem at once:

- a page that names a template the folder lacks
- a page that names a shared template
- a template that does not parse, even one no page uses yet

> [!NOTE]
> The folder holds templates only. Elysium reads its `.html` files and serves
> nothing from it, even when it sits inside the docs. Put stylesheets and
> images in the [assets](build.md) folder.

## Make a front page

Elysium has one layout, so a front page needs a template of your own. Create
`_templates/home.html` in the docs folder:

```go-template
{{template "elysium" .}}
{{define "elysium-head"}}
<style>
  .home { max-width: 48rem; margin: 0 auto; padding: 6rem 1rem; }
  .home h1 { font-size: 3rem; }
</style>
{{end}}
{{define "elysium-body"}}
<main class="home">
  <h1>{{.title}}</h1>
  <p>{{.description}}</p>
  {{with index .frontmatter "start"}}<a href="{{$.base}}/{{.}}">Get started</a>{{end}}
  <article class="charon">{{.content}}</article>
</main>
{{end}}
```

Then pick it in the frontmatter of `index.md`. `start` is the page the link
opens:

```md
---
template: home
start: docs/install
---
```

`elysium-body` replaces the sidebar and the rest of the layout on that page
alone. Every other page keeps `page.html`, or Elysium's own template without
one.

## Frontmatter

`{{.frontmatter}}` holds every field of the page's frontmatter, with lists and
nested fields as they are and every string escaped. A home page can keep its
words in its Markdown:

```md
---
template: home
start: docs/install
---
```

```go-template
<a href="{{.base}}/{{.frontmatter.start}}">Get started</a>
```

A field the page lacks fails the build, like a placeholder Elysium does not
know. Where a field is optional, read it with `index`:
`{{with index .frontmatter "start"}}…{{end}}`.

## Layout

`{{.sidebar}}`, the main column and `{{.contents}}` are siblings, so a
three-column grid lays them out. `docs-layout.css` does that, and stacks them
on narrow screens.

### A nav of your own

On phones, `{{.nav}}` puts a menu button and the search in a row of their own. To
put them in your site's header, build the nav from `{{.navPages}}`, `{{.search}}`
and `{{.searchIcon}}`. The menu button opens the sheet by its `id`:

```html
<header>
  <button
    type="button"
    popovertarget="elysium-sheet"
    aria-label="Docs menu"
    class="elysium-icon-button"
  >
    <svg><!-- your icon --></svg>
  </button>
  <a href="/">Acme</a>
  {{.searchIcon}}
</header>
<main class="elysium-layout">
  <nav popover id="elysium-sheet" aria-label="Docs" class="elysium-sheet">
    {{.navPages}}
  </nav>
  <div class="elysium-nav">
    {{.search}}
    <nav aria-label="Docs" class="elysium-nav-pages">{{.navPages}}</nav>
  </div>
  <div class="elysium-main">…</div>
</main>
```

Hide both buttons where the sidebar shows, from `64rem` wide, or from `46.5rem`
wide and `37.5rem` high.

> [!WARNING] Keep these tags
>
> - Keep `{{.head}}` in the `head`: pages with math put KaTeX's stylesheet
>   there, and `font` puts its stylesheet and family there. Turning off
>   `instantPages` works through it too.
> - Keep what differs from page to page in `.elysium-main`, apart from
>   `{{.sidebar}}`, `{{.nav}}`, `{{.navPages}}` and `{{.contents}}`. Otherwise [every page loads in full](search.md#instant-pages).
> - With the CLI, keep the `_elysium/index.css` and `_elysium/index.js` tags
>   too, or add your own.

## Turn off keys

The CLI's script reads two switches from the `html` element:

```html
<html
  lang="{{.lang}}"
  data-elysium-arrow-keys="off"
  data-elysium-search-key="off"
>
  …
</html>
```

| Attribute                       | Does                                                   |
| ------------------------------- | ------------------------------------------------------ |
| `data-elysium-arrow-keys="off"` | stops <kbd>←</kbd> and <kbd>→</kbd> from turning pages |
| `data-elysium-search-key="off"` | frees <kbd>Ctrl</kbd> <kbd>K</kbd>                     |
