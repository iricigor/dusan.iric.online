# dusan.iric.online

- 👉 [dusan.iric.online](https://dusan.iric.online/)
- 👉 [Katalog lekcí](https://dusan.iric.online/lessons/)
- 👉 [dusan.iric.online/i](https://dusan.iric.online/i/index.html)

## Published lessons

The public catalogue at `/lessons/` groups lessons under Dějepis (`/history/`),
Matematika (`/maths/`) and Angličtina (`/english/`). David a Goliáš belongs to
History. The general history revision covers prehistory, the Czech state,
medieval rulers and the accession of the Habsburgs.

The newer Enlightenment page is the primary version: it retains the original
text and 30 quiz questions and adds formatting and a timeline. The previous
version remains under `/history/archive/`. The illustrated WW1 and Masaryk
lesson is primary; its earlier, image-free 50-question version is also archived,
while the illustrated version has 52 questions.

`site/staticwebapp.config.json` maps each moved legacy lesson and image URL
directly to its new destination with HTTP 301. Keep these redirects for shared
links and printed QR codes. Embedded sharing links and QR codes use the new
URLs. Deploy the moves, image folders and redirects together through the
existing Azure Static Web Apps workflow. The homepage and timetables are
unchanged; `/i/` remains the generated technical index and excludes deployment
configuration and lesson image folders.

This migration does not change tutor agents or generator defaults. Future
publication can use an explicit subject-relative `publicationPath`; changing
the defaults requires a separately approved tutor follow-up.

## Timetable printing

In [the combined timetable](https://dusan.iric.online/timetable2.html), enable
**Barevný tisk** above **Tisk** to print the light timetable colors on white,
regardless of dark mode. Dušan uses red, Marko blue, and Petar green, with pale
backgrounds and stronger lesson and subject colors in both screen themes.
**Barevné rozvrhy** under **Zobrazení** is enabled by default; disable it for
neutral timetables on screen and in print. **Barevný tisk** is off by default
and changes only printing. Both choices are saved in this browser.
The printer's own grayscale setting can still override the colors.

## Deployment previews

Pull requests changing `site/` receive one comment linking to the ephemeral
deployment preview. Subsequent deployments update the same comment.
When exactly one non-deleted site file changes, excluding `site/i/index.html`,
`site/staticwebapp.config.json` and lesson image folders,
the same comment also includes a direct link to that file.

## Doučování

Viz [Dušanovo doučování](DUSAN-TUTORING.md): návod na tvorbu dějepisných lekcí
s agentem `tutor-history`, společné pokyny `tutor-common`, interní generátor
`tutor-website`, místní náhled a zveřejnění. Webový generátor podporuje také
matematické výukové stránky s agentem `tutor-maths`, společným schématem v3,
motivačními podtitulky, barevnými poznámkami a animacemi, procvičováním, přesnou
kontrolou rovnocenných odpovědí, částečným bodováním a kvízy bez časového omezení.
Otázky obou předmětů postupují od lehkých po těžké.
Výsledky se ukládají jen v této kartě prohlížeče, ne online ani na jiných zařízeních.
Po zavření karty se mohou ztratit. Ukázkové matematické lekce patří do #32;
symbolická algebra a interaktivní geometrie nejsou podporovány.
