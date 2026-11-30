# Internal tutor website generator

Requires Node.js 22+. No npm packages, Python, AI keys, runtime network, or
external page assets, except optional history/biology images stored beside the page
(see [History and biology lesson images](docs/images.md)). `tutor-website` remains internal-only; subject tutors own
educational content, Czech-language review, rendered educational review and
publication approval. The website helper owns technical review of generated pages.
Never change `gems` for this workflow.

## Quick start

From the repository root in PowerShell:

```powershell
node tools\tutor-website\build.js capabilities history
node tools\tutor-website\build.js capabilities biology
node tools\tutor-website\build.js capabilities maths
node tools\tutor-website\build.js capabilities english
node tools\tutor-website\build.js build "C:\session-artifacts\handoff.json"
node --test tools\tutor-website\tests\*.test.js
```

Read the linked contracts before authoring or reviewing a lesson. `capabilities.contractPath` remains this index; schema, builder and CLI paths are unchanged.

## English tutor

See [English v6](docs/english.md) for A1 bilingual authoring, the 800-1,000-word
topic-only target and measurement, listening, writing/translation/word-order
formats, bounded spelling partial credit and untimed scoring.
Browser listening requires a local English voice; text pages have no external
assets, microphone access or runtime network dependency.

## Biology tutor

See [Biology v6](docs/biology.md) for the opt-in Czech natural-science tutor,
the screenshot-based plants/animals default, sourced factual corrections and
history-style quizzes without historical year questions. Biology reuses the
shared page and knowledge adapter, with green paper and separate session results.
It accepts school-level simplifications and optional simple Czech-labelled
educational diagrams, with at most one detailed illustrative image.

## Discover, author, hand off

See [Authoring and build handoff](docs/authoring.md#discover-author-hand-off).

### Website-owned task counts

See [Authoring and build handoff](docs/authoring.md#website-owned-task-counts).

### Prepared defaults

See [Authoring and build handoff](docs/authoring.md#prepared-defaults).

### Build handoff

See [Authoring and build handoff](docs/authoring.md#build-handoff).

## History authoring and quiz rules

See [Authoring and build handoff](docs/authoring.md#history-authoring-and-quiz-rules).

### Existing lesson data

See [Authoring and build handoff](docs/authoring.md#existing-lesson-data).

## Shared page and quiz ownership

See [Shared page behavior and ownership](docs/page-behavior.md#shared-page-and-quiz-ownership).

### What stays separate, and why

See [Shared page behavior and ownership](docs/page-behavior.md#what-stays-separate-and-why).

### Motivation, semantic paragraphs and motion

See [Shared page behavior and ownership](docs/page-behavior.md#motivation-semantic-paragraphs-and-motion).

### Learning progress and optional history timeline

See [Shared page behavior and ownership](docs/page-behavior.md#learning-progress-and-optional-history-timeline).

### Optional history images

See [History and biology lesson images](docs/images.md#files-and-naming) for AI images, the `<lesson-id>-img` folder, manifest, WebP limits, conversion and publication. Biology uses simple labelled educational diagrams; history's illustration guidance remains separate.

### Authored and child-added inline highlighting

See [Shared page behavior and ownership](docs/page-behavior.md#authored-and-child-added-inline-highlighting).

### Icons, glossary and standalone branding

See [Shared page behavior and ownership](docs/page-behavior.md#icons-glossary-and-standalone-branding).

### Completion, local ranking and answer duration

See [Shared page behavior and ownership](docs/page-behavior.md#completion-local-ranking-and-answer-duration).

### Selective Gems integration

See [Shared page behavior and ownership](docs/page-behavior.md#selective-gems-integration).

## Shared v3 content contract and maths section

The same schema now also defines progressive maths v4. History, biology and English use v6,
which adds optional multiple-selection questions to history v3 and English v5.

See [Shared content contract](docs/content-contract.md#shared-v3-content-contract-and-maths-section).

### Shared full/partial answer policies

See [Assessment and answer formats](docs/assessment.md#shared-fullpartial-answer-policies).

### Multiple-selection questions

See [Assessment and answer formats](docs/assessment.md#multiple-selection-questions).

### Legacy assessment compatibility

See [Assessment and answer formats](docs/assessment.md#legacy-assessment-compatibility).

### Typed answers and exact comparison

See [Assessment and answer formats](docs/assessment.md#typed-answers-and-exact-comparison).

## Pull request validation

See [Validation, releases and publication](docs/validation-publication.md#pull-request-validation).

## Automatic tutor releases

See [Validation, releases and publication](docs/validation-publication.md#automatic-tutor-releases).

## Local review and publication

See [Validation, releases and publication](docs/validation-publication.md#local-review-and-publication).
