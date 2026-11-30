# Biology v6

[Generator quick start and contract index](../README.md).

The opt-in `.github\agents\tutor-biology.agent.md` follows tutor-common's
approval, Czech-language, source-preservation and draft-review workflow.
Discover the shared contract with:

```powershell
node tools\tutor-website\build.js capabilities biology
```

Biology uses `version: 6`, `subject: "biology"` and `language: "cs-CZ"`.
Required fields are `id`, `topic`, an encouraging `subtitle`, `audience`,
`original`, `review`, `sources`, `corrections`, `glossary`, `chunks` and
`questions`. It reuses the history-style question and reviewed-content shapes
in the single shared schema. Unlike history, biology questions omit `year`;
`timeline` is unsupported. Optional `topicImage` and chunk `image` fields reuse
the [shared image contract](images.md). English-only fields and maths exercises
are not biology content.

## Review and teaching

Inspect supplied screenshots and confirm a full transcription before authoring.
Preserve original Czech wording, including errors. Each numbered main section
is one `original` entry; numbered subpoints stay inside that entry. Place
corrections separately with an exact unique source-text `quote`, zero-based
`section`, Czech explanation and a `sourceUrl` listed in `sources`.
Teach corrected mechanisms in connected chunks and provide inflected glossary
forms. Review consulted Czech references, disclose uncertainty and ask before
substituting foreign-language sources.

Teach the core school-level model, not an exhaustive account of exceptions.
Amphibians living in water and on land and mammals having fur are useful
age-appropriate simplifications, not reasons for correction callouts. Explain
butterfly development without a digression into other insect life cycles.
Apply the same level to explanations, glossary entries and questions.
Keep genuine corrections brief: the correct bird term is "vzdušné vaky",
and a turtle's supplementary breathing does not replace its lungs.

## Studuj lists

Biology learning chunks may add an optional `structure` that groups their
canonical `sentences` by zero-based index into display blocks:

```json
"structure": [
  { "type": "text", "sentences": [0] },
  { "type": "numbered", "sentences": [1, 2, 3, 4] },
  { "type": "text", "sentences": [5] }
]
```

`text` blocks render as paragraphs (several sentences join with a space),
`bulleted` as an unordered list and `numbered` as an ordered list, one
sentence per row. Use bullets for parallel facts and numbers for genuine
counts or sequences. The validator requires every sentence index exactly
once and in order, at least two blocks, at least two items per list, and a
`text` block immediately before every list, so a section never starts with a
list and each list has its own introduction. The sentence text itself is
unchanged: the `chunks.<index>.sentences` highlight target, its offsets in
the space-joined text, glossary buttons and the hint remain the same, and the
hint toggle follows the whole structured content. Without `structure`, a chunk
renders as one paragraph as before. Other subjects reject the field.

## Educational images

Before generating a learning page, the biology tutor asks whether to include
images in every learning section, selected sections only, or no images, and
waits for the answer. A choice already explicit in the current request needs
no repeated question; an unanswered question is not image-generation consent.
Record the choice in the draft handoff. Every-section coverage means one
relevant image for every learning chunk; a topic image does not count.
For selected sections, agree on the selection and respect it even if it falls
below the general coverage target. For no images, omit all image fields.

Use clean, accurate textbook-quality illustrations of the specific organisms
taught, not clip-art, kindergarten drawings, geometric shapes or photographs.
Keep anatomy plausible (fins, leg counts, skull, vertebrae, ribs, jointed limbs,
real flower organs) and reject generic, cartoonish or unidentifiable organisms.
Generate artwork without text and never substitute hand-drawn primitive shapes.
Add short Czech labels with pointer arrows to the correct parts in a controlled
lettering step. Verify every label, its spelling, its placement and the exact
pointer endpoint; check stage labels against their developmental stages.
Inspect the converted image at the actual page size, including narrow screens,
to ensure labels remain readable. Fix or regenerate ambiguous or misleading
diagrams. At most one image per lesson may be a detailed scene.
These rules apply only to biology, not the other subject tutors.
An explicitly illustrated lesson without an explicit section selection must cover strictly more than half its
learning chunks with images: `floor(chunkCount / 2) + 1` is the minimum.
A decorative topic image does not count. The sixteen-topic sample therefore
needs at least nine illustrated topics. Image-free default builds remain valid.
Aim for at least one in five images in portrait orientation, rounding up for
small sets. Re-layout labels and pointers for the portrait composition rather
than cropping them; verify the actual dimensions and readability after conversion.
Use one rounded sans-serif font with full Czech diacritics, such as Nunito
ExtraBold, at one size per orientation; accented letters must not fall back to
another font. Plan source lettering for the actual displayed
width, not merely the PNG resolution; compare it with the adjacent lesson text.
On screens at least 1024px wide, wide biology diagrams sit beside the text at
up to their intrinsic width (600px), never narrower than twenty rem; below
1024px they stack under the text, up to fifty rem and the card width. Neither
layout upscales. Portrait diagrams keep alternating sides, grow to twenty rem on desktop and
stack at up to sixteen rem on narrow screens. Verify readable labels at narrow
sizes and at the 1024px side-by-side minimum, without oversized lettering on desktop.
Review the actual Studuj page at 1440px and 1920px desktop widths and 375px
mobile width, at normal browser zoom. Check the organism, lettering and pointer
targets, not merely the source resolution. Avoid excessive blank space within
the illustration while retaining the clear margin needed for faded edges.
If the shared layout still makes a diagram too small, report it and request a
separately approved website change. Do not inject custom styles into a lesson.
Retain faded edges, with all labels and pointer endpoints inside a generous
clear outer margin.

Use the existing optional topic image and at most one image per chunk, WebP
limits, manifest and sibling `<lesson-id>-img` folder. There is no separate
biology image engine. The page uses one biology-specific AI illustration note,
not history's disclaimer about historical sources.

## Questions and scoring

Use capabilities' `authoringRequirements` and `quizModes`: the bank minimum
for new authors is 30, the preferred substantial bank is 50–100 and the
recommended difficulty mix is 6/15/9. Structural validation accepts banks
with at least 10 questions and 2/5/3 easy/medium/hard questions.
The modes select 1/1/1, 1/2/2 and 2/5/3 without repeats, easy to hard.
There is no required year question.

Easy questions recognize taught facts with `trueFalse`; medium questions use
four-option `choice`; hard questions use bounded `text` recall or explanation.
Declare legitimate `acceptedAnswers` and matching explicit assessment policies.
Optional `multiChoice` uses four options and `correctAnswers`, all four correct
for easy and one to three for medium; never hard. Follow the shared
[assessment contract](assessment.md), including explicit optional half credit.

History and biology share `knowledge.js` for content rendering, quiz selection,
answer feedback, grading and scoring. History's wrapper preserves its year
guarantee and legacy exports; biology's wrapper removes that guarantee and
uses `biology-tutor:v6` results. Both award 10/20/30 base points and double
fully correct answers submitted before 15 seconds. The deadline never blocks
answers and speed never changes the grade. Use the shared Text, Studuj, Kvíz
and Tisk tabs, name gate, completion, glossary, highlighting and offline page.
Biology's green paper is defined in the shared light/dark stylesheet.

## Prepared sample and publication

`tools\tutor-website\examples\rostliny-a-zivocichove.json` preserves the
approved screenshot transcription: 16 numbered main sections plus its final
revision checklist. Section 10 keeps its five vertebrate groups as subpoints;
section 11 remains animal breathing. Reviewed teaching covers all 16 topics
and the bank contains 50 varied questions. Consulted references and
the age-appropriate review are recorded in the source JSON; reusing that default is not
a claim of newly verified references.

For ordinary default requests, copy the prepared JSON unchanged into the caller's
session artifact directory and use the guarded shared `build` handoff. The
repository default stays image-free for portable builds. An explicitly requested
illustrated revision adds image references to its artifact copy, with generated
images alongside it. Generated HTML remains outside the
repository until explicit approval of both the page and publication. Tutor
implementation approval is not publication approval. Leave gems and existing
published lessons unchanged.
