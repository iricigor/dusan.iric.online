'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..', '..');
const directory = path.join(root, '.github', 'agents');
const names = ['tutor-common', 'tutor-history', 'tutor-biology', 'tutor-maths', 'tutor-english', 'tutor-website'];
const profiles = names.map(name => {
    const text = fs.readFileSync(path.join(directory, `${name}.agent.md`), 'utf8');
    const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]+)$/);
    assert.ok(match, `${name} must have frontmatter and instructions`);
    return { name, header: match[1], body: match[2] };
});

test('tutor profiles have consistent names and documented frontmatter fields', () => {
    const supported = new Set([
        'name', 'description', 'user-invocable', 'disable-model-invocation', 'tools'
    ]);
    profiles.forEach(({ name, header, body }) => {
        const keys = header.split(/\r?\n/).map(line => {
            const match = line.match(/^([a-z-]+): (.+)$/);
            assert.ok(match, `${name} uses flat frontmatter`);
            assert.ok(supported.has(match[1]), `${name}: unsupported field ${match[1]}`);
            return match[1];
        });
        assert.equal(new Set(keys).size, keys.length, `${name}: duplicate fields`);
        assert.match(header, new RegExp(`^name: ${name}$`, 'm'));
        assert.match(header, /^description: .+/m);
        assert.ok(body.length < 30000, `${name}: prompt exceeds documented limit`);
    });
});

test('subject tutors are opt-in and internal helpers allow only programmatic selection', () => {
    profiles.forEach(({ name, header }) => {
        const subject = ['tutor-history', 'tutor-biology', 'tutor-maths', 'tutor-english'].includes(name);
        assert.match(header, new RegExp(`^user-invocable: ${subject}$`, 'm'));
        assert.match(header, new RegExp(`^disable-model-invocation: ${subject}$`, 'm'));
        const tools = header.match(/^tools: (.+)$/m);
        if (tools) {
            assert.deepEqual(JSON.parse(tools[1]), ['read', 'search']);
            assert.equal(name, 'tutor-common');
        }
    });
});

test('subject and website profiles explicitly load common guidance and handoff instructions', () => {
    profiles.filter(profile => profile.name !== 'tutor-common').forEach(({ body }) => {
        assert.ok(body.includes('Read `.github\\agents\\tutor-common.agent.md` first'));
    });
    for (const name of ['tutor-history', 'tutor-biology', 'tutor-maths', 'tutor-english']) {
        const { body } = profiles.find(profile => profile.name === name);
        assert.ok(body.includes('`.github\\agents\\tutor-website.agent.md`'));
    }
    const common = profiles.find(profile => profile.name === 'tutor-common').body;
    assert.ok(common.includes('Request `build` from `tutor-website`'));
});

test('agent file references resolve and website owns the single shared contract', () => {
    profiles.forEach(({ name, body }) => {
        const references = body.matchAll(/`((?:\.github|tools)\\[^`*]+)`/g);
        for (const [, reference] of references) {
            const target = path.join(root, ...reference.split('\\'));
            assert.ok(fs.existsSync(target), `${name}: missing ${reference}`);
        }
    });

    const { body } = profiles.find(profile => profile.name === 'tutor-website');
    for (const filename of ['lesson.schema.json', 'validate.js', 'build.js']) {
        assert.ok(body.includes(`\`tools\\tutor-website\\${filename}\``));
    }
});

test('subjects author JSON only and website owns shared page behavior and technical review', () => {
    const common = profiles.find(profile => profile.name === 'tutor-common').body;
    for (const text of ['JSON only', 'technical page checks', 'rendered educational content']) {
        assert.ok(common.includes(text), `Missing shared rule: ${text}`);
    }
    for (const name of ['tutor-common', 'tutor-website']) {
        const body = profiles.find(profile => profile.name === name).body;
        assert.ok(body.includes('JSON only'), `${name}: JSON-only responsibility`);
        for (const tab of ['Text', 'Studuj', 'Kvíz', 'Tisk']) {
            assert.ok(body.includes(tab), `${name}: ${tab} tab`);
        }
        assert.ok(body.includes('name/nickname'), `${name}: common name requirement`);
    }
    for (const name of ['tutor-history', 'tutor-biology', 'tutor-maths', 'tutor-english']) {
        const body = profiles.find(profile => profile.name === name).body.replace(/\s+/g, ' ');
        assert.ok(body.includes('Follow tutor-common\'s "Responsibility and handoff" and "Drafts, review, and publication" sections.'),
            `${name}: shared handoff and approval reference`);
        assert.ok(!body.includes('Provide JSON only;'), `${name}: no duplicated handoff`);
        assert.ok(!body.includes('name/nickname'), `${name}: name gate belongs to shared guidance`);
    }
    const maths = profiles.find(profile => profile.name === 'tutor-maths').body;
    assert.ok(maths.includes('version 4'));
    assert.ok(maths.includes('separate practice tab'));
    const website = profiles.find(profile => profile.name === 'tutor-website').body.replace(/\s+/g, ' ');
    for (const text of ['actual generated HTML', 'correct/partial/incorrect answers',
        'storage warnings', 'both themes', 'offline use', 'easy-to-hard ordering',
        'technical review findings', 'Return language or', 'unexercised behavior']) {
        assert.ok(website.includes(text), `Missing technical review rule: ${text}`);
    }
});

test('English spelling review uses visible source notes without treating dialect variants as errors', () => {
    const english = profiles.find(profile => profile.name === 'tutor-english').body.replace(/\s+/g, ' ');
    for (const text of ['`originalNotes`', 'kind: "spelling"', 'kind: "spellingVariant"',
        'Text tab', 'not mistakes', 'one or two', 'three or more', 'not merely because it uses American English']) {
        assert.ok(english.includes(text), text);
    }
    const website = profiles.find(profile => profile.name === 'tutor-website').body.replace(/\s+/g, ' ');
    assert.ok(website.includes('orange accents'));
    assert.ok(website.includes('neutral consistency notes, never mistakes'));
});

test('English tutor authoring guidance follows the combined partial-mistake schedule', () => {
    const english = profiles.find(profile => profile.name === 'tutor-english').body.replace(/\s+/g, ' ');
    for (const text of ['80%', '60%', '40%', 'zero for four or more', 'integer points', 'final full stop',
        'each missing apostrophe', 'ten or more letters', 'first operation is ignored',
        'explicit `assessment.partial.match` typo matcher']) assert.ok(english.includes(text), text);
    const website = profiles.find(profile => profile.name === 'tutor-website').body.replace(/\s+/g, ' ');
    for (const text of ['80%/60%/40%/zero partial-mistake schedule', 'integer points',
        'length-based typo tolerance', 'Do not apply English scoring to history or maths']) {
        assert.ok(website.includes(text), text);
    }
});

test('English comics require panel-by-panel descriptions and confirmed verbatim transcription', () => {
    const english = profiles.find(profile => profile.name === 'tutor-english').body.replace(/\s+/g, ' ');
    for (const text of ['one `original` section per panel', 'reading order', '`panelDescription`',
        'exact image text', 'verbatim', 'text: ""', 'never invent dialogue',
        'confirm the panel-by-panel transcription', 'unreadable text']) {
        assert.ok(english.includes(text), text);
    }
    const website = profiles.find(profile => profile.name === 'tutor-website').body.replace(/\s+/g, ' ');
    assert.ok(website.includes('Render the description separately from source text'));
    assert.ok(website.includes('retain silent panels'));
    assert.ok(english.includes('visibly inside their own panel section'));
    assert.ok(english.includes('do not add repeated internal titles'));
    assert.ok(website.includes('Keep each description inside its own panel card'));
    assert.ok(website.includes('Do not add repeated internal titles'));
    assert.ok(website.includes('muted text without an attention-grabbing callout'));
});

test('English listening guidance keeps availability quiet and voice choices conservative', () => {
    for (const name of ['tutor-english', 'tutor-website']) {
        const body = profiles.find(profile => profile.name === name).body.replace(/\s+/g, ' ');
        for (const text of ['routine voice-available notices', 'play/pause/resume',
            'near the top', 'pairs', 'infer gender from arbitrary']) assert.ok(body.includes(text), `${name}: ${text}`);
    }
});

test('comic introductions combine grounded prose and reading guidance beside the QR code', () => {
    const english = profiles.find(profile => profile.name === 'tutor-english').body.replace(/\s+/g, ' ');
    for (const text of ['single, subdued opening paragraph', '`comicIntroduction`', '`comicGuidance`',
        'grounded in the actual comic', 'logical connection', 'no invented characters',
        'Omit it rather than add generic filler', 'general reading/study guidance', 'Jak číst přepis',
        'left of the QR code', 'above it on mobile',
        'Review the introduction for coherence']) assert.ok(english.includes(text), text);
    const website = profiles.find(profile => profile.name === 'tutor-website').body.replace(/\s+/g, ' ');
    for (const text of ['without a banner, border or icon',
        'outside the original text and panel cards', 'one small, muted opening paragraph', 'Jak číst přepis',
        'not separate headings or guidance callouts',
        'Do not invent an introduction when omitted']) assert.ok(website.includes(text), text);
});

test('English original listening uses per-section verbatim text without authored audio fields', () => {
    for (const name of ['tutor-english', 'tutor-website']) {
        const body = profiles.find(profile => profile.name === name).body.replace(/\s+/g, ' ');
        for (const text of ['nonempty English original section', 'correction notes',
            'authored audio field', 'Silent panels', 'Czech original sections']) {
            assert.ok(body.toLowerCase().includes(text.toLowerCase()), `${name}: ${text}`);
        }
    }
});

test('common owns shared pedagogy and workflow without duplicating website technical rules', () => {
    const common = profiles.find(profile => profile.name === 'tutor-common').body;
    for (const rule of ['`subtitle`', 'easy to medium to hard', 'full-credit',
        'partial-credit', 'confirmed', 'transcription', 'read/search guidance helper',
        'do not execute builds/browser', 'permission for that exact file',
        'approval', 'default', 'errors', 'outside the repository']) {
        assert.ok(common.includes(rule), rule);
    }
    for (const technicalRule of ['15000', '1615', '1625', 'partial.credit', '2000 m', '80/60/40/20']) {
        assert.ok(!common.includes(technicalRule), `Common must reference website rules: ${technicalRule}`);
    }
    const maths = profiles.find(profile => profile.name === 'tutor-maths').body;
    assert.ok(maths.includes('If the question fixes the target unit'));
    assert.ok(maths.includes('not length `2000 m`'));
});

test('biology guidance prioritizes school-level teaching and verified labelled educational diagrams', () => {
    const common = profiles.find(profile => profile.name === 'tutor-common').body.replace(/\s+/g, ' ');
    assert.ok(common.includes('Accept useful age-appropriate simplifications'));
    assert.ok(common.includes('not just the main teaching text'));
    const biology = profiles.find(profile => profile.name === 'tutor-biology').body.replace(/\s+/g, ' ');
    for (const rule of ['not exceptions', 'textbook', 'at most one detailed',
        'Czech text explanations', 'pointer endpoint',
        'after WebP conversion', 'narrow screens', 'biology-specific',
        'at least one in five images in portrait orientation',
        'strictly more than half', 'Count illustrated chunks',
        'full Czech diacritics', 'final displayed width',
        'never hand-drawn primitive shapes', 'generic, cartoonish',
        "Keep the page's faded edges"]) {
        assert.ok(biology.toLowerCase().includes(rule.toLowerCase()), rule);
    }
    assert.doesNotMatch(biology, /Ask for no text or lettering|contract has no lesson illustrations/);
    assert.ok(profiles.find(profile => profile.name === 'tutor-history').body.includes('no text, no lettering'));
});

test('website owns numerical task quotas while subjects retain educational difficulty definitions', () => {
    for (const name of ['tutor-common', 'tutor-history', 'tutor-biology', 'tutor-maths', 'tutor-english']) {
        const body = profiles.find(profile => profile.name === name).body;
        assert.ok(body.includes('authoringRequirements'), name);
        assert.ok(body.includes('quizModes'), name);
        assert.doesNotMatch(body, /50[-–]100|6\/15\/9|1\/2\/2/);
        if (name !== 'tutor-english') assert.doesNotMatch(body, /at least \d+/);
    }
    const website = profiles.find(profile => profile.name === 'tutor-website').body;
    assert.ok(website.includes('bank-size requirements'));
    assert.ok(website.includes('supported legacy banks valid'));
    for (const name of ['tutor-history', 'tutor-biology', 'tutor-maths', 'tutor-english']) {
        const body = profiles.find(profile => profile.name === name).body;
        for (const level of ['Easy', 'Medium', 'Hard']) assert.ok(body.includes(`**${level}:**`), name);
    }
    const history = profiles.find(profile => profile.name === 'tutor-history').body;
    for (const rule of ['true/false', 'four-option', 'short-answer', 'year questions']) {
        assert.ok(history.includes(rule), rule);
    }
    const maths = profiles.find(profile => profile.name === 'tutor-maths').body;
    for (const rule of ['yes/no understanding', 'exactly one calculation', 'multiple steps', 'own expected answer',
        'comparison', 'not', 'word problems', 'no fourth']) {
        assert.ok(maths.includes(rule), rule);
    }
});

test('biology asks for image coverage and reviews actual wide-screen readability without renderer workarounds', () => {
    const biology = profiles.find(profile => profile.name === 'tutor-biology').body.replace(/\s+/g, ' ');
    for (const rule of ['ask whether the user wants images in every learning section',
        'selected sections only, or no images', 'wait for the answer',
        'without asking again', 'An unanswered question is not consent',
        'every learning chunk its own relevant image', 'selected-section coverage',
        'do not add unwanted images', 'Record the chosen coverage',
        '1440px and 1920px', '375px', 'normal browser zoom',
        'intrinsic width', 'without upscaling', 'separately approved website change',
        'Do not claim prompting fixes a renderer limit']) {
        assert.ok(biology.toLowerCase().includes(rule.toLowerCase()), rule);
    }
});

test('history owns accurate year-tolerance wording and verified first-mention biographies', () => {
    const history = profiles.find(profile => profile.name === 'tutor-history').body;
    for (const rule of ['never the accepted absolute year endpoints', 'asymmetric or exclusive',
        'after submission', 'Do not change scoring', 'title or role', 'birth–death dates',
        'father', 'dates and territory of their reign', 'first mention',
        'cannot be verified', 'glossary entry', 'do not insert']) {
        assert.ok(history.includes(rule), rule);
    }
});

test('both tutors reuse discoverable prepared JSON for default or empty requests', () => {
    const common = profiles.find(profile => profile.name === 'tutor-common').body;
    for (const text of ['supplies no topic or source', 'capabilities.examplePath', 'copy it unchanged', 'Explicit topics/material take']) {
        assert.ok(common.includes(text), `Missing default rule: ${text}`);
    }
    for (const name of ['tutor-history', 'tutor-maths', 'tutor-english']) {
        const body = profiles.find(profile => profile.name === name).body;
        assert.ok(body.includes('default/example request or no supplied topic/material'), name);
        assert.ok(body.includes('capabilities.examplePath'), name);
    }
    const maths = profiles.find(profile => profile.name === 'tutor-maths').body;
    assert.ok(maths.includes('one combined lesson'));
    assert.ok(maths.includes('fraction calculations and length-unit conversions'));
});
