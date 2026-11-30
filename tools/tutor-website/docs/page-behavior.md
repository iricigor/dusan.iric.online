# Shared page behavior and ownership

Successful tab changes reveal the destination at the beginning of the document,
not the outgoing tab's scroll position; this also applies to keyboard navigation
and reduced-motion switching. Active-quiz leave confirmation still runs first:
cancelling it preserves the quiz and does not reset document scroll.

[Generator quick start and contract index](../README.md).

## Shared page and quiz ownership

Subject tutors request the website agent's capabilities/schema and return
schema-valid JSON only. They do not write HTML, fork quiz code, choose a
different navigation structure or implement their own answer parser.
The website agent validates that JSON and builds standalone HTML.

All browser assets are owned by `tools\tutor-website`: `template.html` is the
single shell and `styles.css` is the single stylesheet. `runtime.js` retains
the exported quiz utilities and composes the controllers in `runtime`:
`learning.js` owns content/glossary/disclosures, `navigation.js` owns tabs/theme
and leave confirmation, `quiz.js` owns names/submission/progression/answer timing,
and `results.js` owns ranking/storage and warnings for both subjects.
The shared root-level `highlights.js` manages authored and child-added markers;
root-level `learning.js` manages completion and the optional historical timeline.
The extracted learning controller wires both into content and navigation.
`history.js` and `maths.js` are adapters for content, answer formats,
sampling and assessment rules, not independent quiz applications.
`page.js` embeds the common assets and only the selected subject adapter.
Its `readRuntimeSource(subject)` is also the VM test loader, so both use the same
ordered, inline source. Extracted files are not requested or loaded by the browser.
Both prepared lesson sources live in `examples`, and the shared agent-profile
suite lives in `tests\agents.test.js`. History generation, scoring and runtime
tests also live here, alongside the maths and shared tests. Import history
assessment helpers directly from `history.js`. There is no separate
history-tutor tool directory, legacy CLI implementation, or subject schema alias.

### What stays separate, and why

| Owner/surface | Shared or separate | Reason |
|---|---|---|
| `tutor-common` | Shared teaching and workflow policy, including motivation, explicit answer credit, increasing difficulty, source handling, defaults and approval boundaries | Read/search guidance only; it does not execute builds or browser checks |
| `tutor-website` helper and capabilities | Bank size, numerical difficulty quotas, quiz-mode counts, generation and technical review of actual drafts | Subject tutors consume requirements and retain educational review; fixture tests alone do not prove draft behavior |
| `tutor-website` schema and validator | One schema for history/English v6, progressive maths v4 and legacy lessons; shared metadata/original/glossary/styles | One authoritative definition avoids drift without requiring fictional dates/sources in maths or numeric steps in history |
| Template, CSS, runtime, assessment and utilities | Shared, entirely in this directory | Color, animation, callouts, navigation, names, numeric/unit parsing, string normalization, exact/partial matching, feedback/progression, grades, results and storage warnings must behave consistently |
| `history.js` | Separate content/scoring adapter in this directory | Factual chunks, mandatory speed bonus, base-only grades and duration tie-breaking are history rules; declared aliases and year ranges use the shared evaluator |
| `maths.js` | Separate content/scoring adapter in this directory | V4 understanding/choice/numerical tasks, independent step points and no timing; legacy accuracy points remain version-gated. Parsing and declared policies use the shared evaluator |
| Subject agent profiles and prepared JSON | Separate educational content and easy/medium/hard teaching definitions | Historical verification, first-mention biographies and mathematical solution authoring need different expertise; numerical bank quotas belong to website capabilities |
| Legacy lesson data/grading | Supported in the shared schema and evaluator | Existing saved JSON can be rebuilt without preserving obsolete commands or schema paths |
| Published HTML and `gems` | Unchanged, independent snapshots/workflow | Tooling changes do not approve publication or changes to Gemini |

Adapters have no separate stylesheets, page templates, name gates, storage
implementations or quiz controllers. Shared mode mixes, shuffle and grade
thresholds are defined once in `runtime.js`. Every quiz selects randomly
without replacement within a level, then presents easy → medium → hard.
There is no final cross-level shuffle. The history year guarantee remains.

### Native name autocomplete

Future generated history and maths pages share the quiz name/nickname input
`id="player"`, `name="player-name"` and `autocomplete="on"`. This allows native
browser-saved form-history suggestions without a custom dropdown or
application-managed name storage. The label, name validation, 60-character
limit and quiz behavior are unchanged; existing published pages are not updated.

Suggestions depend on the browser, saved form history and browser settings.
These HTML attributes do not guarantee that the browser saves names on these
pages or displays suggestions on double-click.

### Motivation, semantic paragraphs and motion

The factual `topic` remains the page title. Required v3/v4 `subtitle` is a short
Czech invitation to learn, e.g. “Objevuj nové souvislosti, krok za krokem!”
Legacy lessons without it receive a shared encouraging subtitle on the page,
without mutating their JSON. Never pressure a learner to be fast or perfect.

Use `original[].style` to decorate a source section while preserving `text`
verbatim, including correction quotes and whitespace. Generated maths examples
and history learning chunks may add an optional `paragraphs` array:

```json
{
  "paragraphs": [
    { "style": "note", "text": "Různé zápisy mohou mít stejnou hodnotu." },
    { "style": "example", "text": "7/4 = 1 3/4 = 1,75." },
    { "style": "tip", "text": "Nejprve zkus vlastní postup." },
    { "style": "warning", "text": "Jmenovatel nesmí být nula." }
  ]
}
```

Allowed styles are `plain`, `note`, `example`, `tip`, `warning`, `comment`, `fun`
(fun fact) and `quote` (quotation). Teaching `paragraphs` also accept `extra`
(**Zajímavost navíc**), a dashed, labelled callout for optional related facts
outside the core lesson; it is rejected in `original`. Labels are Czech
text, not color alone; source labels sit outside the preserved source paragraph.
In history learning cards whose heading starts with `Zajímavost navíc:`,
that heading supplies the visible label: `extra` paragraphs omit their repeated
label but retain dashed callout styling and an accessible named `note` role.
Other headings and subjects keep visible `extra` labels; other styles are unchanged.
All values remain inert plain text with glossary support in teaching notes.
No author-supplied HTML, CSS, class names or scripts are accepted.
Original sections may also supply `paragraphs` to style existing paragraphs
individually, for example a final `quote`. Their `text` values joined with exactly
`\n\n` must equal the section's canonical `text`; the validator rejects changes,
omissions or inserted explanations. Correction quotes must fit within one styled
paragraph. Quotations use semantic blockquotes, and original paragraph styling
adds no visible label inside source text. Existing sections without `paragraphs`
remain supported. Never place generated notes inside preserved source text.

Original sections and their existing `paragraphs` additionally support
`style: "important"` (**Důležité**). This is author-defined original-only
presentation, not a new learning paragraph style or a child-editable setting.
A star and visible Czech label distinguish it without relying on color.
Section labels sit outside `.original-text`; paragraph labels are generated
CSS content outside the source text nodes, with a named `note` role for assistive
technology. Neither label becomes part of canonical text or marker offsets.
For example, this keeps both paragraphs and their exact blank-line separator:

```json
{
  "heading": "Zlomky",
  "text": "Zlomky vyjadřují část celku.\n\nJmenovatel nesmí být nula.",
  "paragraphs": [
    { "style": "plain", "text": "Zlomky vyjadřují část celku." },
    { "style": "important", "text": "Jmenovatel nesmí být nula." }
  ]
}
```

When Text opens, Důležité receives one brief CSS outline glow, without
moving text or changing paragraph layout. Other original paragraphs stay still.
There is no new grouping, splitting, nesting or collapsing metadata; the existing
exact `\n\n` mapping and single-paragraph correction-quote rule still apply.

Term explanations opened from Studuj use a short CSS 3D flip-card entrance:
the popup turns toward the reader and finishes upright. It does not flip or
replace the term's paragraph. Selecting another learning term replays the flip.
Original correction popups and glossary-drawer definitions retain their existing
entrance. Layout dimensions position the popup independently of its animated
transform; closing, Escape and focus restoration are unchanged. Both new effects
are disabled for reduced motion and use the shared light/dark subject accents.
They apply to future generated history and maths pages, not published snapshots.

Shared Fluent-inspired attached icon-and-label tabs, soft elevated cards and
theme-aware accents establish hierarchy without a UI library. Four one-word tabs
sit in two browser-style tab groups: **Učení** (Text, Studuj) uses the subject
accent and **Test** (Kvíz, Tisk) uses violet. Each group starts with a colored
label. Only the active tab's group is open: a tinted folder sheet holding its label and tabs.
The other group collapses to a solid folder tab with its
label and a `›` chevron. Switching groups morphs the two groups in the same
View Transition as the panel (200ms, snapshot-based) while the new tabs fade and
slide in; reduced motion makes it instant. Clicking a collapsed label opens that group at its
first tab (Text or Kvíz) and focuses it; the open group's label does nothing.
The active tab is a raised card-colored tab; tabs share a 9rem desktop width and
shrink equally on screens up to 550px, where tab icons are hidden at 400px and
below. Each group's tabs form a labelled tablist with a single tab stop;
Left/Right/Home/End move within the open group.
**Tisk** is a placeholder with a `brzy` badge and a short notice that printed
tests are coming; it has no tools and changes no lesson data.
On screens up to 550px, helper controls have no gaps between them, leaving more
width for the tabs. Learning-tab labels use minimal horizontal padding while
helper controls retain their 44px targets.
Tab switches crossfade the outgoing/incoming main panel with a subtle vertical
slide over 300ms using native View Transitions where available. Other browsers
receive an entrance-only fade/slide without delaying activation. Rapid selections
replace pending transitions rather than queueing outdated tabs. Reduced motion
disables both paths. A stable root scrollbar gutter (always-reserved scrollbar
fallback on older browsers) prevents sideways jumps between short and long tabs;
the document scrolls naturally without fixed-height or nested scrolling panels.
The single-icon theme
switch shows a sun in light mode and a moon in dark mode, exposes its current
dark-mode state and follows system-theme changes
until explicitly toggled. Audience remains authoring metadata, not a visible
age badge. Mode pills use stronger theme-aware colored fills and show
only difficulty (with green/yellow/red emoji) and question counts. All scoring
rules sit in a native expandable disclosure.
The short `Přezdívka` label and input share a row, including on mobile.
The three-letter/60-character requirements appear in a native tooltip and an
accessible field description; validation errors stay visible. The redundant
privacy paragraph is omitted from setup; session-local storage remains unchanged.
The mobile theme and settings buttons stay alongside the lesson identity, never in a
standalone row above it. Tabs have the same full-width layout across all views.
In Studuj, two icon-only `Rozbalit vše` / `Sbalit vše` controls sit in the
lesson toolbar, alongside highlighting tools, with Czech tooltips, accessible labels
and 44px targets. They affect only learning
hints, steps, answers and explanations, never the glossary or quiz disclosures.
Individual disclosures remain independently operable. Hints use a centered,
bottom-aligned `💡 Nápověda` pill and a tinted inset drawer
with a left accent. Single-hint cards share a bottom-border footer with the
completion checkbox; both controls slightly overlap the card edge. Drawers
expand above this footer, after the main content;
Worked examples retain separate step disclosures.
Opening and closing smoothly animate the drawer height; reduced motion disables
the animation. The button exposes its expanded state and controls
the explanation. Native step/result/solution reveals
retain descriptive labels in compact, borderless numbered lists; touch targets
remain 44px on coarse pointers. All hints, steps, results and solutions start
collapsed in both subjects; the main lesson text stays visible.

### Wide layout, reading measure and compact header

The shared shell (header, tab row and lesson panel) is at most 1400px wide.
From 1280px, the shell keeps at least 44px plus 1rem free on each side, so the glossary
bookmark always sits outside the lesson panel instead of covering the timeline.
Running text in Text and Studuj (paragraphs, list items, quotations,
source text and callouts) is capped at `--measure` (46em, about 90–100 characters
per line, measured ~95 at 1.1rem). Longer lines are deliberately avoided; the extra width goes
to cards, images, tables, the timeline and the quiz instead. On screens 1024px and wider:

- Landscape lesson images may be up to 32rem tall (26rem below 1024px);
  portrait figures may be up to 19rem wide (15rem below 1024px).
- With a timeline, the lesson column is at most 54rem and the timeline rail takes the
  remaining width up to 26rem, so event labels rarely wrap.
- Multiple-choice quiz answers form two equal columns; typed answers stay one column.
- The lesson toolbar (highlighting, expand/collapse) sits at the right end of
  the tab row. In Studuj, the learning progress segments and counter occupy the space
  between the tabs and the toolbar. Between 1024px and 1279px only the numeric counter
  (e.g. `3/7`) is visible; the progressbar keeps its full accessible value text.

Narrower screens keep the toolbar and progress strip in their own rows below the tabs.

After the page scrolls past the height the title row would save, the header becomes compact
at every width: a 32px logo and a single-line ellipsized title (badge hidden up to 550px),
without the subtitle. The runtime adds the saved height as the header's bottom margin, so the
document height and content position never jump, and it expands again near the top.
Programmatic scrolling (progress segments, timeline nodes, quiz questions and results) predicts
the header height at the destination, so the target sits 16px below the visible header.
A card navigated to near the end of the page, where it cannot reach the top, stays the active
segment while it remains visible, until the learner scrolls with wheel, touch or keyboard.
Theme, voice and all controls keep their 44px targets and labels in both states.

Measured header heights before tab groups (example lessons, 1870×900; Učit se, now Studuj, with a timeline):

| State | Before | After |
|---|---|---|
| Top of page, Učit se | 262px | 145px |
| Top of page, Původní text / Hrát si | 202px | 145px |
| Scrolled | 262px / 202px | 102px |
| Phone 390px, Učit se (top / scrolled) | 297px | 291px / 204px |

### Learning progress and optional history timeline

The sticky header shows a segmented learning-only progress bar and a live
`3/12 Prozkoumáno` counter. Each history chunk and maths worked example
has a native, reversible `Prozkoumáno` checkbox on its bottom-right
border. Quiz-bank exercises are not learning cards and are not counted.
Scrolling, hints and timeline navigation never
mark a card explored automatically. Completion stays in memory while switching
tabs; reloading the page resets it. It does not affect quiz results.
Explored cards use subdued text without dimming their controls or markers;
unchecking restores the normal text color. Header segments are keyboard-accessible
buttons that navigate to their cards below the sticky header. The active card
has an outlined segment, independent of completion. Segments shrink to fit the available
width down to a 15px minimum while retaining their 44px height. When they cannot fit
at that minimum, the strip scrolls horizontally and keeps the active segment visible.
Completed segments grow more strongly colored as overall lesson completion
increases, reaching the full subject color at 100%; unchecked segments stay neutral.
The live counter retains the progressbar's accessible value and total.

History lessons may optionally supply `timeline`:

```json
{
  "timeline": [
    {
      "chunk": 1,
      "year": 1740,
      "label": "Marie Terezie",
      "lifespan": { "birth": 1717, "death": 1780 }
    }
  ]
}
```

`chunk` is the zero-based learning-chunk index, not original-text section.
An event's optional lifespan must have ordered birth/death years containing
its event year. Years are integers from -9999 to 9999, excluding zero.
Authors supply dates explicitly from reviewed content; the generator never
guesses years or lifespans from prose. Multiple events can share a year or
target a card, and date-free cards remain fully trackable.
Timeline nodes are chronological; cards retain their educational order.
The right-side track displays each year once above event labels with compact text
and tight spacing, with one vertical line and one dot per year that has events.
Birth/death-only years have no dot, and lifespan brackets are not drawn;
event buttons retain 44px targets. Optional lifespan dates remain in the year
list, accessible event names and tooltips. Accessible names also include the event year. Nodes scroll
to and highlight their card below the sticky header; scrolling updates the
active node without changing completion. The rail scrolls itself up or down
when active years would otherwise be out of view, without moving the lesson page.
This also works in the compact rail and the expanded mobile timeline; the mobile
timeline never opens automatically. The glossary control retains its
own right-edge space. Collapsing the desktop timeline narrows the right-hand
rail to years and gives the released width to lesson text. The “Časová osa” title
stays visible in both widths and is pinned above the scrolling desktop years;
automatic scrolling keeps selected years below it. Single-event
year buttons still navigate; years with multiple events expand the choices.
Compact year boxes have tighter visible padding while retaining 44px click targets.
On screens up to 760px, the timeline becomes an initially
collapsed disclosure above the cards. Without `timeline`, or with an empty
array, there is no rail or reserved column. Legacy lessons need no migration;
maths intentionally omits the historical timeline.

### Authored and child-added inline highlighting

Optional `highlights` metadata is shared by history and maths, including legacy
lesson versions. It decorates existing text without changing words, whitespace,
order or source paragraphs:

```json
{
  "highlights": [
    { "target": "original.0.text", "quote": "části z celku", "color": "yellow" },
    { "target": "examples.0.prompt", "quote": "Tři čtvrtiny", "color": "green" }
  ]
}
```

Each exact, nonblank `quote` must occur once in its `target`; authored ranges
within the same target must not overlap. Colors are `yellow`, `blue` and `green`,
not fixed semantic categories. All metadata is inert text, not HTML/CSS.
Unsupported targets, missing/ambiguous quotes and invalid colors fail validation.

| Supported target | Source text |
|---|---|
| `original.<index>.text` | Whole original section, including its canonical paragraph separators |
| `chunks.<index>.sentences` / `.explanation` | History summary sentences joined by one space, or its hint; biology lists from optional `structure` keep the same joined text and offsets |
| `chunks.<index>.paragraphs.<index>.text` | Optional history learning paragraph |
| `examples.<index>.prompt` / `.hint` / `.answer` | Maths worked-example text |
| `examples.<index>.steps.<index>.calculation` / `.explanation` | Maths worked steps |
| `examples.<index>.paragraphs.<index>.text` | Optional maths teaching paragraph |
| `exercises.<index>.prompt` / `.explanation` | Maths practice text |
| `exercises.<index>.hint` / `.solution` | V4 maths choice practice hint and solution |
| `exercises.<index>.steps.<index>.prompt` / `.hint` / `.solution` | Maths practice steps |

All indices refer to the source JSON. Exercise targets remain accepted for
compatibility with existing metadata and stored highlights, but are not painted:
the quiz bank is no longer rendered as learning cards, and quiz text is not
highlightable. New authored highlights should use original or guided-example
targets. Headings, generated numbering/answer labels, glossary panels
and quiz content are not highlighting targets.

Children select text on either text tab, then use the crayon control or `Alt+H`
to choose a named marker color or remove highlighting. The compact palette shows
only `Žlutě`, `Modře`, `Zeleně` and `Odstranit` in one row, including on mobile.
Help and successful-save announcements remain available to assistive technology;
storage failures still show visible warnings. Selections may cross
paragraphs/cards; only supported, visible source text on the active tab changes.
The latest child action wins on overlapping ranges, splitting earlier ranges
as needed. Removal also masks authored highlights without editing lesson JSON.
Markers wrap text inside existing glossary/correction buttons, preserving their
listeners and accessible behavior. No new paragraph styling is introduced.
Both authored and child-added markers use translucent, rough-edged strokes
embedded as SVG backgrounds, without external assets. Strokes repeat on wrapped
lines, keep the theme's readable text color, and let the underlying paper show
through. Small inline padding and margins separate the stroke from nearby text
without inserting characters or changing copied text. The palette retains solid
color swatches for clear controls.

Child edits use `tutor-highlights:v1:<subject>:<lesson-id>` in `sessionStorage`,
separate from quizzes and authored metadata. They survive reloads in this tab,
not browser closure or cross-device use. Stored ranges use UTF-16 offsets and
exact target-text snapshots; they never split surrogate pairs. Invalid/outdated
records are left untouched and a Czech warning explains that new edits will
not survive reload. Write failures also show an explicit warning while keeping
the current page usable. Marker palettes use dark foreground text on light
backgrounds for readable contrast in both themes, with color-name buttons.

Both reusable example JSONs demonstrate highlighting; history also demonstrates
the optional timeline with reviewed monarch accession events and lifespans.
Its teaching paragraphs and glossary explain the monarchs' lives, fathers and
reigns without changing the preserved original. Generated site pages embed their own assets and are not
retroactively changed or published by updating these sources.

The subject badge and lesson title share one row on desktop and stack within
the text column on mobile, retaining distinct badge and heading typography.
Long titles wrap within their column.
Motivational subtitles use the subject accent, not purple. The transparent identity
mark sits to the left, vertically centered against the combined title/subtitle
block; the theme and settings buttons stay to the right and tabs remain below.
They remain beside this block even on small phones, without
a standalone row. The lesson toolbar sits at the right end of the tab row on
screens 1024px and wider, and in its own row below the full-width tabs on narrower screens.
Trusted subject selectors in the one shared stylesheet provide sepia/amber
history accents and blue/teal maths accents. Softly visible CSS-only paper grain or
graph-paper backgrounds cover entire original/learning cards, including headings
and padding, in both themes; paragraphs remain transparent, not separate strips.
Card tints are midway between the original pale and stronger palettes; pattern
opacity is 8.5%, halfway between the earlier 5% and 12% treatments.
Fun facts use warm golden/amber boxes, rounded icon badges and CSS-only sparkles.
Other semantic callouts retain their own styling. Quiz/results
backgrounds remain neutral; no lesson-supplied CSS or external assets are used.

A `⚙` settings cog (`Nastavení`) next to the theme button opens a native disclosure
menu on every tab. It holds the English reading-voice switch (`Hlas předčítání`,
shown only when a male/female voice pair is available) and lesson download.
It is keyboard-accessible with a 44px target; outside clicks, focus leaving
the menu, Escape (restoring cog focus), switching tabs and starting a quiz close it.
`Stáhnout lekci (JSON)` downloads the complete embedded lesson locally as UTF-8
JSON named `<lesson-id>-lekce.json`, without starting a quiz or reading learner
records. This single download replaces the question-bank-only export. It preserves
the supported numeric `version` and all original metadata, text, paragraph styles,
icons, glossary and subject-specific data: history sources/review/corrections,
learning chunks and questions, or maths worked examples and exercises. All
questions, canonical answers, assessment policies and solutions present in the
lesson are included unchanged; no derived question-bank fields are added.
The exported lesson validates and regenerates with the matching supported builder,
including legacy history v1 and maths v2. Shared runtime scoring/selection code is
not part of the lesson contract. No attempt, nickname or student answers are
exported. Exporting does not mutate lesson data or reset an active quiz.
Downloads require no network access; schema publication and `$schema`-based
identification are separate future work.
The compact panel contains just the download action; its explanation is in a
tooltip and accessible description. It closes after successfully starting a
download, on outside click/focus, Escape or its cog. Download/Escape restore cog
focus; outside dismissal does not steal focus. Failures keep the panel open with
a visible alert and retry action.

Brief animations cover new questions/answer controls,
feedback, results, tabs, glossary popovers and opened learning hints. They never
auto-advance, change timing/scoring or obscure answers. Reduced-motion preference
disables animations, transitions and hover movement across both subjects.

### Icons, glossary and standalone branding

Optional `icon` is a nonblank plain-text string of at most 32 characters, intended
for a short emoji such as `🏰`, `⚖️` or `📐`. It is supported on `original[]`,
`chunks[]`, `examples[]`, `questions[]`, `exercises[]` and `glossary[]`. Defaults
decorate cards and glossary headings when omitted; existing JSON needs no
migration. Original section text is unchanged. Emoji are decorative and hidden
from assistive technology; meaningful headings and difficulty labels remain text.
Icons use safe text nodes, never HTML, CSS, classes or asset URLs.

Without timeline metadata the learning view keeps its full reading width.
A compact right-edge
`🔖 Slovníček` tab, aligned with the right edge of the learning content panel
rather than the browser edge on wide screens, opens an initially closed slide-out drawer over the lesson
on desktop and mobile, without reserving a column or shifting the text.
The bookmark sits just outside the panel when space allows and clamps to the
viewport on mobile, clear of the paragraph text.
The drawer is a nonmodal native manual popover with dialog semantics: opening
focuses its close button; closing or Escape restores the bookmark trigger.
Outside clicks, moving keyboard focus back to the lesson and changing views
also dismiss it, so the nonmodal overlay never obscures the newly focused content. With a definition
open, Escape closes the definition first, then the drawer on a second press.
The drawer scrolls independently, fits the viewport and respects reduced motion.
Only term buttons are shown, not a wall of definitions. Definitions open
beside the trigger in a viewport-constrained native popover, usable by mouse,
touch and keyboard. Escape, outside click, the close button or changing views
dismiss it; explicit close/Escape returns focus to the trigger.
In teaching paragraphs, only the first occurrence of each glossary entry is
linked; later occurrences remain plain text without changing the wording.
Aliases, inflected forms and capitalization variants share the same entry.
Tracking resets for each paragraph, including hints and styled teaching notes,
so the first occurrence is linked again in the next paragraph.
The runtime requires a modern browser with the native Popover API.

`favicon.svg` uses the selected **03 / Rounded satin** simple design from
`design-proposals\issue-52`: a pale rounded tile, narrow bold blue vector D
with an open counter, and a short black diagonal cap stroke slightly overlapping
its upper-left edge with a hanging left tassel. The mark spans 31 of 32 SVG
units vertically, leaving only 0.5-unit top/bottom anti-clipping clearance
(a quarter pixel at 16px). It contains no gradients or fine logo details.
`page.js` embeds it as a data URL for the browser-tab favicon.
The shared `webpage-logo.svg` inline fragment preserves the D and cap silhouette
without a tile or border; its ink inherits the theme's primary/text colors, so
the header and footer backgrounds show through in both themes.
The header mark is 64px square on
desktop and 48px on narrow screens (up to 550px). The matching approved
transparent logo is embedded as a centered footer
mark below the active lesson content: 96px square on desktop and 64px on narrow
screens. Both inline SVGs are decorative (`aria-hidden="true"` and
`focusable="false"`), not navigation controls.
Both subjects use the same shared template, stylesheet and assets: no font,
network request or external asset is required. Do not regenerate or retrofit
already published HTML. The independent Gems workflow remains unchanged.

### Completion, local ranking and answer duration

Every completion receives an encouraging summary, points/grade and a brief,
nonblocking CSS confetti burst. Reduced-motion users get the same summary
without confetti. Answer explanations remain available in a disclosure; the
learner still explicitly advances after every question. The session leaderboard
is collapsed in quiz setup, expands automatically at completion, and can still
be manually collapsed. Restarting closes it again. The latest attempt's position
stays inside it rather than emphasized in the main completion summary.

Submitted choice questions lock all options and mark the selected and correct
answers with text, icons and theme-aware colors. Correct selections are not
repeated as **Tvoje odpověď** in the feedback because the marked option already
communicates them. Incorrect and partial attempts retain the learner response
and the expected answer or worked solution. A shared verdict header shows the
outcome and points before the subject-specific explanation, including in the
final answer review. These states do not change scoring or answer assessment.
Multiple-selection questions use the same lock and marks on their checkbox
labels: each selected option and each correct option is marked. They require
an explicit Odpovědět submission, and an empty selection is rejected without
locking. See [multiple selection](assessment.md#multiple-selection-questions).

Both subjects save `answerDurationMs`: the sum of active question-answering
intervals, stopped on submission and restarted when the next question is shown.
Feedback reading (including the final feedback), lesson-tab confirmation dialogs and hidden
browser pages are excluded. No duration ticks or countdown is shown during maths.
Results label duration **Doba odpovídání** and the attempt timestamp **Kdy**,
including a local date and time for new attempts.

While a quiz is active and unfinished, switching to another lesson tab opens a
modal dialog styled with the page's light/dark theme. Its Czech heading asks
“Pokračovat v kvízu?” and explains that switching discards that attempt's answers,
points and progress. The emphasized **Pokračovat v kvízu** button has initial
focus, so Enter stays in the quiz by default; Escape also cancels. Leaving
requires explicitly choosing **Ukončit kvíz a přepnout**. Canceling
keeps the selected tab, answers and progress intact and resumes answer-duration
measurement without restarting the history bonus deadline. Confirming stops the
quiz and its timer, returns quiz setup for the next visit and does not save the
abandoned attempt. Previously completed session results remain available.
Pointer activation, group labels and keyboard arrows/Home/End use the same confirmation;
selecting the already selected tab does not warn. No warning appears before
starting or after showing the completed results, including after restart.

The runtime registers `beforeunload` only for an unfinished quiz and removes it
on completion or abandonment. Browser navigation away, reload and tab/window
closure request the browser's native confirmation where supported; canceling
leaves the current quiz intact, while leaving loses the unfinished attempt.
Browsers control the wording, require prior user interaction, and may suppress
the prompt (especially on mobile or when a browser process is terminated).
Custom Czech text cannot be guaranteed for these browser prompts. This is an
accidental-loss guard, not autosave or a guarantee against every way of leaving.
Existing published HTML receives this behavior only when separately approved
for regeneration and publication.

History retains its points-first, shorter-duration tie-break, using precise
answer duration for new results and the original total duration for legacy
results. Maths ordering remains points-only. The legacy history `duration`
field is retained in seconds for compatibility; new records derive it from
active answering time. Old history/maths records without `answerDurationMs`
remain valid and display “Nezaznamenáno” in the answering-duration column, not a
made-up value. Invalid new duration fields produce the existing visible storage
warning and never overwrite the original stored data.

### Selective Gems integration

The independent `gems\dusan-edu-webpage` workflow is not a runtime dependency.
Its `SKILL.md` assembles JavaScript from the line-based `app.js.json`; its
readable `app.js` currently matches that representation. The packaging script
enforces parity and excludes `app.js` from the ZIP. Neither representation,
the package archive nor existing published lessons is changed by this integration.

| Gems detail | Shared generator decision |
|---|---|
| Wide desktop shell and learning/glossary columns | A 1400px maximum shared shell and a bookmark-triggered overlay glossary drawer, with no reserved column; original text fills its card's inner width up to the shared ~95-character reading measure |
| Subject/audience badges and prominent active tabs | Subject badge retained, audience badge omitted; attached icon-and-label tabs use selected states, keyboard navigation and labelled panels |
| Difficulty cards, on-demand hints and grade banner | Adapted in the common CSS; inline hint buttons expose expanded state and control explanations; all learning help starts collapsed |
| Question progress and running score | Shared status header and labelled native progress bar; counts submitted tasks and sums adapter-awarded points, including history bonuses and maths partial credit |
| “Síň slávy” results | Label adopted, retaining named, per-subject/per-lesson session-local records and visible storage failures |
| Glossary modal, themes and success/failure animations | Shared anchored native popovers, system-theme support and reduced-motion-aware feedback instead of duplicate implementations |
| Gems quiz engine, schema, DOM and HTML-string rendering | Not imported; existing contracts, safe text nodes, sampling and assessment adapters remain authoritative |
| Placeholder-name rejection and automatic feedback progression | Not imported; valid names/nicknames are not rejected for matching an example, and the learner explicitly continues after feedback |

Stored legacy quiz-result namespaces, score maxima, grade thresholds and speed-bonus rules
are unchanged. Progressive maths v4 opts into its own namespace, 80/120/200
maxima and three-level structures; it does not merge or migrate old results.
Answer-only duration is additive for both subjects.
New lessons declare their acceptance policies explicitly;
legacy lesson grading and stored result values are not rewritten.

Every page has exactly **Učení: Text → Studuj** and **Test: Kvíz → Tisk**. Original material
is displayed separately from generated explanations. A topic-only request
needs only its short Czech wording in the original tab, not an invented passage.
Both quizzes require a name or nickname containing at least three Unicode
letters, at most 60 characters. It is entered in the browser, never embedded
in lesson JSON, and shown in the session-local results table.

Maths Studuj contains guided worked examples only; practice belongs in Kvíz.
The example count follows the provided text or user agreement; topic-only
lessons default to six. All examples initially leave hints, steps and results
collapsed. The full question bank remains embedded for quiz selection and export.
All hints, steps and solutions remain available on demand.

Numerical-answer instructions use a collapsed `Jak odpovídat?` disclosure,
reset for each question and hidden for choice-only questions. Inputs retain an
accessible reference to the full help text. Correct feedback shows the submitted
answer once, with its explanation and points, without a redundant correct-answer
label. Partial, incorrect, blank and malformed answers retain explicit correction
details. The results review uses the same feedback rules.
