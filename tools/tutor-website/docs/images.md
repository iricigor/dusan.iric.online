# History and biology lesson images

[Generator quick start and contract index](../README.md).

## Scope and sources

History and biology lessons may show **AI-generated images** in **Studuj**: one
optional topic image in an introduction above the explanations and at most one
optional image per learning chunk. For history, about half the chunks is a
reasonable upper target, not a requirement. Maths and English reject image fields. Prepared
defaults and existing lessons stay image-free and valid without a version change.

The subject tutor generates images only after the user explicitly asks for
them, using the host's image-generation tool. History follows the prompt, style,
key-person and historical-correctness rules in
`.github/agents/tutor-history.agent.md`: a soft hand-painted style,
at least one in five images in portrait format, portraits of one or two key
people that resemble their well-known depictions, and every visible detail
(flags, uniforms, glasses, buildings) checked for the period. AI-drawn maps
that involve borders are not allowed because their historical borders are
unreliable. Images are
illustrations, never historical evidence. History adds one Czech note to the
introduction: „Obrázky jsou ilustrace vytvořené pomocí AI, nejsou to dobové
prameny.“ Individual images carry no separate AI label.

Biology follows `.github/agents/tutor-biology.agent.md`: clean, accurate
textbook-quality illustrations of the specific organisms taught (never
clip-art, kindergarten drawings or hand-drawn primitive shapes), generated
without text. Czech labels and pointer arrows are added afterwards in a
controlled lettering step. Verify every label's spelling, position and pointer endpoint
against the depicted part, and every stage label against the depicted stage.
Check readability after conversion and on narrow screens. At most one biology
image per lesson may be a detailed scene. History's no-lettering rule
and historical visual checks remain unchanged; the labelled-diagram policy
is biology-specific. Biology's shared note reads: „Obrázky jsou ilustrace
vytvořené pomocí AI. Pomáhají s učením, nejsou to fotografie.“
Aim for at least one in five biology images to be portrait, rounding up for
small sets, with labels re-laid out and checked in the tall composition.
Before generation, biology asks about images in every learning section,
selected sections only, or none, unless the current request already states
the choice. Wait for the answer and record the choice in the draft handoff.
Every-section coverage requires an image on every chunk; selected-section
coverage respects the agreed selection even below the general target.
For explicitly illustrated biology lessons without an explicit section selection, require images on strictly more
than half the learning chunks: `floor(chunkCount / 2) + 1`, excluding a topic
image. This is an authoring/review requirement, not a breaking restriction on
existing partial-image lessons or portable image-free defaults.
Use one rounded sans-serif font with full Czech diacritics, such as Nunito
ExtraBold, so accented letters never fall back to another font. Plan labels for the intended
displayed width and compare them with the surrounding text, not just the
source PNG size. On screens at least 1024px wide, wide biology figures sit in a
right-hand column beside the Studuj text, at their intrinsic width up to 37.5rem
(600px) and never narrower than 20rem; the text column keeps at least 28rem.
Below 1024px they stack under the text at their intrinsic width up to fifty rem
and the card width. Neither layout upscales. Portraits keep alternating left/right,
grow to twenty rem on desktop and stack at up to sixteen rem on narrow screens.
Other subjects retain their existing sizing. Review the actual biology page at 1440px and
1920px desktop widths and 375px mobile width at normal zoom. Report an unreadably small result and
request a separately approved website change rather than claiming tutor
prompts fix a renderer limit or adding custom page styles.
Re-layout crowded diagrams to keep labels
readable at narrow sizes, rather than making them disproportionately large
on desktop or tiny on mobile.
Biology keeps the shared faded-edge vignette. Leave a generous clear outer
margin around every label and pointer endpoint so none enters the faded area.

## Files and naming

Images are separate files, **not embedded** in the HTML. Lesson JSON stores
file names only:

```json
{ "topicImage": "topic.webp", "chunks": [{ "heading": "…", "image": "prazska-defenestrace.webp" }] }
```

Names are lowercase kebab-case ending in `.webp`; each file is used once. The
folder name is a convention, not lesson data: `<lesson-id>-img` next to
`<lesson-id>.html`, in both the draft artifact directory and on the site.

```text
<artifacts>\defenestrace-a-bila-hora.json
<artifacts>\defenestrace-a-bila-hora.html
<artifacts>\defenestrace-a-bila-hora-img\topic.webp
<artifacts>\defenestrace-a-bila-hora-img\prazska-defenestrace.webp
<artifacts>\defenestrace-a-bila-hora-img\manifest.json
```

The page loads `<lesson-id>-img/<file>` relative to itself, so it works offline
only when the folder sits beside the HTML. The downloaded lesson JSON contains
file names only; rebuilding it requires the same image folder.

## Manifest

`manifest.json` is an object keyed by image file name:

```json
{
  "topic.webp": {
    "alt": "Pražský hrad nad Vltavou v zimním světle.",
    "caption": "Praha kolem roku 1618",
    "prompt": "Prague Castle above the Vltava river in 1618, soft hand-painted children's book illustration, warm sepia palette, no text, no lettering"
  }
}
```

| Field | Rule |
|---|---|
| `alt` | Required Czech description of what is shown, at most 250 characters |
| `caption` | Optional short Czech caption, at most 200 characters |
| `prompt` | Required exact English generation prompt, at most 4000 characters |

The builder copies `alt` and `caption` into the page. Prompts stay in the
manifest for review and regeneration and are published with the folder.

## Format and conversion

| Rule | Limit |
|---|---|
| Format | Still WebP (lossy or lossless; animation rejected) |
| Landscape or square | At most 800 × 600 |
| Portrait | At most 600 × 800 |
| File size | At most 150 KB |

The image tool returns large PNGs. Convert each one immediately into the
lesson folder; the helper uses installed Edge/Chrome (no packages) to resize,
encode WebP within the limits and optionally delete the PNG:

```powershell
node tools\tutor-website\images.js convert "C:\session\files\raw.png" "C:\session\files\defenestrace-a-bila-hora-img\topic.webp" --remove-source
```

It refuses output inside the repository and non-kebab names, and fails
explicitly when no browser is found (set `TUTOR_BROWSER_PATH`). Without a
browser or image tool, build the lesson without images.

## Build validation

When a lesson references images, the guarded build additionally requires:

- `outputPath` named `<lesson-id>.html` and any `publicationPath` ending in
  `<lesson-id>.html`, so page and folder stay together;
- a `<lesson-id>-img` folder that resolves inside `artifactDirectory`;
- every referenced file present, readable, real WebP and within the limits;
- a valid manifest entry for every referenced file and no unreferenced entries;
- no other files or folders besides the referenced images and `manifest.json`.

The build result adds `imageDirectory` and the list of `images`.

## Rendering

The topic image and the AI note form an introduction above the first chunk;
it is not a learning card and does not count toward progress. Layout follows
the actual image dimensions: portrait images float beside the explanation,
alternating right and left; landscape and square images appear below the
explanation text, before the hint drawer. On screens up to 550px portrait
images stack above the text. Image edges fade softly into the card (a CSS
mask, no border); callouts beside a portrait stay beside it instead of running
underneath. Images have intrinsic width/height, lazy
loading, faded edges and readable captions in both themes. Glossary terms,
highlights, hints, progress and the quiz are unchanged.

## Publication

After the page is approved, copy `<lesson-id>.html` and the whole
`<lesson-id>-img` folder into the same `site` directory. The site index skips
`*-img` folders that sit next to a matching HTML page, and the deployment
preview still links directly to the single changed page.
