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
`timeline`, `topicImage` and chunk images are unsupported. English-only fields
and maths exercises are not biology content.

## Review and teaching

Inspect supplied screenshots and confirm a full transcription before authoring.
Preserve original Czech wording, including errors. Each numbered main section
is one `original` entry; numbered subpoints stay inside that entry. Place
corrections separately with an exact unique source-text `quote`, zero-based
`section`, Czech explanation and a `sourceUrl` listed in `sources`.
Teach corrected mechanisms in connected chunks and provide inflected glossary
forms. Review consulted Czech references, disclose uncertainty and ask before
substituting foreign-language sources.

Qualify school-level generalizations, distinguishing plant ovules from egg
cells, pollination from fertilization, and complete from incomplete insect
metamorphosis. Bird air sacs support airflow but gas exchange takes place in
the lungs. Supplementary cloacal respiration is a feature of some aquatic
turtles, not every turtle or a replacement for their lungs.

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
qualifications are recorded in the source JSON; reusing that default is not
a claim of newly verified references.

Copy the prepared JSON unchanged into the caller's session artifact directory
and use the guarded shared `build` handoff. Generated HTML remains outside the
repository until explicit approval of both the page and publication. Tutor
implementation approval is not publication approval. Leave gems and existing
published lessons unchanged.
