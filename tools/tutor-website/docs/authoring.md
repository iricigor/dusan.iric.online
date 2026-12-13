# Authoring and build handoff

[Generator quick start and contract index](../README.md).

## Discover, author, hand off

From the repository root in PowerShell:

```powershell
node tools\tutor-website\build.js capabilities history
node tools\tutor-website\build.js capabilities biology
node tools\tutor-website\build.js capabilities maths
node tools\tutor-website\build.js capabilities english
node tools\tutor-website\build.js build "C:\session-artifacts\handoff.json"
node --test tools\tutor-website\tests\*.test.js
```

`capabilities` returns absolute schema, validator, documentation and builder
paths, version, timing policy, generation/assessment status, shared tabs,
the name requirement, passive answer-duration policy and limitations.
It also returns `authoringRequirements` and `quizModes`, the website-owned
task counts described below. Subject tutors define what makes a task easy,
medium or hard; they consume these counts rather than maintaining local quotas.
Unsupported subjects/operations fail with a nonzero exit code, not a fallback.
`examplePath` identifies prepared, reusable default lesson JSON for all subjects.
The structural test fixture is not teaching material. All subjects use
**`tools\tutor-website\lesson.schema.json`** and `validate.js`;
capabilities selects history/biology v6, progressive maths v4 or English v6.
Common fields and definitions have one source; conditional subject sections
preserve their different teaching and assessment needs.

| Subject | Contract | Output now |
|---|---|---|
| History | Shared v6, history section | Original text, factual review/corrections, learning, quiz (including optional multiple selection) and session results |
| Biology | Shared v6, reviewed knowledge section | Czech source/review/corrections, learning, history-style quiz without year questions, separate session results |
| Maths | Shared v4, maths section | Original material, guided worked examples, separate quiz practice, exact checking, untimed quizzes, partial scoring and named session results |
| English | Shared v6, English section | Czech guidance, English learning, writing/translation/listening/multiple-selection exercises, untimed quizzes and named session results |

See [English v6](english.md) for bilingual source handling, topic-only content
size, exercise shapes, local speech requirements and bounded typo policies.
See [Biology v6](biology.md) for biological review, source numbering and
the plants/animals sample.

Legacy history v1 and maths v2 JSON remain accepted without rewriting source
material. Compatibility is limited to lesson data and grading, not old tool
paths or APIs: use the shared builder and schema for all subjects.
Legacy maths v3, history v3 and English v5 are also preserved. New history and
English content uses v6 and maths uses v4 with
`subject`, `language: "cs-CZ"` and a nonblank motivational `subtitle`.
The schema can enforce presence, not whether wording is genuinely encouraging;
that review belongs to `tutor-common` and the subject tutor.

Maths v4 defines the new three-level progression and separate scores; legacy
maths retains its established rules. No author-supplied scoring configuration
is needed. One-step equations with numerical answers are supported; arbitrary
symbolic answer evaluation and interactive geometry remain unsupported.

### Website-owned task counts

`authoringRequirements` is guidance for new lesson authors, not an additional
structural validator rule. `minimumTasks` is 30 for each subject, counting
history/biology questions or whole maths/English exercises (`taskUnit`), never maths answer
fields. History `minimumByDifficulty` remains 2/5/3 and its recommendation 6/15/9.
History, biology and English `authoringRequirements.multipleSelection` describes the
optional v6 `multiChoice` format (four options, easy 4/4 or medium 1–3
correct, `minimumPerLesson: 0`). It counts toward its difficulty like any other task.
Maths v4 minimums are 3/4/3, with at least two medium `choice` and two medium
`number` tasks (`minimumMediumByType`). Recommendations are 9/12/9, including
six medium choices and six medium numerical tasks (`recommendedMediumByType`).
These quotas come from maths' runtime selections, not the tutor profiles.
They describe the **quiz bank**, never the number of learning cards.
Maths `learningExamples` exposes `topicOnlyDefault: 6`,
`countPolicy: "source-coverage-or-user-agreement"` and `quizBankInLearning: false`.
For custom source material, use enough guided examples to teach its concepts or
agree the count with the user. A short topic-only input defaults to six examples,
unless agreed otherwise. Never pad teaching to match the quiz-bank quota.
Explicit prepared-default requests still reuse their reviewed JSON unchanged.
For substantial history/biology material, `preferredTaskRange` is 50–100; maths uses
30–100. Material must support useful distinct tasks: never pad to reach a count.
`minimumTasksEnforcedByValidator: false` distinguishes the new-authoring total
from structural validation; the validator still enforces sufficient tasks for every mode.
It continues accepting supported smaller legacy banks (at least 10 whole
tasks with the required difficulty mix), including unchanged v1/v2 data.

`quizModes` supplies named easy/medium/hard selection counts for each mode.
History and legacy maths retain 1/1/1, 1/2/2, 2/5/3; maths v4 uses
1/2/1, 2/2/2, 3/4/3. Half the selected medium tasks are choices and half
numerical entries in every v4 run. These come from the runtime, not authored
lesson configuration. Selection remains random without
replacement within each level and presents easy → medium → hard.
History's hard-mode year guarantee and subject scoring/timing are unchanged.
Biology uses the same mixes and speed bonus, without a year guarantee.
English uses 1/1/1, 1/2/2 and 2/5/3 without a year guarantee or speed bonus;
its recommendation is 6/15/9 and preferred bank range 30-100.

### Prepared defaults

When a subject tutor receives no topic/source material, or the user explicitly
asks for a default/example, it reuses `capabilities.examplePath`:

| Subject | Prepared source | Topic |
|---|---|---|
| History | `tools\tutor-website\examples\defenestrace.json` | Od defenestrace k Bílé hoře |
| Biology | `tools\tutor-website\examples\rostliny-a-zivocichove.json` | Rostliny a živočichové – příprava na minutovky |
| Maths | `tools\tutor-website\examples\zlomky-a-prevody-delky.json` | Zlomky a převody jednotek délky |
| English | `tools\tutor-website\examples\my-collections.json` | Moje sbírky a věci doma (A1) |

These sources are prepared once, not synthesized on each default request.
History reuses the existing reviewed example. The maths default combines both
requested topics in **one** lesson: fraction calculations (including a fraction
of a whole) and length conversions across mm/cm/dm/m/km. It has four worked
examples and 30 v4 tasks (9 yes/no, 6 medium choices, 6 medium numerical tasks,
9 hard tasks), using integer, fraction and decimal entries and numeric,
textual and symbolic choices. Medium entries demonstrate `30 × 60` and
`x + 20 = 200`, as well as one-operation fraction/length calculations.
Conversion answers are numbers in the unit specified by each question.
Several word problems
combine the two topics. All fixed-unit steps expect a number without a unit
suffix: converting 2 km to metres accepts and displays `2000`, not `2000 m`.
Worked calculations still show units. Comma and dot are accepted by value
matchers; equivalent numeric values are accepted when the declared policy
permits them. The connected hard fraction-simplification step deliberately gives `1/2` full
credit and `3/6` half credit.
Both topics stay together in this single default.

The tutor reads and copies the source JSON unchanged to a **new** file in its
session artifact directory, then uses the normal validated build handoff below.
Do not hand the repository source directly to `build`, overwrite it, regenerate
it, substitute test fixtures, or demand new material just to run a default.
Missing or incompatible prepared data is an explicit error, not a request to
silently author another default. Identify the chosen topic to the user.
Explicit custom topics/material still use normal authoring unless the user
explicitly chooses the default instead. Recorded history review is not a claim
of newly performed source verification.

Only reusable JSON is versioned here. Generated default HTML remains a local
draft; this does not publish or approve a lesson or change existing site pages.

### Build handoff

The calling agent sends this JSON object (use actual absolute session paths):

```json
{
  "operation": "build",
  "subject": "maths",
  "artifactDirectory": "C:\\session-artifacts",
  "inputPath": "C:\\session-artifacts\\lesson.json",
  "outputPath": "C:\\session-artifacts\\lesson.html",
  "publicationPath": "maths/zlomky.html",
  "overwriteApproved": false
}
```

`publicationPath` is optional and, when supplied, must be a relative `.html`
path under the deployed `site` root (for example, `test/defenestrace.html`,
not `site/test/defenestrace.html`). The default is
`test/<lesson.id>.html`, so published lessons are available under the `test/`
folder. This explicit override supports existing and future publication
folders without guessing from a local draft filename. The generator resolves the
path against `https://dusan.iric.online/`, URL-encodes each path segment, and
returns the resulting `publicationUrl`; the embedded QR code and visible link use
that same canonical URL, never the draft or preview path. The QR image is
generated into the standalone HTML and works offline; opening its destination
still requires connectivity.
The sharing block appears only on the original-text tab, beside its first
section on desktop and immediately below that section on narrow screens
(760px or less). Remaining original-text sections retain the full content width.

For agent discovery the request is `{ "operation": "capabilities", "subject":
"maths" }`; the CLI spelling above is equivalent. Read the returned contract
before authoring, then save lesson JSON and handoff JSON outside the repository.
For builds, every path is absolute, input/output resolve inside the caller's
artifact directory, and all draft paths stay outside the repository. Containment
checks resolve links/junctions, including existing parents of a new output.
Invalid JSON, invalid contracts, path escapes and unknown fields fail explicitly
before writing. Diagnostics include JSON locations where applicable. Existing
HTML is protected; set `overwriteApproved: true` only with explicit permission
to replace that exact file. Multiple-hard-link outputs are refused.

A successful build returns actual absolute input/output paths, the canonical
`publicationUrl`, generation and assessment status, and limitations. This confirms generation, not educational
or language approval. Return stderr/exit failures to the caller; do not silently
repair educational content, report a failed build as success, or change schemas
for a routine lesson request.

## History authoring and quiz rules

History tutoring is opt-in through `.github\agents\tutor-history.agent.md`,
which loads `tutor-common`. Subject tutors author JSON, never HTML. Inspect
attached images and confirm their transcription; ask about unreadable text.
Consult historical references before reviewing custom material, preserve the
source verbatim, and teach corrected facts. Review text, correction explanations,
source titles and linked references must be Czech. Disclose uncertain facts or
failed verification; ask before substituting foreign-language references.
Mark corrections with an exact, uniquely occurring quote, its zero-based original
section, explanation and listed source URL. Describe sourced additions in
`review`, use simple Czech, teach every quiz answer, and avoid duplicate padding.
Across subject tutors, teach the core concept at the learner's school level.
Do not flag harmless age-appropriate simplifications merely because exceptions
exist; reserve short corrections for genuine errors or essential misunderstandings.
At each person's first mention in authored teaching content, explain their
title/role, birth–death dates, father and, where relevant, reign dates and
territory. Verify the biography against consulted references and disclose
unknown/disputed/unverified details instead of guessing. For first mentions
in original source text, use separate glossary definitions with matching name
forms, never insert explanations into the preserved original.
Review and source information remain in the embedded lesson metadata, not a
visible Ověření a doplnění card. Exact-quote factual correction popovers remain.
Use the website-owned task counts returned by capabilities. History's
educational difficulty definitions remain in the history tutor profile.
The history tutor also audits every substantive source point against the actual
rendered **Studuj** teaching, not just against quiz coverage. Equivalent
age-appropriate explanations count; presence only in Text, glossary, quiz,
answer feedback or hidden metadata does not. Report missing/partly taught points
with their original section and exact source quotation, importance
(essential/useful/optional) and a brief age/topic-based reason. Fill essential
gaps in newly authored drafts, then repeat the rendered review; do not pad
teaching or quizzes with peripheral details. Preserve incorrect originals and
teach verified corrections separately. Review-only requests report recommended
changes without silently editing; prepared defaults remain unchanged and any
gaps are disclosed for a separately approved revision. Topic-only requests
cannot support a full-source comparison. Include coverage findings, essential
gaps filled and remaining limitations in the user-facing review, not a new
visible review card. Structural/technical validation cannot prove coverage.

History original text supports optional two-level grouping using
`original[].group` for a source main heading and `heading` for its subsection.
Set `group` on the first subsection only; subsequent sections stay in that
group until the next `group`. Sections before the first group stay ungrouped.
The main heading is an accessible h2 and its subsection cards use h3 headings.
Preserve wording, numbering and reading order, including introductory text;
confirm the hierarchy with image transcriptions and do not invent groups for
flat material. See the [original grouping contract](content-contract.md#original-text-grouping).
Check corrections/highlights against the final section array whenever authoring
splits material into subsections. Group metadata itself never changes indices.

The prepared bank contains 6 easy, 15 medium and 9 hard questions, with teaching
extended through the post-battle changes and the Thirty Years' War. Request
more material if the required useful questions cannot be supported; never pad
with paraphrased duplicates.
Legacy structural validation still accepts smaller existing banks.

For year questions with partial-credit intervals, describe error relative to
the correct answer, not absolute accepted endpoints in prompts or pre-answer
hints. For example, use “Napiš přesný rok. Odhad s odchylkou nejvýše 2 roky
získá polovinu bodů.” rather than an accepted-year range that reveals its
midpoint. Match the declared policy, including asymmetric or exclusive bounds:
use directional/strict-error wording when necessary. Exact answers and bounds
remain explicit in assessment JSON and may be discussed after submission.
This wording rule does not change assessment policies or preserved source text.

| Quiz mode | Easy: true/false | Medium: four options | Hard: short answer |
|---|---|---|---|
| Easy, 3 questions | 1 | 1 | 1 |
| Medium, 5 questions | 1 | 2 | 2 |
| Hard, 10 questions | 2 | 5 | 3 |

V6 easy and medium banks may also contain optional four-option
[multiple-selection questions](assessment.md#multiple-selection-questions):
all four correct when easy, one to three correct when medium. They are drawn
from the same difficulty pools, with no required minimum, and earn partial
credit. Only a fully correct selection earns the speed bonus.

Sampling is without replacement within each difficulty. Every hard-mode run
includes a year question. Questions earn 10/20/30 base points by difficulty,
regardless of quiz mode. V3/v6 questions declare full/partial answer matchers as
documented in [assessment policies](assessment.md#shared-fullpartial-answer-policies),
including all full-credit name variants in `acceptedAnswers`.
Only fully correct answers strictly before **15000 ms** earn the mandatory
double-points speed bonus. Late answers remain available; incorrect and partial
answers never earn a bonus. Grades use base points only, with 80/60/40/20 percent
boundaries. The leaderboard sorts total points first, then shorter active answering duration.
The thin shrinking bonus indicator, including its track, fades linearly from
full opacity to invisible over the first **12000 ms**, then stays invisible.
Its disappearance is not the scoring deadline: fully correct answers during
the final three seconds still earn the bonus. Visibility resets for every new
question and restarted quiz; learner-facing rules explain the distinction.
The speed deadline continues while a confirmation or another browser page is shown;
it is separate from the [answer-duration measurement](page-behavior.md#completion-local-ranking-and-answer-duration).
Maths never starts the shared controller's bonus timer and has no countdown,
running duration display, speed indicator or bonus.

### Existing lesson data

Existing history v1 and maths v2 JSON still use the shared builder and validator.
Previously published HTML remains unchanged until separately
approved publication; the published example retains its reviewed v1 data.
The reusable default adds v3 metadata and styled teaching notes, and now includes
all seven supplied original sections verbatim, including fun facts and the closing
quotation. Teaching and assessment still cover the selected uprising/White Mountain
material, not the entire expanded chapter. Its year ranges are now declared
explicitly; the 1620 question uses inclusive 1615–1625 for partial credit.
Published HTML is self-contained and does not depend on the generator. The
removed history CLI/validation wrappers and subject schema aliases are not
needed to display it. The sole build handoff never writes into the repository;
copy an approved artifact to `site` only through the publication workflow.
