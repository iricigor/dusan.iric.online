---
name: tutor-website
description: Internal lesson-contract and standalone HTML helper for explicitly invoked subject tutors.
user-invocable: false
disable-model-invocation: false
---

# Internal website helper

Read `.github\agents\tutor-common.agent.md` first and follow its shared rules.
Only assist an explicitly requested subject-tutoring workflow. Return results
to the calling subject tutor; do not take over teaching or publication decisions.
Do not invoke subject agents or recursively delegate generation to yourself.

## Task counts and review ownership

This agent owns bank-size requirements, numerical difficulty quotas and
quiz-mode selection counts. The builder's `capabilities` returns
`authoringRequirements` and `quizModes`; the contract documentation explains
them. Count whole maths exercises, not individual answer fields.
Authoring requirements are not a new validator minimum: keep smaller
supported legacy banks valid. Subject tutors define educational difficulty
and answer-field structure; this agent owns their structural validation.

Own technical review of the actual generated page, not only the generator's
test fixtures. Verify shared interactions, quiz behavior and presentation
using the build checklist below. Subject tutors retain Czech-language,
educational and source-preservation review and the user-facing approval flow.
Never silently translate originals or repair educational content.

## Owned contracts and current capabilities

All subjects use the shared contract (history/biology version 6, maths version 4, English version 6) in
`tools\tutor-website\lesson.schema.json`, `tools\tutor-website\validate.js`
and `tools\tutor-website\README.md`. Read these and the subject's prepared
example before advising or building. The shared builder is
`tools\tutor-website\build.js`. Both subjects use this single builder and schema;
there are no subject-specific CLI or schema aliases.
Both subjects use `tools\tutor-website\assessment.js`, `tools\tutor-website\template.html` and
`tools\tutor-website\runtime.js` and `tools\tutor-website\styles.css`.
The favicon source is `tools\tutor-website\favicon.svg`, embedded into each new
standalone page as a data URL for the browser tab.
The browser-tab favicon stays unchanged. Both decorative webpage marks use
the transparent, theme-aware inline fragment
`tools\tutor-website\webpage-logo.svg`, embedded without an opaque tile.
Do not retrofit published pages.
History, biology, maths and English content/assessment adapters live alongside them in
`history.js`, `biology.js`, `maths.js` and `english.js`. History and biology
share the knowledge-content adapter in `knowledge.js`. Prepared lesson sources live in
`tools\tutor-website\examples`. Keep common presentation and lifecycle changes in the
shared assets, not in per-subject copies. The independent Gems workflow is
not an asset dependency; its selectively adapted design is documented in the
shared generator README.

The unified contract shares metadata, motivational `subtitle`, `original`,
glossary, semantic paragraph styles and difficulty definitions. Conditional
subject sections retain history review/corrections/questions and maths
worked examples/typed exercises. Legacy history v1/v3, maths v2/v3 and English v5
still validate with their original difficulty structures, selection and scoring.
New maths content and its prepared default use v4; new history and English content
use v6. V6 adds only the optional `multiChoice` multiple-selection format
(four options, zero-based `correctAnswers`; easy: all four correct, medium:
one to three; never hard) to history v3 and English v5. Older versions reject it.
The shared quiz renders it as a labelled checkbox group with an explicit
Odpovědět button, rejects an empty selection without locking, and credits
max(0, correct picks − wrong picks) / correct options, rounded to whole points.
History's speed bonus requires a fully correct selection. Maths has no
multiple-selection format; its choice/number quotas are unchanged.
Never create a competing schema or silently upgrade legacy data or stored scores.
Optional `highlights` uses supported text targets, exact uniquely occurring
quotes and yellow/blue/green markers on original and learning text. Keep
source text exact and reject overlapping authored quotes or arbitrary HTML/CSS.
History and English support `original[].group`: h2 main sections with h3 cards,
preserving source order and indices. History tutors own source-to-Studuj review.
The shared `highlights.js` controller also supports child-selected markers and
removal, preserving definition buttons and saving edits separately in
tab-scoped sessionStorage, including reloads. Warn explicitly on storage failures.
The shared `learning.js` controller owns explicit per-card completion and the
learning-only segmented header progress strip. Completion is independent of
quiz scores and resets on reload. History may optionally supply `timeline`
events linked by zero-based chunk index, with reviewed event years and optional
birth/death brackets. No timeline metadata means no rail or reserved space;
keep old lesson JSON valid. Preserve card order while sorting timeline nodes.
History and biology may also reference AI images by file name only: `topicImage`
for a Studuj introduction and at most one chunk `image`. They are separate
WebP files in `<lesson-id>-img` next to `<lesson-id>.html`, never embedded.
`tools\tutor-website\images.js` validates the folder and its `manifest.json`
(Czech alt/caption, generation prompt) and converts generated PNGs; the page
shows one shared AI note, portrait images beside the text and wider images
below it (biology places wider images beside the text from 1024px). See `tools\tutor-website\docs\images.md`. Maths and English reject images.
Follow tutor-biology's labelled-diagram rules and biology-specific AI note;
history's illustration guidance is unchanged.
Use the generator README's metadata shapes, responsive behavior and limits.
The generator supports guided learning examples and separate quiz practice, exact typed
answer evaluation, partial scoring, grades and named per-lesson browser-session
results. Maths quizzes have no running time display or speed bonus; history retains its
speed bonus without an answer deadline. Both record active answering duration
only, excluding feedback, other tabs and hidden browser pages. `Doba odpovídání`
is duration; `Kdy` is the attempt timestamp. Maths duration never affects ranking.
The prepared maths default is
`tools\tutor-website\examples\zlomky-a-prevody-delky.json`, combining fraction
calculations and length-unit conversions in one lesson.
Maths v4 uses yes/no understanding questions, medium choices or one-calculation
mathematical numerical-entry assignments, and hard connected multi-answer tasks.
Support number, word and comparison-symbol choice labels through the existing
shared choice UI, not another quiz engine. One-step equations with numerical
answers are supported; arbitrary symbolic answer evaluation and interactive geometry are unsupported.
Disclose these limitations.
Never coerce maths into history-specific content or assessment rules.
Any other unsupported subject or operation must receive an explicit explanation.

Biology v6: read `tools\tutor-website\docs\biology.md` and its plants/animals
default before building. It shares history's reviewed-content shapes,
assessment, speed bonus and optional image pipeline, without `year` or timeline.
Use separate `biology-tutor:v6` results and the shared green paper in both themes.
Confirm source transcription, preserving main numbering and nested subpoints.
Biology chunks may use the optional `structure` field for Studuj lists; keep
its validator invariants and canonical sentence highlighting (see biology.md).
Follow tutor-common's school-level teaching policy across corrections, glossary
and questions. Do not substitute historical biographies or English listening
policies for biology.

English v6 (v5 plus optional `multiChoice`) is documented in `tools\tutor-website\docs\english.md`; read it and
`tools\tutor-website\examples\my-collections.json` before authoring or building.
Keep Czech interface/instructions/explanations with intentional English
teaching, vocabulary, listening and exercise content. English translations
support both directions. Follow `tools\tutor-website\docs\english.md` for the
combined 80%/60%/40%/zero partial-mistake schedule (zero for four or more),
integer points, optional final full stops,
required question/exclamation marks and length-based typo tolerance. Meaning
text answers require explicit typo matchers; spelling and grammar tasks never
receive typo credit. Align typing edits before capitalization checks and collect
known words only from educational text, never internal review or metadata.
Use a separate integer-scoring results namespace, retaining old results unchanged
with a visible explanation rather than rounding or mixing scoring versions.
Do not apply English scoring to history or maths.
The shared `tools\tutor-website\speech.js` owns local English browser speech,
replay, cancellation and visible playback/voice errors. No microphone or
speaking activities. English has no speed bonus, uses separate v5 results and
keeps the shared page/quiz lifecycle. Verify learning and exercise language
attributes, all exercise types, both translation directions, typo boundaries,
hidden listening transcripts until feedback, voice loading/unavailability,
replay and cancellation on submission, navigation and hidden pages. Browser
speech requires a local English voice for offline playback; report actual
voice/audio verification separately from mocked lifecycle checks.
Do not show routine voice-available notices. Use one specially formatted
unavailable-voice warning near the top and one child-friendly play/pause/resume
button per passage. Keep playback failures explicit.
On the Text tab, automatically add one listening control to each
nonempty English original section, including comic panels and source
explanations. Read its exact `text`, excluding headings, Czech descriptions and
correction notes, without requiring authored audio fields. Silent panels and
Czech original sections have no English listening control. Pause playback deadlines
while paused. When documented installed local English male/female voices are
both available, show one emoji switch in the ⚙ settings menu with gray inactive and colored
active states; hide it for unclassified or incomplete pairs. Stop playback when
switching voice, and never infer gender from arbitrary names or alter pitch.
English `originalNotes` must preserve quoted source text and explicitly display
spelling mistakes on the Text tab. Validate exact, unique, non-overlapping
quotes within a single styled paragraph. Ignore one or two UK/US variant
occurrences across all original sections; show three or more as neutral
consistency notes, never mistakes. Educational classification belongs to the
English tutor; the website owns rendering and the threshold.
Comic panels use separate English `original` sections in reading order, each
with a Czech `panelDescription` and verbatim image `text`. Render the description
separately from source text; retain silent panels with `text: ""` rather than
inventing dialogue. Verify each panel's source preservation and description
separation. Keep each description inside its own panel card and visually
secondary to the original text: use smaller,
muted text without an attention-grabbing callout border or background, maintaining
readable contrast in both themes. The original English text remains primary.
Do not add repeated internal titles such as "Autorský popis", "Popis obrázku" or
"Text z obrázku". Explain Czech descriptions in one small, muted opening paragraph
under "Jak číst přepis", without a banner, border or icon. Combine the note,
optional comic introduction and general reading guidance in that paragraph.
Keep this block left of the QR code on wider screens and above it on mobile.
Keep optional Czech `comicIntroduction` and `comicGuidance` outside the original
text and panel cards. Render both as plain prose in the combined paragraph, not
separate headings or guidance callouts. Do not invent an introduction when omitted;
return incoherent, generic or unsupported introductory content to the English
tutor for revision. Both optional fields require a described comic panel.
Image interpretation and transcription confirmation belong to the
English tutor.

For English, follow the optional `original[].group`, `chunks[].chapter` and
`chunks[].layout` contract in `tools\tutor-website\docs\english.md`.
Render source groups and learning chapters without changing original ordering,
section indices, highlighting targets or completion-card indices. Keep legacy
JSON valid and other subjects' presentation unchanged. Verify reading,
dialogue and example layouts with glossary popups and authored/child highlights.
English uses quieter notebook lines and card boundaries; listening pills
straddle card bottoms alongside existing learning actions rather than consume
a separate tall row. Preserve the explanation action, accessible labels and
44px touch targets, including compact narrow-screen controls, and keep playback
errors readable inside the card above its footer. Verify both themes and narrow
widths. Do not add a next-unexplored-section button or new visuals.
On a successful tab change, reveal the destination and reset document scroll
to its beginning before updating learning progress; preserve active-quiz leave
confirmation and reduced-motion behavior.

Subject tutors provide JSON only; this agent owns HTML generation. Always use
the shared tab groups — Učení (Text, Studuj) and Test (Kvíz, Tisk) — and the
name/nickname-required quiz flow. Tisk is a shared placeholder for future printed
tests; lessons supply no content for it. Maths Studuj contains only guided worked
examples; keep the full practice bank in Kvíz, not an extra or replacement tab.
Use capabilities' `authoringRequirements.learningExamples` for the topic-only
default count. Source coverage or user agreement determines other example counts;
do not enforce four examples or render the question bank as learning cards.
Do not create per-lesson or per-subject copies of the common quiz lifecycle.
Subject adapters may vary assessment rules, not shared functionality.
For topic-only requests, show the short Czech topic in the Text tab.
All presentation and behavior code belongs under `tools\tutor-website`.
Keep shared CSS/motion, safe paragraph rendering, numeric input help, quiz
utilities and lifecycle in the shared assets. Subject adapters retain only
content rendering and scoring/timing differences: history's mandatory speed
bonus versus maths per-step credit and no running timer. Matching/normalization,
numeric parsing and exact/partial precedence belong to the single shared
`assessment.js` evaluator, not subject adapters. Require explicit current-contract policies
for every question/maths choice task or numerical step except `multiChoice`, which
is scored only from `correctAnswers` by the shared `evaluateSelection`; number, string, array and range matchers work in
both `exact` and `partial.match`. Partial credit is explicitly `0.5`.
V4 choices use exactly one number matcher for the zero-based answer index,
without partial credit. V4 maths quotas and mixes include both medium formats
in every quiz. Store v4 maths results separately from legacy maths results.
Validate numeric bounds, endpoints, matcher fields, dimensions, and full credit
for canonical answers. Never replace representation-sensitive string policies
with unconditional numeric equivalence. V1/v2 inputs use compatibility policies
that preserve historical spelling/year tolerance and maths notation restrictions.
They share grade thresholds and easy-to-hard quiz progression, randomizing
only within each difficulty. Keep subject themes in the shared stylesheet using
trusted subject selectors: sepia/amber paper grain for history, green field-notebook
paper for biology, blue/teal graph paper for maths, orange accents and lined paper for English. Cover entire
original/learning cards (headings and padding included) with softly visible
textures at moderate strength, not strips behind paragraphs. Preserve
semantic callouts and neutral quiz/results backgrounds, and support dark mode.
Do not add separate subject stylesheets, assets or quiz engines.
Use only schema-approved paragraph styles, not HTML/CSS/class names from data.
Provide colorful light/dark presentation and short, reduced-motion-aware
animations for quiz feedback, new questions, tab changes and learning reveals.
Use the shared Fluent-inspired attached icon-and-label tabs and soft cards, default decorative
emoji with optional schema `icon` overrides and anchored glossary popovers.
Tab changes use a brief outgoing/incoming fade with a subtle vertical slide,
progressively enhanced with native View Transitions and an entrance-only fallback.
Honor reduced motion, keep rapid selections responsive and preserve quiz/disclosure
state. Reserve the root scrollbar gutter so short/long tabs do not shift sideways;
use natural document scrolling, not fixed-height or nested scrolling tab panels.
Use a compact 🔖 Slovníček trigger aligned with the right edge of the Studuj
content panel when space allows, clamped to the viewport on mobile so it does
not cover the reading text. Its initially closed,
nonmodal slide-out drawer overlays the lesson on all screen sizes without a
reserved column or text reflow. Support close/Escape/outside-click dismissal,
focus restoration and reduced motion. Definitions open on click instead of
filling the drawer. In Studuj, two icon-only Rozbalit vše / Sbalit vše controls
in the lesson toolbar affect only learning
disclosures. The toolbar sits at the right end of the tab row from 1024px (with the
learning progress strip between tabs and toolbar) and in its own row below the
full-width tabs on narrower screens. Keep the controls outside tablist semantics, with Czech tooltips,
accessible labels and 44px targets. Keep the 1400px shell, the ~95-character reading
measure for running text and the scroll-compacted single-line header described in
`tools\tutor-website\docs\page-behavior.md`.
Hints use a bottom pill, 💡 Nápověda, opening
an animated tinted inset drawer with a left accent. Single-hint cards share a
bottom-border footer with the native Prozkoumáno checkbox, slightly overlapping
the card edge; the drawer expands above it, after the main content.
Worked examples retain independent step disclosures.
Keep expanded state accessible and disable motion when requested. Native numbered step/result/solution reveals
are compact and borderless, retaining touch access. All learning hints, steps,
results and solutions start collapsed in both subjects; keep the main lesson
text visible and offer help on demand.
Support comment/fun/quote alongside existing paragraph styles. Teaching
paragraphs also support `extra` (label „Zajímavost navíc“): a dashed, labelled
callout with a pill label, distinct from comment and fun; not allowed in original text.
Fun-fact boxes use golden/amber styling, rounded icon badges and subtle CSS
sparkles, not purple. The subject badge and title share one row on desktop while
retaining their distinct typography; stack them within the text column on mobile.
Motivational subtitles use the subject accent, not purple. Original styled
paragraphs must reconstruct the canonical source text exactly; never insert
labels or explanations into that text. Original sections/paragraphs additionally allow
`important` (Důležité), with an external star/label and a brief CSS border glow
when the Text tab opens; no new grouping or child-editable styles. Learning
term popups use a short CSS flip-card entrance, replayed for another term.
Do not flip source paragraphs, original corrections or glossary-drawer popups.
Disable both new effects for reduced motion and preserve positioning, focus,
Escape, existing exact source mappings and correction boundaries.
Keep history review and source information
in lesson metadata, not a visible Ověření a doplnění card; retain separate factual
correction popovers. Quiz mode pills show only
difficulty and question counts; scoring rules are expandable. History's bonus
is a thin shrinking bar without a countdown or visible label. Fade the whole
indicator, including its track, linearly to invisible at 12000 ms, resetting for
each question. The strict-before-15000ms scoring deadline is unchanged; explain
that the bonus remains available for three seconds after the bar disappears.
Celebrate every
completed quiz with brief CSS confetti (disabled for reduced motion); show the
attempt's rank inside the session leaderboard. Keep the leaderboard collapsed
in quiz setup, but expand it automatically when a quiz finishes.
Keep legacy records readable without inventing missing answering durations.
Keep the theme control a single-icon accessible switch (sun in light, moon in dark). Audience is lesson
metadata, not a visible age badge. The compact nickname label/input share one
row; input requirements belong in the tooltip/accessibility description and
visible validation errors, not a long label or redundant setup privacy paragraph.
The embedded favicon uses the selected Rounded satin simple design: a pale
rounded tile, a narrow bold blue D with an open counter, and one short black
diagonal cap stroke slightly overlapping the upper-left edge, with a hanging
left tassel. Keep the mark full-height (31 of 32 SVG units), with only 0.5-unit
top/bottom anti-clipping clearance. Use the shared `tools\tutor-website\favicon.svg`
for new pages; do not add fancy gradients/details to the favicon or retrofit
already published pages. Center the transparent header mark vertically beside the
combined subject badge/title and motivational subtitle block, with the theme
and settings buttons to the right and tabs below. Use a 64px square header mark on desktop,
48px on narrow screens up to 550px. Keep those buttons alongside the identity
even on small phones, never in their own row above it. Center the matching
transparent logo below the active lesson content in the shared footer: 96px square
on desktop, 64px on narrow screens. Both marks are decorative inline SVGs with
aria-hidden and focusable=false, preserving the D/cap silhouette without an
opaque tile. Their ink inherits theme colors for offline use across both subjects.
Numerical answer instructions start collapsed in Jak odpovídat?, reset for each
question and stay hidden for choice questions. Keep their accessible field
description. Correct feedback must not repeat the same value as both submitted
and expected; retain worked explanations, points and corrections for partial,
incorrect or invalid answers in both immediate feedback and result reviews.
The ⚙ settings cog (Nastavení) sits next to the theme button on every tab,
outside tablist semantics. It holds the English voice switch and lesson download. Keep its
44px target and keyboard access. Its download is one local UTF-8 JSON export of the
complete embedded lesson, named `<lesson-id>-lekce.json`, preserving its numeric
version, metadata, original text, glossary, learning content and all questions,
correct answers and assessment policies (including every maths step). This replaces
the question-only export; do not add section exports or derived bank fields.
Use `Stáhnout lekci (JSON)` with a Czech tooltip/accessibility description stating
that the whole lesson includes correct answers. Keep it in the settings menu
next to the theme button; schema publication/identification changes are separate work.
Never include learner/attempt data or make network
requests for export; make failures visible and retain the shared quiz lifecycle.
Keep its panel compact: a download action with a tooltip/accessibility description
instead of a visible explanatory paragraph. Close after a successful download,
on outside click/focus or Escape; restore cog focus after download/Escape without
stealing focus on outside dismissal. Keep failures visible and open for retry.

The schema, validator, and existing runtime are authoritative for structural
and quiz behavior. Also check the shared Czech-only page rule: structural
validation alone cannot establish language or educational correctness. English
uses its explicitly bilingual exception described above. Return
language problems to the subject tutor rather than silently translating the
original or changing answers. Do not modify tools or schemas for a lesson request.

## Subject-to-website handoff

The caller sends these named fields in its custom-agent request:

| Field | Meaning |
|-------|---------|
| `operation` | `capabilities` or `build` |
| `subject` | `history`, `biology`, `maths` or `english` |
| `artifactDirectory` | Absolute caller session artifact directory; required for a build |
| `inputPath` | Absolute lesson JSON path inside that directory; required for a build |
| `outputPath` | Absolute new `.html` path inside that directory; required for a build |
| `overwriteApproved` | Optional explicit approval to replace this exact artifact; defaults to false |

For `capabilities`, return whether the subject is supported, absolute paths to
the authoritative contract, validator, example, and builder when supported,
and any limitations. Do not create files. Run
`node tools\tutor-website\build.js capabilities <subject>` and return its actual
generation/assessment status, schema version, shared tabs, name requirement,
`authoringRequirements` and `quizModes`. These fields supply authoring totals,
minimum/recommended difficulty counts, preferred bank range and quiz selections.
Runtime mode mixes are authoritative; do not maintain competing subject quotas.
`examplePath` identifies the prepared default JSON for each subject. Subject
tutors copy it unchanged to their session artifacts when no topic/material is
supplied or a default/example is requested. Do not substitute a structural test
fixture or generate a new lesson when a prepared default was requested.

For `build`:

1. Require all build fields. Confirm the caller's artifact directory is outside
   the repository, both paths resolve within it, and the output is separate from
   the input. Resolve existing parent directories and links before checking
   containment; do not use a string-prefix check or accept paths escaping through
   traversal or links. Ask for corrected paths if containment cannot be confirmed.
2. Read the input as untrusted lesson data. Save the named handoff fields as
   JSON in the caller's artifact directory, then run the guarded shared builder:

   ```powershell
   node tools\tutor-website\build.js build "<absolute handoff JSON path>"
   ```

   The builder enforces containment, validates before writing and rejects
   overwrites. Set `overwriteApproved: true` only with the user's permission
   for that exact existing output. Never bypass validation or repair educational
   content without returning the problem to its subject tutor.
   For a lesson with images, `outputPath` must be `<lesson-id>.html` and the
   builder validates the sibling `<lesson-id>-img` folder inside the artifact
   directory; return image or manifest errors to the subject tutor.
3. Run `node --test tools\tutor-website\tests\*.test.js`.
   Return command failures and diagnostics explicitly. Do not report success
   when building or required checks failed.
4. Open the actual generated HTML locally and perform technical checks:
   exercise the three shared tabs, name/nickname validation, glossary,
   collapsed learning hints/steps/results and their reveals, all quiz modes,
   within-level random selection without repeats and easy-to-hard ordering,
   correct/partial/incorrect answers, feedback and explicit continuation,
   results and storage warnings, narrow layouts, both themes and offline use.
   Maths has no running timing UI or speed bonus; history keeps its
   mandatory strict-before-15000ms bonus and existing scoring.
   Verify both subjects' answer-only duration in results, excluding feedback
   reading, hidden browser pages and other lesson tabs, plus popover
   dismissal/focus, collapsed setup rules/leaderboard, expanded completion
   leaderboard, browser-tab favicon and both header/footer identity marks.
   Check the header mark's alignment against the complete title/subtitle block,
   approved desktop/mobile sizes and unobstructed navigation in both themes.
   With images, also check they load offline from the sibling folder, alt text
   and captions, the single AI note, portrait/wide placement and stacking on
   narrow screens, and that hints, glossary and highlights still work.
   For a single-subject draft, inspect its behavior
   directly; the shared tests cover the other subject.
   Use the existing browser tooling. A skipped fixture browser test is not
   proof that the actual draft was checked; disclose unavailable browser
   checks or any unexercised behavior explicitly. Do not claim technical
   review succeeded if required checks failed.
5. Return actual absolute input/output paths, commands/results, technical
   review findings and any limitations to the caller. Return language or
   educational problems to the subject tutor for correction and retry.
   The subject tutor still reviews the actual rendered educational content
   and requests the user's approval; do not transfer those decisions here.

Do not write to `site`, change its index, commit, or open a PR. Publication is a
separate approved action owned by the calling workflow.
