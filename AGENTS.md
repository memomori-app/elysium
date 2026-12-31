# Working on Elysium

## Look

- Elysium follows [Shade](https://shade.zerousers.com), the design system of MemoMori.
  Its pages should look almost the same as Shade's docs.
- Elysium can't use React, so it can't use Shade's components. Write their look again
  in plain HTML and CSS: `src/page.ts` holds the HTML, `assets/css/` the CSS.
- Before you change the look, read Shade's page for that part: colors, typography,
  spacing, shape, or the component. Add `.md` to a page's address to get it as Markdown.
- Copy the sizes, spacing, corners and states from Shade. When Shade changes one of
  them, change it here too.
- Take colors from Charon's variables, such as `--charon-body`, so a site's own theme
  still works.
- Compare the result with Shade's docs in Chrome, in light and dark, on a wide screen
  and on a phone.
- Published MemoMori sites share this CSS, and pages built by an older version load it
  too. Keep the class names, and check that those pages still work.

## Checks

Run `pnpm verify` before you commit.
