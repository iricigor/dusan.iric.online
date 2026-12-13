'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');
const { renderLesson } = require('../build.js');
const { mathsAssessmentLesson, mathsLesson } = require('./fixture.js');
const history = require('../examples/defenestrace.json');
const defaultMaths = require('../examples/zlomky-a-prevody-delky.json');
const { browserPath, openBrowser } = require('./helpers/browser.js');
const { checkIntroduction } = require('./browser/introduction.js');
const { checkResponsive } = require('./browser/responsive.js');
const { checkGlossary } = require('./browser/glossary.js');
const { checkExport } = require('./browser/export.js');
const { checkBranding } = require('./browser/branding.js');
const { checkQuizGuard } = require('./browser/quiz-guard.js');
const { checkMathsQuiz } = require('./browser/maths-quiz.js');
const { checkHistoryQuiz } = require('./browser/history-quiz.js');
const { checkPersistence } = require('./browser/persistence.js');

const concurrency = process.env.TUTOR_BROWSER_CONCURRENCY ?? '2';
assert.match(concurrency, /^[1-9]\d*$/, 'TUTOR_BROWSER_CONCURRENCY must be a positive integer');
assert.ok(Number.isSafeInteger(Number(concurrency)), 'TUTOR_BROWSER_CONCURRENCY must be a safe integer');

// Only independent browsers overlap; shared-page scenarios retain their order.
describe('offline browser coverage', { concurrency: Number(concurrency) }, () => {

test('history source groups retain two heading levels, corrections and source highlights offline', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification'
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    const lesson = structuredClone(history);
    lesson.original[0].group = 'Povstání a bitva';
    lesson.original[4].group = 'Důsledky a válka';
    const file = path.join(directory, 'history-source-groups.html');
    fs.writeFileSync(file, renderLesson('history', lesson));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate('document.querySelectorAll(".source-group").length === 2')) break;
        await delay(20);
    }
    assert.deepEqual(await evaluate(`(() => {
        const cards = [...document.querySelectorAll('#original-content article')];
        return {
            groups: [...document.querySelectorAll('.source-group')].map(group => ({
                heading: group.querySelector('h2').textContent,
                labelled: group.getAttribute('aria-labelledby') === group.querySelector('h2').id,
                cards: group.querySelectorAll('article > h3').length
            })),
            headings: cards.map(card => card.querySelector('h3 .heading-text').textContent),
            text: cards.map(card => card.querySelector('.original-text').textContent),
            highlights: cards.map(card => [...card.querySelectorAll('mark[data-highlight-color]')].map(mark => mark.textContent).join('')),
            corrections: cards.flatMap((card, section) => [...card.querySelectorAll('.correction')].map(button => ({
                section, quote: button.textContent, explanation: button.title
            })))
        };
    })()`), {
        groups: [
            { heading: lesson.original[0].group, labelled: true, cards: 4 },
            { heading: lesson.original[4].group, labelled: true, cards: 3 }
        ],
        headings: lesson.original.map(section => section.heading),
        text: lesson.original.map(section => section.text),
        highlights: lesson.original.map((section, index) => (lesson.highlights || [])
            .filter(mark => mark.target === `original.${index}.text`).map(mark => mark.quote).join('')),
        corrections: lesson.corrections.map(({ section, quote, explanation }) => ({ section, quote, explanation }))
    });
    for (const correction of lesson.corrections) {
        await evaluate(`document.querySelectorAll('#original-content article')[${correction.section}].querySelector('.correction').click()`);
        assert.equal(await evaluate('document.getElementById("definition-text").textContent'), correction.explanation);
        await evaluate('document.getElementById("definition-close").click()');
    }
    for (const width of [320, 760, 1280]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        for (const theme of ['light', 'dark']) {
            await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
            assert.deepEqual(await evaluate(`(() => {
                const groups = [...document.querySelectorAll('.source-group')];
                return {
                    overflow: document.documentElement.scrollWidth > innerWidth,
                    hierarchy: groups.every(group => {
                        const main = group.querySelector('h2'), sub = group.querySelector('h3');
                        return parseFloat(getComputedStyle(main).fontSize) > parseFloat(getComputedStyle(sub).fontSize) &&
                            main.getBoundingClientRect().bottom <= sub.getBoundingClientRect().top;
                    }),
                    contained: groups.every(group => [...group.querySelectorAll('article')].every(card => {
                        const parent = group.getBoundingClientRect(), bounds = card.getBoundingClientRect();
                        return bounds.left >= parent.left && bounds.right <= parent.right;
                    }))
                };
            })()`), { overflow: false, hierarchy: true, contained: true }, `${width}/${theme}`);
            await capture(`history-source-groups-${width}-${theme}`);
        }
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('history extra article labels appear only in the title while callouts stay accessible', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification'
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    const lesson = structuredClone(history);
    lesson.chunks[0].heading = 'Zajímavost navíc: Další souvislosti';
    lesson.chunks[0].paragraphs = [
        { style: 'extra', text: `${lesson.glossary[0].term} má další souvislosti.` },
        { style: 'extra', text: 'Druhá souvislost.' },
        { style: 'note', text: 'Běžná poznámka.' },
        { style: 'quote', text: 'Citovaná slova.' }
    ];
    lesson.chunks[1].heading = 'Běžný článek';
    lesson.chunks[1].paragraphs = [{ style: 'extra', text: 'Samostatná zajímavost.' }];
    const file = path.join(directory, 'history-extra-labels.html');
    fs.writeFileSync(file, renderLesson('history', lesson));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate('document.querySelectorAll("#learning-chunk-0 .callout-extra").length === 2')) break;
        await delay(20);
    }
    await evaluate(`window.switchTutorTab('learning')`);
    for (const width of [320, 1280]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        for (const theme of ['light', 'dark']) {
            await evaluate(`(() => {
                if (document.getElementById('theme').getAttribute('aria-checked') !== '${theme === 'dark'}')
                    document.getElementById('theme').click();
            })()`);
            assert.deepEqual(await evaluate(`(() => {
                const card = document.getElementById('learning-chunk-0');
                const extra = [...card.querySelectorAll('.callout-extra')];
                return {
                    heading: card.querySelector('.heading-text').textContent,
                    visibleLabels: card.querySelectorAll('.callout-extra .callout-label').length,
                    namedNotes: extra.every(block => block.getAttribute('role') === 'note' &&
                        block.getAttribute('aria-label') === 'Zajímavost navíc'),
                    dashed: extra.every(block => getComputedStyle(block).borderLeftStyle === 'dashed'),
                    text: extra.map(block => block.querySelector('.highlight-text').textContent),
                    glossary: extra[0].querySelectorAll('.term').length,
                    note: card.querySelector('.callout-note .callout-label').textContent,
                    quote: card.querySelector('blockquote.callout-quote .callout-label').textContent,
                    normalLabel: document.querySelector('#learning-chunk-1 .callout-extra .callout-label').textContent,
                    overflow: document.documentElement.scrollWidth > innerWidth
                };
            })()`), {
                heading: lesson.chunks[0].heading, visibleLabels: 0, namedNotes: true, dashed: true,
                text: lesson.chunks[0].paragraphs.slice(0, 2).map(block => block.text),
                glossary: 1, note: 'Poznámka: ', quote: 'Citace: ', normalLabel: 'Zajímavost navíc: ', overflow: false
            }, `${width}/${theme}`);
            await capture(`history-extra-labels-${width}-${theme}`);
        }
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('topic-sized guided learning stays compact and transparent on phones', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 30000
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    const lesson = structuredClone(defaultMaths);
    lesson.examples.push(...lesson.examples.slice(0, 2).map((example, index) => ({
        ...structuredClone(example), prompt: `${example.prompt} (${index + 5})`
    })));
    const file = path.join(directory, 'mobile-guided-learning.html');
    fs.writeFileSync(file, renderLesson('maths', lesson));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate(`document.getElementById('topic')?.textContent === ${JSON.stringify(lesson.topic)}`)) break;
        await delay(20);
    }
    await client.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const font of ['system-ui', 'Arial', 'Verdana']) {
        await evaluate(`document.body.style.fontFamily = '${font}'`);
        for (const theme of ['light', 'dark']) {
            await evaluate(`(() => {
                if (document.getElementById('theme').getAttribute('aria-checked') !== '${theme === 'dark'}')
                    document.getElementById('theme').click();
            })()`);
            await evaluate(`window.switchTutorTab('learning')`);
            const result = await evaluate(`(() => {
                const header = document.querySelector('.heading').getBoundingClientRect();
                const badge = document.querySelector('.badge').getBoundingClientRect();
                const title = document.getElementById('topic').getBoundingClientRect();
                const theme = document.getElementById('theme').getBoundingClientRect();
                const cards = [...document.querySelectorAll('[data-learning-card]')];
                const marks = [...document.querySelectorAll('.lesson-header-mark, .lesson-footer-mark')];
                return {
                    compact: header.height < 180 && title.width > 200 && badge.right <= theme.left &&
                        theme.top < badge.bottom && theme.bottom <= title.top,
                    cards: cards.length,
                    guidedOnly: cards.every(card => card.id.startsWith('learning-example-')),
                    counter: document.getElementById('learning-counter').textContent,
                    transparent: marks.every(mark => !mark.querySelector('rect, image') &&
                        getComputedStyle(mark.querySelector('path')).fill === getComputedStyle(mark).color),
                    overflow: document.documentElement.scrollWidth > innerWidth,
                    geometry: { header: header.toJSON(), badge: badge.toJSON(), title: title.toJSON(), theme: theme.toJSON() }
                };
            })()`);
            const { geometry, ...checks } = result;
            assert.deepEqual(checks, {
                compact: true, cards: 6, guidedOnly: true, counter: '0/6 Prozkoumáno', transparent: true, overflow: false
            }, `${font}/${theme}: ${JSON.stringify(geometry)}`);
            await capture(`guided-learning-320-${font}-${theme}`);
        }
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('many learning segments shrink to fit before scrolling at their minimum width', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification'
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    const lesson = structuredClone(defaultMaths);
    lesson.examples = Array.from({ length: 26 }, (_, index) => ({
        ...structuredClone(defaultMaths.examples[index % defaultMaths.examples.length]),
        heading: `Example ${index + 1}`,
        prompt: `${defaultMaths.examples[index % defaultMaths.examples.length].prompt} (${index + 1})`
    }));
    const file = path.join(directory, 'many-learning-segments.html');
    fs.writeFileSync(file, renderLesson('maths', lesson));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate('document.querySelectorAll(".learning-segment").length === 26')) break;
        await delay(20);
    }
    await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    assert.equal(await evaluate(`(() => {
        document.getElementById('group-test').click();
        const instant = !document.getElementById('tabs-test').hidden &&
            document.getElementById('tabs-test').getAnimations().length === 0;
        document.getElementById('group-learn').click();
        return instant;
    })()`), true, 'reduced motion opens tab groups instantly without animation');
    await evaluate('window.switchTutorTab("learning")');
    for (const width of [1600, 1000, 768, 320]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
        const geometry = await evaluate(`(() => {
            const bar = document.getElementById('learning-segments');
            return { widths: [...bar.children].map(button => button.getBoundingClientRect().width),
                heights: [...bar.children].map(button => button.getBoundingClientRect().height),
                overflow: bar.scrollWidth > bar.clientWidth, pageOverflow: document.documentElement.scrollWidth > innerWidth };
        })()`);
        assert.equal(geometry.widths.length, 26);
        assert.ok(geometry.widths.every(value => value >= 15), `${width}: indicators never shrink below 15px`);
        assert.ok(geometry.heights.every(value => value >= 44), `${width}: indicator height is preserved`);
        assert.equal(geometry.pageOverflow, false, `${width}: overflow stays within the strip`);
        assert.equal(geometry.overflow, width === 320, `${width}: scrolling is only needed at the minimum width`);
        if (width === 320) {
            assert.ok(geometry.widths.every(value => Math.abs(value - 15) < .01));
            await evaluate('document.querySelector(".learning-segment:last-child").focus()');
            await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
            await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
            await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
            assert.equal(await evaluate(`(() => {
                const bar = document.getElementById('learning-segments');
                const segment = bar.lastElementChild;
                const button = segment.getBoundingClientRect();
                const bounds = bar.getBoundingClientRect();
                return bar.scrollLeft > 0 && button.left >= bounds.left - 1 &&
                    button.right <= bounds.left + bar.clientWidth + 1 &&
                    document.activeElement.id === segment.getAttribute('aria-controls') &&
                    segment.getAttribute('aria-current') === 'step';
            })()`), true, 'keyboard navigation keeps the active minimum-width indicator visible');
        } else {
            assert.ok(geometry.widths.every(value => value < 44), `${width}: all indicators shrink instead of scrolling`);
        }
        await capture(`learning-segments-26-${width}`);
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('history bonus track and bar fade before the scoring deadline in the real page', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 60000
}, async t => {
    const { directory, client, evaluate, exceptions, network } = await openBrowser(t);
    const file = path.join(directory, 'history-bonus-fade.html');
    fs.writeFileSync(file, renderLesson('history', history));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate(`!!document.querySelector('[data-mode="easy"]')`)) break;
        await delay(20);
    }
    const result = await evaluate(`(async () => {
        await window.switchTutorTab('quiz');
        const $ = id => document.getElementById(id);
        const lesson = JSON.parse($('lesson-data').textContent);
        let now = 0;
        let serial = 0;
        const intervals = new Map();
        const originalInterval = window.setInterval;
        const originalClear = window.clearInterval;
        const originalNow = Object.getOwnPropertyDescriptor(performance, 'now');
        Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
        window.setInterval = callback => { intervals.set(++serial, callback); return serial; };
        window.clearInterval = id => intervals.delete(id);
        const advance = elapsed => {
            now += elapsed;
            [...intervals.values()].forEach(callback => callback());
        };
        const answer = () => {
            const question = lesson.questions.find(q => q.prompt === $('question').textContent);
            if (question.type === 'text') {
                $('answer-input').value = question.acceptedAnswers[0];
                $('answers').requestSubmit();
            } else $('answers').querySelectorAll('button')[question.answer].click();
        };
        try {
            $('player').value = 'Kontrola';
            document.querySelector('[data-mode="easy"]').click();
            const samples = [];
            for (const elapsed of [0, 6000, 6000, 2000]) {
                advance(elapsed);
                samples.push({ opacity: getComputedStyle($('bonus')).opacity,
                    track: getComputedStyle($('bonus')).backgroundColor,
                    parent: $('bonus-bar').parentElement.id,
                    feedbackHidden: $('feedback').hidden, nextHidden: $('next').hidden });
            }
            answer();
            const invisibleBonus = $('feedback').textContent.includes('bonus +');
            $('next').click();
            const resetOpacity = getComputedStyle($('bonus')).opacity;
            advance(15000);
            const deadlineOpacity = getComputedStyle($('bonus')).opacity;
            const stopped = intervals.size === 0;
            answer();
            return { samples, invisibleBonus, resetOpacity, deadlineOpacity, stopped,
                deadlineBonus: $('feedback').textContent.includes('bonus +') };
        } finally {
            window.setInterval = originalInterval;
            window.clearInterval = originalClear;
            if (originalNow) Object.defineProperty(performance, 'now', originalNow);
            else delete performance.now;
        }
    })()`);
    assert.deepEqual(result.samples.map(sample => sample.opacity), ['1', '0.5', '0', '0']);
    for (const sample of result.samples) {
        assert.notEqual(sample.track, 'rgba(0, 0, 0, 0)', 'the painted track is faded with its bar');
        assert.equal(sample.parent, 'bonus');
        assert.equal(sample.feedbackHidden, true);
        assert.equal(sample.nextHidden, true);
    }
    assert.equal(result.invisibleBonus, true);
    assert.equal(result.resetOpacity, '1');
    assert.equal(result.deadlineOpacity, '0');
    assert.equal(result.deadlineBonus, false);
    assert.equal(result.stopped, true);
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('glossary links only the first occurrence of each entry per teaching paragraph', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 60000
}, async t => {
    const { directory, client, evaluate, exceptions, network } = await openBrowser(t);
    const text = 'Propellers, propeller and PROPELLER. Steam, steam. propellerhead.';
    const nextText = 'Steam, steam. propeller, propellers and PROPELLER.';
    for (const [subject, source] of [['history', history], ['maths', defaultMaths]]) {
        const lesson = structuredClone(source);
        lesson.glossary.push(
            { term: 'propeller', forms: ['propellers'], definition: 'Moves a boat through water.' },
            { term: 'steam', forms: [], definition: 'Water in its gaseous state.' }
        );
        const card = subject === 'history' ? lesson.chunks[0] : lesson.examples[0];
        const key = subject === 'history' ? 'chunks.0' : 'examples.0';
        const promptTarget = `${key}.${subject === 'history' ? 'sentences' : 'prompt'}`;
        const hintTarget = `${key}.${subject === 'history' ? 'explanation' : 'hint'}`;
        if (subject === 'history') {
            card.sentences = ['Propellers, propeller and PROPELLER.', 'Steam, steam. propellerhead.'];
            card.explanation = nextText;
        } else {
            card.prompt = text;
            card.hint = nextText;
        }
        card.paragraphs = [{ style: 'plain', text }, { style: 'quote', text: nextText }];
        lesson.highlights = [
            { target: promptTarget, quote: 'Propellers', color: 'green' },
            { target: promptTarget, quote: 'propeller and PROPELLER', color: 'yellow' }
        ];
        const file = path.join(directory, `${subject}-glossary-first-occurrence.html`);
        fs.writeFileSync(file, renderLesson(subject, lesson));
        await client.send('Page.navigate', { url: pathToFileURL(file).href });
        for (let attempt = 0; attempt < 100; attempt++) {
            if (await evaluate(`!!document.querySelector('[data-highlight-target="${promptTarget}"]')`)) break;
            await delay(20);
        }
        await evaluate(`window.switchTutorTab('learning')`);
        for (const [target, expectedText, links] of [
            [promptTarget, text, ['Propellers', 'Steam']],
            [hintTarget, nextText, ['Steam', 'propeller']],
            [`${key}.paragraphs.0.text`, text, ['Propellers', 'Steam']],
            [`${key}.paragraphs.1.text`, nextText, ['Steam', 'propeller']]
        ]) {
            assert.deepEqual(await evaluate(`(() => {
                const paragraph = document.querySelector('[data-highlight-target="${target}"]');
                return { text: paragraph.textContent,
                    links: [...paragraph.querySelectorAll('.term')].map(button => button.textContent) };
            })()`), { text: expectedText, links }, `${subject}/${target}: aliases share a link and paragraphs reset`);
        }
        assert.deepEqual(await evaluate(`(() => {
            const paragraph = document.querySelector('[data-highlight-target="${promptTarget}"]');
            const trigger = paragraph.querySelector('.term');
            trigger.click();
            const result = {
                linkedHighlight: trigger.querySelector('mark').textContent,
                plainHighlight: paragraph.querySelector('mark[data-highlight-color="yellow"]').textContent,
                open: document.getElementById('definition').matches(':popover-open'),
                title: document.getElementById('definition-title').textContent,
                definition: document.getElementById('definition-text').textContent
            };
            document.getElementById('definition-close').click();
            return { ...result, focusRestored: document.activeElement === trigger };
        })()`), {
            linkedHighlight: 'Propellers', plainHighlight: 'propeller and PROPELLER',
            open: true, title: '\u{1F4D6}propeller', definition: 'Moves a boat through water.',
            focusRestored: true
        }, `${subject}: highlighting and popover behavior are preserved`);
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('real offline pages share navigation, named quizzes, persistence and storage failures across subjects', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 180000
}, async t => {
    const browser = await openBrowser(t);
    const { directory, client, evaluate, exceptions, network } = browser;
    for (const [subject, lesson] of [
        ['maths', { ...mathsAssessmentLesson(), id: 'shared-lesson-id' }],
        ['history', { ...history, id: 'shared-lesson-id' }],
        ['maths', { ...defaultMaths, id: 'shared-lesson-id' }]
    ]) {
        if (subject === 'maths' && lesson.id === 'shared-lesson-id') {
            lesson.glossary[0].icon = '<img src=x onerror=alert(1)>';
        }
        // File-URL storage sharing varies by browser; test key isolation at one stable URL.
        const file = path.join(directory, 'shared-lesson.html');
        const legacyResults = lesson.version === 4
            ? await evaluate(`sessionStorage.getItem('maths-tutor:v2:shared-lesson-id')`) : null;
        fs.writeFileSync(file, renderLesson(subject, lesson));
        await client.send('Page.navigate', { url: pathToFileURL(file).href });
        for (let attempt = 0; attempt < 100; attempt++) {
            if (await evaluate(`document.getElementById('topic')?.textContent === ${JSON.stringify(lesson.topic)}`)) break;
            await delay(50);
        }
        assert.equal(await evaluate('document.getElementById("topic")?.textContent'), lesson.topic);
        const scenario = { ...browser, subject, lesson, file };
        // Scenarios intentionally share a page and run in this order.
        await checkIntroduction(scenario);
        await checkResponsive(scenario);
        assert.equal(await evaluate('window.finishTutorTransitions'), false);
        await checkGlossary(scenario);
        await checkExport(scenario);
        await checkBranding(scenario);
        await checkQuizGuard(scenario);
        if (subject === 'maths') await checkMathsQuiz(scenario);
        else await checkHistoryQuiz(scenario);
        await checkPersistence(scenario);
        if (lesson.version === 4) {
            assert.ok(legacyResults, 'the same-id legacy results exist before the progressive page');
            assert.equal(await evaluate(`sessionStorage.getItem('maths-tutor:v2:shared-lesson-id')`), legacyResults,
                'progressive quizzes and storage failures do not alter same-id legacy results');
        }
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('compact learning controls fit narrow screens across text fonts', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification'
}, async t => {
    const { directory, client, evaluate } = await openBrowser(t);
    const file = path.join(directory, 'marker-palette.html');
    fs.writeFileSync(file, renderLesson('maths', defaultMaths));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate('!!document.querySelector("[data-learning-card]")')) break;
        await delay(20);
    }
    assert.equal(await evaluate('document.querySelectorAll("[data-learning-card]").length'), defaultMaths.examples.length);
    await client.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const font of ['system-ui', 'Arial', 'Verdana']) {
        await evaluate(`document.body.style.fontFamily = '${font}'`);
        for (const theme of ['light', 'dark']) {
            await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
            for (const tab of ['original', 'learning']) {
                await evaluate(`window.switchTutorTab('${tab}')`);
                const layout = await evaluate(`(() => {
                    document.getElementById('highlight-tools').open = true;
                    const panel = document.querySelector('.highlight-panel').getBoundingClientRect().toJSON();
                    const buttons = [...document.querySelectorAll('[data-highlight-action]')].map(button => ({
                        ...button.getBoundingClientRect().toJSON(), font: getComputedStyle(button).font
                    }));
                    const cards = document.getElementById('learning').hidden ? [] :
                        [...document.querySelectorAll('[data-learning-card]')];
                    const footers = cards.flatMap(card => {
                        const bounds = card.getBoundingClientRect();
                        const controls = [...card.querySelector('.learning-card-footer').children].map(control =>
                            control.getBoundingClientRect().toJSON());
                        const fits = controls.every(control => control.height >= 44 &&
                            Math.abs((control.top + control.bottom) / 2 - bounds.bottom) <= 2 &&
                            control.left >= bounds.left && control.right <= bounds.right) &&
                            (controls.length === 1 || controls[0].right + 4 <= controls[1].left);
                        return fits ? [] : [{ id: card.id, bounds: bounds.toJSON(), controls }];
                    });
                    return { panel, buttons, footers, viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth };
                })()`);
                assert.equal(layout.panel.height < 65 && layout.panel.left >= 0 && layout.panel.right <= layout.viewport &&
                    layout.scrollWidth <= layout.viewport && layout.buttons.length === 4 && layout.buttons.every(button =>
                        button.height >= 44 && button.width >= 44 && Math.abs(button.top - layout.buttons[0].top) < 1 &&
                        button.left >= layout.panel.left && button.right <= layout.panel.right),
                true, `${font}/${theme}/${tab}: ${JSON.stringify(layout)}`);
                assert.deepEqual(layout.footers, [], `${font}/${theme}/${tab}: footer controls stay inside each card`);
                await evaluate('document.getElementById("highlight-tools").open = false');
                if (tab === 'learning') {
                    const header = await evaluate(`(() => {
                        const tabs = [...document.querySelectorAll('[role="tab"]')].filter(button => button.checkVisibility()).map(button => ({
                            ...button.getBoundingClientRect().toJSON(),
                            label: button.querySelector('span').getBoundingClientRect().toJSON()
                        }));
                        const groups = [...document.querySelectorAll('.tab-group-label')].map(label => label.getBoundingClientRect().toJSON());
                        const tools = ['#highlight-tools > summary', '#expand-learning', '#collapse-learning']
                            .map(selector => document.querySelector(selector).getBoundingClientRect().toJSON());
                        return { tabs, groups, tools };
                    })()`);
                    assert.ok(header.tabs.length === 2 && header.tabs.every(button => button.width >= 44 && button.height >= 44 &&
                        button.label.left >= button.left && button.label.right <= button.right) &&
                        header.groups.every(label => label.left >= 0 && label.right <= 320),
                    `${font}/${theme}: wider mobile tabs keep their labels inside: ${JSON.stringify(header)}`);
                    assert.ok(header.tools.every((button, index) => button.width >= 44 && button.height >= 44 &&
                        (!index || Math.abs(button.left - header.tools[index - 1].right) <= 1)),
                    'mobile helpers are adjacent without reducing their click areas');
                }
            }
        }
    }
});

test('important source glow and learning-only term flips preserve source, focus and reduced motion', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 120000
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    for (const [subject, source] of [['history', history], ['maths', defaultMaths]]) {
        const lesson = structuredClone(source);
        lesson.original[0].style = 'important';
        lesson.original.push({
            heading: 'Zdroj beze změn',
            text: '  První řádek.\t\nDruhý řádek.  \n\n Další odstavec. ',
            paragraphs: [
                { style: 'important', text: '  První řádek.\t\nDruhý řádek.  ' },
                { style: 'plain', text: ' Další odstavec. ' }
            ]
        });
        if (subject === 'history') {
            const section = lesson.original[lesson.corrections[0].section];
            section.paragraphs = [{ style: 'important', text: section.text }];
        }
        const file = path.join(directory, `${subject}-presentation.html`);
        fs.writeFileSync(file, renderLesson(subject, lesson));
        await client.send('Page.navigate', { url: pathToFileURL(file).href });
        for (let attempt = 0; attempt < 100; attempt++) {
            if (await evaluate(`document.getElementById('topic')?.textContent === ${JSON.stringify(lesson.topic)} &&
                document.querySelectorAll('#original-content > article').length === ${lesson.original.length}`)) break;
            await delay(20);
        }
        assert.deepEqual(await evaluate(`(() => {
            const cards = [...document.querySelectorAll('#original-content > article')];
            const important = document.querySelector('.original-text .callout-important');
            return {
                texts: cards.map(card => card.querySelector('.original-text').textContent),
                sectionLabel: cards[0].querySelector('.callout-label').textContent,
                paragraphLabel: getComputedStyle(important, '::before').content,
                role: important.getAttribute('role'), name: important.getAttribute('aria-label'),
                sourceContainsLabel: important.textContent.includes('Důležité'),
                plainAnimation: getComputedStyle(cards.at(-1).querySelector('p:last-child')).animationName
            };
        })()`), {
            texts: lesson.original.map(section => section.text),
            sectionLabel: '⭐Důležité: ', paragraphLabel: '"⭐ Důležité"',
            role: 'note', name: 'Důležité', sourceContainsLabel: false, plainAnimation: 'none'
        });
        for (const width of [320, 1280]) {
            await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
            for (const theme of ['light', 'dark']) {
                await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
                assert.equal(await evaluate(`(async () => {
                    await window.switchTutorTab('learning');
                    await window.switchTutorTab('original');
                    const cards = [...document.querySelectorAll('#original .callout-important')];
                    return cards.every(card => {
                        const animation = card.getAnimations().find(item => item.animationName === 'important-glow');
                        return animation?.effect.getTiming().duration === 800 &&
                            animation.effect.getTiming().iterations === 1 &&
                            getComputedStyle(card).transform === 'none';
                    }) && document.documentElement.scrollWidth <= innerWidth;
                })()`), true, `${subject}/${width}/${theme}: one stationary glow replays on original-tab entry`);
                await capture(`${subject}-important-${width}-${theme}`);
                assert.equal(await evaluate(`(async () => {
                    await window.switchTutorTab('learning');
                    const trigger = document.querySelector('#learning-content .term');
                    trigger.scrollIntoView({ block: 'center' });
                    trigger.click();
                    const panel = document.getElementById('definition');
                    const flip = panel.getAnimations().find(item => item.animationName === 'definition-flip');
                    const animated = flip?.effect.getTiming().duration === 300 &&
                        flip.effect.getTiming().iterations === 1 &&
                        flip.effect.getKeyframes()[0].transform.includes('rotateY');
                    document.getAnimations().forEach(animation => animation.finish());
                    const bounds = panel.getBoundingClientRect();
                    return animated && getComputedStyle(panel).transform === 'none' &&
                        bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight &&
                        trigger.checkVisibility() && trigger.getAttribute('aria-expanded') === 'true' &&
                        document.activeElement === document.getElementById('definition-close');
                })()`), true, `${subject}/${width}/${theme}: flip settles upright in the viewport`);
                assert.equal(await evaluate(`(() => {
                    const trigger = [...document.querySelectorAll('#learning-content .term')][1];
                    trigger.click();
                    const panel = document.getElementById('definition');
                    return panel.getAnimations().some(item => item.animationName === 'definition-flip' &&
                        item.currentTime < 100) && !!document.getElementById('definition-text').textContent;
                })()`), true, 'changing learning terms replays the flip');
                await capture(`${subject}-term-flip-${width}-${theme}`);
                await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
                await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
                await delay(30);
                assert.equal(await evaluate(`!document.getElementById('definition').matches(':popover-open') &&
                    document.activeElement === [...document.querySelectorAll('#learning-content .term')][1] &&
                    document.activeElement.getAttribute('aria-expanded') === 'false'`), true, 'Escape restores the triggering term');
            }
        }
        assert.equal(await evaluate(`(() => {
            document.getElementById('glossary-toggle').click();
            document.querySelector('#glossary button').click();
            const panel = document.getElementById('definition');
            const unchanged = !panel.classList.contains('definition-flip') &&
                getComputedStyle(panel).animationName === 'reveal';
            document.getElementById('definition-close').click();
            return unchanged && document.activeElement === document.querySelector('#glossary button');
        })()`), true, `${subject}: glossary-drawer popups do not flip`);
        if (subject === 'history') {
            assert.equal(await evaluate(`(async () => {
                await window.switchTutorTab('original');
                document.querySelector('#original-content .correction').click();
                const panel = document.getElementById('definition');
                const unchanged = !panel.classList.contains('definition-flip') &&
                    getComputedStyle(panel).animationName === 'reveal';
                document.getElementById('definition-close').click();
                return unchanged && document.activeElement.classList.contains('correction');
            })()`), true, 'source correction popups retain their existing entrance and focus');
        }
        await client.send('Emulation.setEmulatedMedia', {
            features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
        });
        assert.equal(await evaluate(`(async () => {
            await window.switchTutorTab('original');
            const still = [...document.querySelectorAll('#original .callout-important')]
                .every(card => getComputedStyle(card).animationName === 'none');
            await window.switchTutorTab('learning');
            document.querySelector('#learning-content .term').click();
            const panel = document.getElementById('definition');
            return still && panel.matches(':popover-open') && getComputedStyle(panel).animationName === 'none' &&
                getComputedStyle(panel).transform === 'none' && panel.getAnimations().length === 0;
        })()`), true, `${subject}: reduced motion disables both effects without hiding explanations`);
        await client.send('Emulation.setEmulatedMedia', { features: [] });
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('prepared history timeline keeps compact years readable and expands lesson text', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification'
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    const file = path.join(directory, 'history-timeline.html');
    fs.writeFileSync(file, renderLesson('history', history));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate('typeof window.switchTutorTab === "function"')) break;
        await delay(20);
    }
    await evaluate('window.switchTutorTab("learning")');
    for (const width of [1024, 1600]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
        for (const theme of ['light', 'dark']) {
            await evaluate(`document.documentElement.dataset.theme = '${theme}'; document.getElementById('timeline-details').open = true`);
            await capture(`history-timeline-${width}-${theme}-expanded`);
            const layout = await evaluate(`(() => {
                const details = document.getElementById('timeline-details');
                const rail = document.querySelector('.learning-timeline');
                const text = document.getElementById('learning-content');
                const fullRail = rail.getBoundingClientRect().width;
                const fullText = text.getBoundingClientRect().width;
                details.open = false;
                const compactRail = rail.getBoundingClientRect().width;
                const compactText = text.getBoundingClientRect().width;
                return { fullRail, compactRail, fullText, compactText, text: document.getElementById('timeline-track').innerText,
                    title: rail.querySelector('.timeline-title').checkVisibility(),
                    targets: [...rail.querySelectorAll('.timeline-year-link')].map(button => ({
                        width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height,
                        boxWidth: parseFloat(getComputedStyle(button, '::before').width),
                        boxHeight: parseFloat(getComputedStyle(button, '::before').height)
                    })), overflow: document.documentElement.scrollWidth > innerWidth };
            })()`);
            await capture(`history-timeline-${width}-${theme}-compact`);
            assert.equal(layout.compactRail < layout.fullRail && layout.compactText > layout.fullText &&
                layout.title && layout.text.trim().split(/\s+/).every(word => /^\d+$/.test(word)) &&
                layout.targets.every(target => target.width >= 44 && target.height >= 44 &&
                    target.boxHeight >= 26 && target.boxHeight <= 32 && target.boxWidth <= target.width - 6) && !layout.overflow,
            true, `${width}/${theme}: ${JSON.stringify(layout)}`);
            await evaluate('window.scrollTo({ top: 0, behavior: "instant" })');
            await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
            const edge = await evaluate(`(() => {
                const button = document.querySelector('.timeline-year-link');
                const bounds = button.getBoundingClientRect();
                return { x: bounds.left + 2, y: bounds.top + bounds.height / 2, target: button.parentElement.querySelector('.timeline-node').getAttribute('aria-controls') };
            })()`);
            assert.equal(await evaluate(`document.elementFromPoint(${edge.x}, ${edge.y}) ===
                document.querySelector('.timeline-year-link')`), true, `${width}/${theme}: ${JSON.stringify(edge)}`);
            await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: edge.x, y: edge.y });
            await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: edge.x, y: edge.y, button: 'left', clickCount: 1 });
            await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: edge.x, y: edge.y, button: 'left', clickCount: 1 });
            assert.equal(await evaluate('document.activeElement.id'), edge.target,
                `${width}/${theme}: the transparent edge retains the full year click target`);
        }
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('learning progress, optional timelines and authored/child highlights preserve source and tab storage', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 60000
}, async t => {
    const { directory, client, evaluate, exceptions, network } = await openBrowser(t);
    const ready = async () => {
        for (let attempt = 0; attempt < 100; attempt++) {
            if (await evaluate(`!!document.querySelector('#learning-content [data-learning-card]')`)) return;
            await delay(30);
        }
        assert.fail('Learning cards did not initialize');
    };
    const tab = async name => {
        await evaluate(`document.querySelector('[data-tab="${name}"]').click(); document.getAnimations().forEach(animation => animation.finish())`);
        // Tab updates run inside an asynchronous view transition; wait for the panel instead of a fixed delay.
        for (let attempt = 0; attempt < 100 && await evaluate(`document.getElementById('${name}').hidden`); attempt++) await delay(20);
        await delay(30);
    };
    const select = async (target, start, end, rootIndex = 0) => {
        await evaluate(`(() => {
            const root = document.querySelectorAll('[data-highlight-target="${target}"]')[${rootIndex}];
            root.scrollIntoView({ block: 'center' });
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            let position = 0, first, last;
            while (walker.nextNode()) {
                const node = walker.currentNode, stop = position + node.length;
                if (!first && ${start} >= position && ${start} < stop) first = [node, ${start} - position];
                if (${end} > position && ${end} <= stop) { last = [node, ${end} - position]; break; }
                position = stop;
            }
            const range = document.createRange();
            range.setStart(...first); range.setEnd(...last);
            const selection = document.getSelection();
            selection.removeAllRanges(); selection.addRange(range);
            document.dispatchEvent(new Event('pointerup'));
        })()`);
        await delay(30);
        assert.equal(await evaluate('document.querySelector("[data-highlight-action]").disabled'), false);
    };
    const apply = async color => {
        await evaluate(`document.querySelector('[data-highlight-action="${color}"]').click()`);
        await delay(30);
    };
    const marked = target => evaluate(`Array.from(document.querySelectorAll('[data-highlight-target="${target}"] mark')).map(mark => [mark.textContent, mark.dataset.highlightColor])`);
    for (const [subject, source] of [['history', history], ['maths', defaultMaths]]) {
        const lesson = structuredClone(source);
        lesson.id = 'presentation-shared';
        if (subject === 'history') {
            lesson.chunks = Array.from({ length: 12 }, (_, index) => structuredClone(source.chunks[index % source.chunks.length]));
            lesson.timeline = [
                { chunk: 2, year: 1781, label: 'Josef II.' },
                { chunk: 0, year: 1740, label: 'Marie Terezie', lifespan: { birth: 1717, death: 1780 } },
                { chunk: 1, year: 1740, label: 'Další událost' }
            ];
        }
        const learningTarget = subject === 'history' ? 'chunks.0.sentences' : 'examples.0.prompt';
        const learningText = subject === 'history' ? lesson.chunks[0].sentences.join(' ') : lesson.examples[0].prompt;
        lesson.highlights = [
            { target: 'original.0.text', quote: lesson.original[0].text.slice(0, 8), color: 'yellow' },
            { target: learningTarget, quote: learningText.slice(0, 8), color: 'green' }
        ];
        if (subject === 'history') lesson.highlights.push({
            target: 'original.3.text', quote: lesson.corrections[0].quote, color: 'blue'
        });
        const file = path.join(directory, `${subject}.html`);
        fs.writeFileSync(file, renderLesson(subject, lesson));
        await client.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
        await client.send('Page.navigate', { url: pathToFileURL(file).href });
        await ready();
        assert.equal(await evaluate('document.getElementById("highlight-warning").hidden'), true, 'subjects have isolated highlight namespaces');
        assert.deepEqual(await marked('original.0.text'), [[lesson.original[0].text.slice(0, 8), 'yellow']]);
        assert.equal(await evaluate('document.getElementById("learning-progress").hidden'), true);
        assert.equal(await evaluate('document.getElementById("highlight-tools").hidden'), false);
        await select('original.0.text', 2, 6);
        await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'h', code: 'KeyH', altKey: true, modifiers: 1 });
        assert.equal(await evaluate('document.activeElement.dataset.highlightAction'), 'yellow', 'Alt+H focuses marker controls');
        await apply('blue');
        assert.deepEqual(await marked('original.0.text'), [
            [lesson.original[0].text.slice(0, 2), 'yellow'], [lesson.original[0].text.slice(2, 6), 'blue'],
            [lesson.original[0].text.slice(6, 8), 'yellow']
        ]);
        await select('original.0.text', 0, 8);
        await apply('remove');
        assert.deepEqual(await marked('original.0.text'), [], 'removal masks authored highlights');
        const original = await evaluate('Array.from(document.querySelectorAll(".original-text")).map(item => item.textContent)');
        assert.deepEqual(original, lesson.original.map(section => section.text));
        assert.equal(await evaluate('document.getElementById("highlight-status").textContent.includes("Uloženo")'), true);
        if (subject === 'history') {
            assert.equal(await evaluate(`(() => {
                const button = document.querySelector('#original-content .correction');
                const hasMark = !!button.querySelector('mark');
                button.click();
                return hasMark && document.getElementById('definition').matches(':popover-open');
            })()`), true, 'authored highlights preserve correction listeners');
            await evaluate('document.getElementById("definition-close").click()');
            await evaluate(`(() => {
                const roots = document.querySelectorAll('[data-highlight-target="original.6.text"]');
                const range = document.createRange();
                range.setStart(roots[0], 0); range.setEnd(roots[1], roots[1].childNodes.length);
                const selection = document.getSelection();
                selection.removeAllRanges(); selection.addRange(range);
            })()`);
            await delay(30);
            await apply('green');
            assert.equal(await evaluate(`Array.from(document.querySelectorAll('[data-highlight-target="original.6.text"]')).every(root =>
                Array.from(root.querySelectorAll('mark')).map(mark => mark.textContent).join('') === root.textContent)`),
            true, 'selection spanning styled original paragraphs is highlighted without changing separators');
        }
        await tab('learning');
        const total = subject === 'history' ? lesson.chunks.length : lesson.examples.length;
        assert.equal(await evaluate('document.getElementById("learning-counter").textContent'), `0/${total} Prozkoumáno`);
        assert.equal(await evaluate(`Array.from(document.querySelectorAll('.explored-control')).every(label =>
            label.textContent === 'Prozkoumáno' && label.querySelector('input[type="checkbox"]')?.checked === false)`), true);
        await evaluate('Array.from(document.querySelectorAll(".explored-control")).slice(0, 3).forEach(button => button.click())');
        assert.equal(await evaluate('document.getElementById("learning-counter").textContent'), `3/${total} Prozkoumáno`);
        assert.equal(await evaluate('document.querySelectorAll(".learning-segment[data-explored=true]").length'), 3);
        assert.equal(await evaluate('document.querySelectorAll(".explored-control input:checked").length'), 3);
        await evaluate('document.querySelector(".explored-control").click(); window.scrollTo(0, document.body.scrollHeight)');
        assert.equal(await evaluate('document.getElementById("learning-counter").textContent'), `2/${total} Prozkoumáno`);
        await evaluate('document.querySelector(".explored-control input").focus()');
        await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
        await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
        assert.equal(await evaluate('document.querySelector(".explored-control input").checked'), true, 'completion checkbox is keyboard-operable');
        await evaluate('document.querySelector(".explored-control").click(); window.scrollTo(0, document.body.scrollHeight)');
        assert.equal(await evaluate('document.getElementById("learning-progress").getBoundingClientRect().top >= 0'), true);
        assert.deepEqual(await marked(learningTarget), [[learningText.slice(0, 8), 'green']]);
        await select(learningTarget, 0, 12);
        await apply('yellow');
        assert.deepEqual(await marked(learningTarget), [[learningText.slice(0, 12), 'yellow']]);
        assert.equal(await evaluate(`(() => {
            const button = Array.from(document.querySelectorAll('#learning-content .term')).find(button =>
                button.checkVisibility() && button.closest('[data-highlight-target]')?.dataset.highlightTarget !== '${learningTarget}');
            window.markedDefinitionButton = button;
            const range = document.createRange();
            range.selectNodeContents(button);
            const selection = document.getSelection();
            selection.removeAllRanges(); selection.addRange(range);
            return !!button;
        })()`), true);
        await delay(30);
        await apply('blue');
        assert.equal(await evaluate(`(() => {
            const button = window.markedDefinitionButton;
            const mark = button.querySelector('mark');
            button.click();
            return mark?.dataset.highlightColor === 'blue' &&
                document.getElementById('definition').matches(':popover-open');
        })()`), true, 'child markers preserve glossary button identity and listeners');
        await evaluate('document.getElementById("definition-close").click()');
        if (process.env.TUTOR_SCREENSHOT_DIRECTORY) {
            await evaluate(`document.documentElement.dataset.theme = 'light';
                document.getElementById('highlight-tools').open = false;
                window.scrollTo(0, 0); document.querySelector('#learning-content .hint-toggle').click();
                document.getAnimations().forEach(animation => animation.finish());`);
            const screenshot = await client.send('Page.captureScreenshot', { format: 'png' });
            fs.mkdirSync(process.env.TUTOR_SCREENSHOT_DIRECTORY, { recursive: true });
            fs.writeFileSync(path.join(process.env.TUTOR_SCREENSHOT_DIRECTORY, `${subject}-learning-presentation.png`),
                Buffer.from(screenshot.data, 'base64'));
        }
        await tab('quiz');
        assert.equal(await evaluate('document.getElementById("highlight-tools").hidden && document.getElementById("learning-progress").hidden'), true);
        await tab('learning');
        assert.equal(await evaluate('document.getElementById("learning-counter").textContent'), `2/${total} Prozkoumáno`);
        if (subject === 'history') {
            assert.equal(await evaluate(`Array.from(document.querySelectorAll('.timeline-node')).every(button =>
                !/^\\d/.test(button.textContent) && /^\\d/.test(button.getAttribute('aria-label')))`), true,
            'timeline labels omit repeated years but retain them in accessible names');
            assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".timeline-year")).map(row => Number(row.dataset.year))'),
                [1717, 1740, 1780, 1781]);
            assert.equal(await evaluate('document.querySelector(".timeline-lifespan")'), null, 'lifespan brackets are not rendered');
            assert.equal(await evaluate('document.querySelector(".timeline-node").getAttribute("aria-label")'),
                '1740: Marie Terezie; život: 1717–1780', 'lifespan information remains accessible');
            assert.equal(await evaluate(`(() => {
                const rail = document.querySelector('.learning-timeline').getBoundingClientRect();
                const cards = document.getElementById('learning-content').getBoundingClientRect();
                const glossary = document.getElementById('glossary-toggle').getBoundingClientRect();
                return rail.left >= cards.right && rail.right <= glossary.left;
            })()`), true, 'timeline is to the right and reserves glossary space');
            await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
            await evaluate(`document.querySelector('.timeline-node[aria-controls="learning-chunk-2"]').click()`);
            assert.equal(await evaluate(`(() => {
                const card = document.getElementById('learning-chunk-2');
                return document.activeElement === card && card.getBoundingClientRect().top >=
                    document.getElementById('page-header').getBoundingClientRect().bottom &&
                    document.querySelector('.timeline-node[aria-controls="learning-chunk-2"]').hasAttribute('aria-current');
            })()`), true, 'reduced-motion timeline navigation focuses an unobscured card');
            await client.send('Emulation.setEmulatedMedia', { features: [] });
            await evaluate('document.getElementById("timeline-details").open = false');
            await evaluate('document.querySelector(".timeline-year-link").click()');
            assert.equal(await evaluate(`document.getElementById('timeline-details').open &&
                document.activeElement.classList.contains('timeline-node')`), true,
            'a compact year with multiple events expands the choices and focuses the first');
            await evaluate('document.getElementById("timeline-details").open = false');
            await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
            await evaluate('document.querySelector(".timeline-year[data-year=\\"1781\\"] .timeline-year-link").click()');
            assert.equal(await evaluate(`!document.getElementById('timeline-details').open &&
                document.activeElement.id === 'learning-chunk-2'`), true,
            'a compact year with one event navigates without expanding the rail');
            await evaluate('document.getElementById("timeline-details").open = true');
            await client.send('Emulation.setEmulatedMedia', { features: [] });
        } else {
            assert.equal(await evaluate('document.querySelector(".learning-timeline") === null'), true, 'maths has no timeline or reserved rail');
        }
        for (const theme of ['light', 'dark']) {
            await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
            assert.equal(await evaluate(`(async () => {
                const canvas = document.createElement('canvas');
                canvas.width = 120; canvas.height = 32;
                const context = canvas.getContext('2d');
                const rgb = values => values.slice(0, 3).map(n => {
                    n /= 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
                }).reduce((sum, n, i) => sum + n * [.2126, .7152, .0722][i], 0);
                for (const color of ['yellow', 'blue', 'green']) {
                    const marker = document.querySelector('mark[data-highlight-color="' + color + '"]') ||
                        document.querySelector('[data-highlight-action="' + color + '"]');
                    const style = getComputedStyle(marker);
                    context.fillStyle = style.color;
                    context.fillRect(0, 0, 120, 32);
                    const ink = rgb([...context.getImageData(0, 0, 1, 1).data]);
                    context.fillStyle = '#fff';
                    context.fillRect(0, 0, 120, 32);
                    const ancestors = [];
                    for (let element = marker; element; element = element.parentElement) ancestors.push(element);
                    ancestors.reverse().forEach(element => {
                        context.fillStyle = getComputedStyle(element).backgroundColor;
                        context.fillRect(0, 0, 120, 32);
                    });
                    if (marker.tagName === 'MARK') {
                        const image = new Image();
                        image.src = style.backgroundImage.slice(5, -2);
                        await image.decode();
                        context.drawImage(image, 0, 0, 120, 32);
                    }
                    const pixels = context.getImageData(0, 0, 120, 32).data;
                    for (let index = 0; index < pixels.length; index += 4) {
                        const paper = rgb([...pixels.slice(index, index + 3)]);
                        if ((Math.max(ink, paper) + .05) / (Math.min(ink, paper) + .05) < 4.5) return false;
                    }
                }
                return true;
            })()`), true, `${subject}/${theme}: highlighted text meets 4.5:1 contrast`);
        }
        await client.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false });
        // Viewport overrides return before media-query change callbacks run.
        await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
        if (subject === 'history') {
            assert.equal(await evaluate('document.getElementById("timeline-details").open'), false, 'mobile timeline starts collapsed');
            assert.equal(await evaluate('Math.abs(document.getElementById("learning-content").getBoundingClientRect().width - document.getElementById("learning").getBoundingClientRect().width) < 1'), true);
        }
        await select(learningTarget, 0, 4);
        assert.equal(await evaluate(`(() => {
            const panel = document.querySelector('.highlight-panel').getBoundingClientRect();
            const buttons = [...document.querySelectorAll('[data-highlight-action]')].map(button => button.getBoundingClientRect());
            return panel.left >= 0 && panel.right <= innerWidth && panel.top >= 0 && panel.bottom <= innerHeight &&
                panel.height < 65 && buttons.length === 4 && buttons.every(button =>
                    Math.abs(button.top - buttons[0].top) < 1 && button.height >= 44 && button.right <= panel.right) &&
                document.documentElement.scrollWidth <= innerWidth;
        })()`), true, 'marker palette fits a 320px screen');
        await apply('green');
        const stored = await evaluate(`sessionStorage.getItem('tutor-highlights:v1:${subject}:${lesson.id}')`);
        await client.send('Page.reload');
        await ready();
        assert.deepEqual(await marked('original.0.text'), [], 'authored removal survives reload');
        assert.deepEqual(await marked(learningTarget), [[learningText.slice(0, 4), 'green'], [learningText.slice(4, 12), 'yellow']]);
        assert.equal(await evaluate(`sessionStorage.getItem('tutor-highlights:v1:${subject}:${lesson.id}')`), stored);
        await tab('learning');
        assert.equal(await evaluate('document.getElementById("learning-counter").textContent'), `0/${total} Prozkoumáno`);
        await select(learningTarget, 0, 2);
        await evaluate('window.savedSetItem = Storage.prototype.setItem; Storage.prototype.setItem = function() { throw new DOMException("Full", "QuotaExceededError"); }');
        await apply('blue');
        assert.equal(await evaluate('!document.getElementById("highlight-warning").hidden && document.getElementById("highlight-status").textContent.includes("není uložená")'), true);
        assert.equal(await evaluate(`sessionStorage.getItem('tutor-highlights:v1:${subject}:${lesson.id}')`), stored, 'write failure leaves stored data untouched');
        await evaluate('Storage.prototype.setItem = window.savedSetItem');
        await evaluate(`sessionStorage.setItem('tutor-highlights:v1:${subject}:${lesson.id}', '{"version":1,"edits":[{"target":"original.0.text","text":"outdated","ranges":[]}]}')`);
        await client.send('Page.reload');
        await ready();
        assert.equal(await evaluate('!document.getElementById("highlight-warning").hidden'), true, 'outdated source is reported');
        assert.deepEqual(await marked('original.0.text'), [[lesson.original[0].text.slice(0, 8), 'yellow']], 'outdated child edits do not change authors or source');
        assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".original-text")).map(item => item.textContent)'), original);
        const invalid = await evaluate(`sessionStorage.getItem('tutor-highlights:v1:${subject}:${lesson.id}')`);
        await select('original.0.text', 0, 3);
        await apply('blue');
        assert.equal(await evaluate(`sessionStorage.getItem('tutor-highlights:v1:${subject}:${lesson.id}')`), invalid, 'new edits never overwrite unreadable existing records');
        const denied = await client.send('Page.addScriptToEvaluateOnNewDocument', {
            source: 'Storage.prototype.getItem = function() { throw new DOMException("Denied", "SecurityError"); };'
        });
        await client.send('Page.reload');
        await ready();
        assert.equal(await evaluate('!document.getElementById("highlight-warning").hidden && document.getElementById("highlight-warning").textContent.includes("nelze načíst")'), true, 'storage read denial is reported without breaking source rendering');
        assert.deepEqual(await marked('original.0.text'), [[lesson.original[0].text.slice(0, 8), 'yellow']]);
        await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: denied.identifier });
        if (subject === 'history') {
            delete lesson.timeline;
            fs.writeFileSync(file, renderLesson(subject, lesson));
            await client.send('Page.reload');
            await ready();
            await tab('learning');
            assert.equal(await evaluate('document.querySelector(".learning-timeline") === null && !document.getElementById("learning").classList.contains("has-timeline")'), true, 'history can intentionally omit timeline');
        }
        const other = { ...lesson, id: 'presentation-other' };
        const otherFile = path.join(directory, `${subject}-other.html`);
        fs.writeFileSync(otherFile, renderLesson(subject, other));
        await client.send('Page.navigate', { url: pathToFileURL(otherFile).href });
        await ready();
        assert.equal(await evaluate('document.getElementById("highlight-warning").hidden'), true, 'different lessons have independent highlight records');
        assert.deepEqual(await marked('original.0.text'), [[lesson.original[0].text.slice(0, 8), 'yellow']]);
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('rough translucent markers wrap with visual spacing without changing copied text', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification'
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    for (const [subject, source] of [['history', history], ['maths', defaultMaths]]) {
        const lesson = structuredClone(source);
        const learningTarget = subject === 'history' ? 'chunks.0.sentences' : 'examples.0.prompt';
        const learningText = subject === 'history' ? lesson.chunks[0].sentences.join(' ') : lesson.examples[0].prompt;
        lesson.highlights = lesson.original.slice(0, 3).map((section, index) => ({
            target: `original.${index}.text`, quote: section.text, color: ['yellow', 'blue', 'green'][index]
        }));
        lesson.highlights.push({ target: learningTarget, quote: learningText, color: 'green' });
        const file = path.join(directory, `${subject}-rough-markers.html`);
        fs.writeFileSync(file, renderLesson(subject, lesson));
        await client.send('Page.navigate', { url: pathToFileURL(file).href });
        for (let attempt = 0; attempt < 100; attempt++) {
            if (await evaluate(`document.getElementById('topic')?.textContent === ${JSON.stringify(lesson.topic)}`)) break;
            await delay(20);
        }
        await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
        for (const width of [320, 1024]) {
            await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
            for (const theme of ['light', 'dark']) {
                await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
                for (const tab of ['original', 'learning']) {
                    await evaluate(`window.switchTutorTab('${tab}')`);
                    const target = tab === 'original' ? 'original.0.text' : learningTarget;
                    const expected = tab === 'original' ? lesson.original[0].text : learningText;
                    const result = await evaluate(`(async () => {
                        const root = document.querySelector('[data-highlight-target="${target}"]');
                        const marks = [...root.querySelectorAll('mark')];
                        const style = getComputedStyle(marks[0]);
                        const image = new Image();
                        image.src = style.backgroundImage.slice(5, -2);
                        await image.decode();
                        const canvas = document.createElement('canvas');
                        canvas.width = 120; canvas.height = 32;
                        const context = canvas.getContext('2d');
                        context.drawImage(image, 0, 0, 120, 32);
                        const pixels = context.getImageData(0, 0, 120, 32).data;
                        const alpha = Array.from(pixels).filter((_, index) => index % 4 === 3);
                        const edges = Array.from({ length: 32 }, (_, row) => {
                            for (let x = 0; x < 120; x++) if (pixels[(row * 120 + x) * 4 + 3] > 40) return x;
                        }).filter(x => x !== undefined);
                        const range = document.createRange();
                        range.selectNodeContents(root);
                        const selection = window.getSelection();
                        selection.removeAllRanges(); selection.addRange(range);
                        const copy = selection.toString();
                        selection.removeAllRanges();
                        return { text: root.textContent, copy, wraps: marks.some(mark => mark.getClientRects().length > 1),
                            alpha: Math.max(...alpha), transparent: Math.min(...alpha) === 0,
                            rough: new Set(edges).size > 1, opacity: style.opacity,
                            padding: parseFloat(style.paddingLeft) / parseFloat(style.fontSize),
                            margin: parseFloat(style.marginLeft) / parseFloat(style.fontSize),
                            decoration: style.boxDecorationBreak, overflow: document.documentElement.scrollWidth > innerWidth };
                    })()`);
                    assert.equal(result.text, expected);
                    assert.equal(result.copy, expected, `${subject}/${tab}: visual gaps do not alter copied text`);
                    assert.ok(result.alpha > 40 && result.alpha < 128 && result.transparent && result.rough,
                        `the embedded stroke is translucent with uneven edges: ${JSON.stringify(result)}`);
                    assert.equal(result.opacity, '1', 'only the marker ink is translucent, not its text');
                    assert.ok(Math.abs(result.padding - .12) < .001 && Math.abs(result.margin - .04) < .001,
                        'markers add small visual breathing room');
                    assert.equal(result.decoration, 'clone', 'each wrapped line gets a complete marker stroke');
                    assert.equal(result.overflow, false);
                    if (width === 320 && tab === 'original') assert.equal(result.wraps, true, 'long highlights wrap naturally');
                    await capture(`${subject}-rough-marker-${tab}-${theme}-${width}`);
                }
            }
        }
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('learning cards prefer the mouse and fall back to the topmost card', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification'
}, async t => {
    const { directory, client, evaluate, exceptions, network } = await openBrowser(t);
    const frame = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    const current = () => evaluate(`(() => {
        const top = document.getElementById('page-header').getBoundingClientRect().height + 16;
        const cards = [...document.querySelectorAll('[data-learning-card]')];
        return {
            active: cards.filter(card => card.dataset.timelineActive === 'true').map(card => card.id),
            segment: document.querySelector('.learning-segment[aria-current]')?.getAttribute('aria-controls'),
            timeline: [...document.querySelectorAll('.timeline-node[aria-current]')].map(button => button.getAttribute('aria-controls')),
            topmost: (cards.find(card => card.getBoundingClientRect().bottom > top) || cards.at(-1)).id
        };
    })()`);
    for (const [subject, lesson] of [['history', history], ['maths', defaultMaths]]) {
        const file = path.join(directory, `${subject}-mouse.html`);
        fs.writeFileSync(file, renderLesson(subject, lesson));
        await client.send('Page.navigate', { url: pathToFileURL(file).href });
        for (let attempt = 0; attempt < 100; attempt++) {
            if (await evaluate(`document.getElementById('topic')?.textContent === ${JSON.stringify(lesson.topic)}`)) break;
            await delay(20);
        }
        await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
        await client.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
        await evaluate(`window.switchTutorTab('learning')`);
        await evaluate(`document.querySelectorAll('[data-learning-card]').forEach(card => card.style.minHeight = '300px');
            window.scrollTo(0, 0); window.dispatchEvent(new Event('blur'))`);
        await frame();
        let state = await current();
        assert.deepEqual(state.active, [state.topmost], `${subject}: no mouse uses the topmost card`);
        const position = await evaluate(`(() => {
            const cards = [...document.querySelectorAll('[data-learning-card]')];
            const top = document.getElementById('page-header').getBoundingClientRect().height + 16;
            window.scrollBy(0, cards[1].getBoundingClientRect().top - top - 150);
            const bounds = cards[1].getBoundingClientRect();
            return { x: bounds.left + 70, y: bounds.top + 65, id: cards[1].id };
        })()`);
        await frame();
        await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: position.x, y: position.y });
        await frame();
        state = await current();
        assert.notEqual(state.topmost, position.id, 'the hovered card is not the topmost card');
        assert.deepEqual(state.active, [position.id], `${subject}: mouse selects the whole card`);
        assert.equal(state.segment, position.id, 'progress follows the mouse');
        if (subject === 'history') assert.ok(state.timeline.length && state.timeline.every(id => id === position.id),
            'timeline follows the mouse');
        await evaluate(`(() => {
            const cards = [...document.querySelectorAll('[data-learning-card]')];
            window.scrollBy(0, cards[2].getBoundingClientRect().top - cards[1].getBoundingClientRect().top);
        })()`);
        await frame();
        const third = await evaluate(`document.querySelectorAll('[data-learning-card]')[2].id`);
        state = await current();
        assert.notEqual(state.topmost, third);
        assert.deepEqual(state.active, [third], `${subject}: scroll rechecks a stationary mouse`);
        assert.equal(state.segment, third);
        const gap = await evaluate(`document.getElementById(${JSON.stringify(third)}).getBoundingClientRect().top - 16`);
        await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: position.x, y: gap });
        await frame();
        state = await current();
        assert.deepEqual(state.active, [state.topmost], `${subject}: gaps between cards use the fallback`);
        await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: position.y });
        await frame();
        state = await current();
        assert.deepEqual(state.active, [state.topmost], `${subject}: outside cards falls back immediately`);
        await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: position.x, y: position.y });
        await evaluate(`document.getElementById(${JSON.stringify(third)}).style.transform = 'translateX(1000px)';
            window.dispatchEvent(new Event('resize'))`);
        await frame();
        state = await current();
        assert.deepEqual(state.active, [state.topmost], `${subject}: resize rechecks the card under a stationary mouse`);
        await evaluate(`document.getElementById(${JSON.stringify(third)}).style.transform = '';
            window.dispatchEvent(new Event('resize'))`);
        await frame();
        assert.deepEqual((await current()).active, [third], `${subject}: resize restores mouse precedence`);
        await evaluate(`window.switchTutorTab('original')`);
        await evaluate(`window.switchTutorTab('learning')`);
        await evaluate(`window.dispatchEvent(new Event('resize'))`);
        await frame();
        state = await current();
        assert.equal(state.segment, state.active[0], `${subject}: tab switching keeps selection synchronized`);
        await evaluate(`(() => {
            const bounds = document.getElementById(${JSON.stringify(third)}).getBoundingClientRect();
            window.scrollBy(0, bounds.top - ${position.y - 65});
        })()`);
        await frame();
        await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: -1, y: -1 });
        await frame();
        state = await current();
        assert.deepEqual(state.active, [state.topmost], `${subject}: leaving the viewport clears the mouse`);
        await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: position.x, y: position.y });
        await evaluate(`document.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }))`);
        state = await current();
        assert.deepEqual(state.active, [state.topmost], `${subject}: touch clears stale mouse selection`);
        await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: position.x, y: position.y });
        await evaluate(`window.dispatchEvent(new Event('blur'))`);
        state = await current();
        assert.deepEqual(state.active, [state.topmost], `${subject}: window blur clears stale mouse selection`);
        assert.equal(await evaluate('document.querySelectorAll(".explored-control input:checked").length'), 0);
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('learning navigation, completion tones and timeline scrolling stay coordinated', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification'
}, async t => {
    const { directory, client, evaluate, exceptions, network } = await openBrowser(t);
    const frame = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    const presentation = () => evaluate(`(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const context = canvas.getContext('2d');
        const rgb = color => {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        const card = document.querySelector('[data-learning-card]');
        const segment = document.querySelector('.learning-segment');
        const bar = document.getElementById('learning-segments');
        return { color: rgb(getComputedStyle(segment, '::before').backgroundColor),
            accent: rgb(getComputedStyle(bar).getPropertyValue('--subject-accent')),
            text: rgb(getComputedStyle(card.querySelector('.hint-prompt')).color),
            background: rgb(getComputedStyle(card).backgroundColor),
            opacity: getComputedStyle(card).opacity,
            intensity: parseFloat(bar.style.getPropertyValue('--completion-intensity')) };
    })()`);
    const distance = (a, b) => a.reduce((sum, value, index) => sum + (value - b[index]) ** 2, 0);
    const luminance = rgb => rgb.map(value => {
        value /= 255;
        return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
    }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
    for (const [subject, lesson] of [['history', history], ['maths', defaultMaths]]) {
        const file = path.join(directory, `${subject}-navigation.html`);
        fs.writeFileSync(file, renderLesson(subject, lesson));
        await client.send('Page.navigate', { url: pathToFileURL(file).href });
        for (let attempt = 0; attempt < 100; attempt++) {
            if (await evaluate('typeof window.switchTutorTab === "function"')) break;
            await delay(20);
        }
        await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
        await client.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 620, deviceScaleFactor: 1, mobile: false });
        await evaluate('window.switchTutorTab("learning")');
        await frame();
        const total = await evaluate('document.querySelectorAll("[data-learning-card]").length');
        assert.equal(await evaluate(`(() => {
            const bar = document.getElementById('learning-segments');
            const counter = document.getElementById('learning-counter');
            return bar.getAttribute('role') === 'navigation' && counter.getAttribute('role') === 'progressbar' &&
                Number(counter.getAttribute('aria-valuemax')) === ${total} &&
                counter.getAttribute('aria-valuetext') === \`0/${total} Prozkoumáno\` &&
                counter.querySelector('.counter-label').getBoundingClientRect().width <= 1 &&
                [...bar.children].every(button => button.tagName === 'BUTTON' &&
                    button.getAttribute('aria-label').length > 0 && button.getAttribute('aria-controls') &&
                    !button.closest('[role="progressbar"]') && button.getBoundingClientRect().width >= 15 &&
                    button.getBoundingClientRect().height >= 44);
        })()`), true, `${subject}: segments are accessible navigation with separate progress semantics and a numeric-only visible counter at 1024px`);
        await evaluate('document.querySelector(".learning-segment:last-child").focus()');
        await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
        await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
        await frame();
        assert.deepEqual(await evaluate(`(() => {
            const segment = document.querySelector('.learning-segment:last-child');
            const card = document.getElementById(segment.getAttribute('aria-controls'));
            return { focused: document.activeElement === card, current: segment.getAttribute('aria-current'),
                unobscured: card.getBoundingClientRect().top >= document.getElementById('page-header').getBoundingClientRect().bottom,
                completed: document.querySelectorAll('.explored-control input:checked').length };
        })()`), { focused: true, current: 'step', unobscured: true, completed: 0 },
        `${subject}: keyboard segment navigation focuses an unobscured card without completing it`);
        if (subject === 'history') {
            assert.equal(await evaluate(`(() => {
                const rail = document.querySelector('.learning-timeline');
                const row = document.querySelector('.timeline-year[data-year="1648"]').getBoundingClientRect();
                const bounds = rail.getBoundingClientRect();
                const title = rail.querySelector('details').getBoundingClientRect();
                return rail.scrollTop > 0 && row.top >= title.bottom && row.bottom <= bounds.top + rail.clientHeight + 1 &&
                    Math.abs(title.top - bounds.top) < 1 && rail.querySelector('.timeline-title').checkVisibility() &&
                    document.querySelector('.timeline-year[data-year="1552"]').getBoundingClientRect().height <= 28 &&
                    !rail.querySelector('.timeline-lifespan') &&
                    [...rail.querySelectorAll('.timeline-year')].every(year => getComputedStyle(year).borderLeftWidth === '0px') &&
                    getComputedStyle(document.getElementById('timeline-track'), '::before').width === '2px' &&
                    [...rail.querySelectorAll('.timeline-year')].every(year =>
                        (getComputedStyle(year, '::before').content !== 'none') === !!year.querySelector('.timeline-node')) &&
                    [...rail.querySelectorAll('.timeline-node')].every(button => getComputedStyle(button, '::before').content === 'none');
            })()`), true, 'the clean timeline pins its title above visible selected years');
            const scroll = await evaluate('window.scrollY');
            await evaluate('document.querySelector(".learning-timeline").scrollTop = 0; window.dispatchEvent(new Event("resize"))');
            await frame();
            assert.equal(await evaluate('window.scrollY'), scroll, 'revealing a timeline year never scrolls the lesson page');
            assert.equal(await evaluate('document.querySelector(".learning-timeline").scrollTop > 0'), true);
            await evaluate('document.getElementById("timeline-details").open = false');
            await frame();
            assert.equal(await evaluate(`(() => {
                const rail = document.querySelector('.learning-timeline');
                const row = document.querySelector('.timeline-year[data-year="1648"]').getBoundingClientRect();
                const title = rail.querySelector('details').getBoundingClientRect();
                return row.top >= title.bottom && rail.querySelector('.timeline-title').checkVisibility() &&
                    Math.abs(title.top - rail.getBoundingClientRect().top) < 1 &&
                    row.bottom <= rail.getBoundingClientRect().top + rail.clientHeight + 1 && row.height <= 48;
            })()`), true, 'compact timeline retains its pinned title and reveals the active year below it');
            const down = await evaluate('document.querySelector(".learning-timeline").scrollTop');
            await evaluate('document.querySelector(".learning-segment").click()');
            await frame();
            assert.equal(await evaluate(`(() => {
                const rail = document.querySelector('.learning-timeline');
                const row = document.querySelector('.timeline-year[data-year="1575"]').getBoundingClientRect();
                return rail.scrollTop < ${down} && row.top >= rail.querySelector('details').getBoundingClientRect().bottom &&
                    row.bottom <= rail.getBoundingClientRect().top + rail.clientHeight + 1;
            })()`), true, 'timeline scrolls upward when returning to an earlier card');
            await evaluate('document.getElementById("timeline-details").open = true');
            await frame();
            await evaluate('document.querySelector(".learning-segment:last-child").click()');
            await frame();
            await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
            await frame();
            await evaluate('document.querySelector(".timeline-year[data-year=\\"1617\\"] .timeline-node").click()');
            for (let attempt = 0; attempt < 80; attempt++) {
                await frame();
                if (await evaluate('Math.abs(document.getElementById("learning-chunk-0").getBoundingClientRect().top - document.getElementById("page-header").getBoundingClientRect().height - 16) < 2')) break;
            }
            await evaluate('window.dispatchEvent(new Event("resize"))');
            await frame();
            const selectedYear = await evaluate(`(() => {
                const rail = document.querySelector('.learning-timeline');
                const row = document.querySelector('.timeline-year[data-year="1617"]').getBoundingClientRect();
                const card = document.getElementById('learning-chunk-0').getBoundingClientRect();
                return { aligned: Math.abs(card.top - document.getElementById('page-header').getBoundingClientRect().height - 16) < 2,
                    top: row.top, bottom: row.bottom, viewTop: rail.querySelector('details').getBoundingClientRect().bottom,
                    viewBottom: rail.getBoundingClientRect().top + rail.clientHeight };
            })()`);
            assert.ok(selectedYear.aligned && selectedYear.top >= selectedYear.viewTop &&
                selectedYear.bottom <= selectedYear.viewBottom + 1,
            `a specifically selected year survives smooth navigation and visibility updates: ${JSON.stringify(selectedYear)}`);
            await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
            await frame();
        }
        for (const theme of ['light', 'dark']) {
            await evaluate(`document.documentElement.dataset.theme = '${theme}';
                document.querySelectorAll('.explored-control input:checked').forEach(input => input.click());
                document.querySelector('.learning-segment').click();`);
            await frame();
            const unread = await presentation();
            await evaluate('document.querySelector(".explored-control").click()');
            const low = await presentation();
            assert.notDeepEqual(low.text, unread.text, `${subject}/${theme}: explored text becomes subdued`);
            assert.equal(low.opacity, '1', 'card controls and marker colors are not faded');
            const a = luminance(low.text), b = luminance(low.background);
            assert.ok((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5,
                `${subject}/${theme}: subdued text retains readable contrast`);
            assert.ok(Math.abs(low.intensity - (30 + 70 / total)) < .001);
            await evaluate(`Array.from(document.querySelectorAll('.explored-control')).slice(1, ${Math.ceil(total / 2)}).forEach(label => label.click())`);
            const middle = await presentation();
            await evaluate('document.querySelectorAll(".explored-control input:not(:checked)").forEach(input => input.click())');
            const full = await presentation();
            assert.ok(distance(low.color, full.accent) > distance(middle.color, full.accent),
                `${subject}/${theme}: completed boxes strengthen as overall completion grows`);
            assert.deepEqual(full.color, full.accent, `${subject}/${theme}: full completion uses the full subject color`);
            assert.equal(full.intensity, 100);
            assert.equal(await evaluate('Number(document.getElementById("learning-counter").getAttribute("aria-valuenow"))'), total);
            await evaluate('document.querySelector(".explored-control").click()');
            const restored = await presentation();
            assert.deepEqual(restored.text, unread.text, 'unchecking restores the original text presentation');
            assert.deepEqual(restored.color, unread.color, 'unchecked boxes return to neutral');
        }
        await client.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false });
        await frame();
        await evaluate('document.querySelector(".learning-segment:last-child").click()');
        await frame();
        assert.equal(await evaluate(`(() => {
            const bar = document.getElementById('learning-segments');
            const button = bar.lastElementChild.getBoundingClientRect();
            const bounds = bar.getBoundingClientRect();
            return (bar.scrollWidth <= bar.clientWidth || bar.scrollLeft > 0) && button.left >= bounds.left - 1 &&
                button.right <= bounds.left + bar.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth;
        })()`), true, `${subject}: the active segment stays visible in the narrow scrollable strip`);
        if (subject === 'history') {
            assert.equal(await evaluate('document.getElementById("timeline-details").open'), false, 'mobile navigation does not open the timeline');
            await evaluate('document.getElementById("timeline-details").open = true');
            await frame();
            assert.equal(await evaluate(`(() => {
                const track = document.getElementById('timeline-track');
                const row = document.querySelector('.timeline-year[data-year="1648"]').getBoundingClientRect();
                const top = track.getBoundingClientRect().top;
                return track.scrollTop > 0 && row.top >= top && row.bottom <= top + track.clientHeight + 1;
            })()`), true, 'expanded mobile timeline scrolls its own track to the active year');
        }
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('legacy offline pages download complete lessons without upgrading their contracts', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 60000
}, async t => {
    const browser = await openBrowser(t);
    const legacyHistory = structuredClone(history);
    legacyHistory.version = 1;
    delete legacyHistory.subject;
    delete legacyHistory.language;
    delete legacyHistory.subtitle;
    legacyHistory.questions.forEach(question => { delete question.assessment; });
    const legacyMaths = mathsLesson();
    legacyMaths.version = 2;
    delete legacyMaths.subtitle;
    legacyMaths.exercises.forEach(exercise => exercise.steps.forEach(step => { delete step.assessment; }));
    for (const [subject, lesson] of [['history', legacyHistory], ['maths', legacyMaths]]) {
        const file = path.join(browser.directory, `${subject}-legacy.html`);
        fs.writeFileSync(file, renderLesson(subject, lesson));
        await browser.client.send('Page.navigate', { url: pathToFileURL(file).href });
        for (let attempt = 0; attempt < 100; attempt++) {
            if (await browser.evaluate(`document.getElementById('topic')?.textContent === ${JSON.stringify(lesson.topic)}`)) break;
            await delay(50);
        }
        assert.equal(await browser.evaluate(`document.getElementById('topic').textContent`), lesson.topic);
        await browser.evaluate(`window.switchTutorTab('quiz')`, true);
        await checkExport({ ...browser, subject, lesson });
    }
    assert.deepEqual(browser.exceptions, []);
    assert.deepEqual(browser.network, []);
});

test('wide screens use the 1400px shell with a readable measure, compact header and two-column answers', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 60000
}, async t => {
    const { directory, client, evaluate, exceptions, network } = await openBrowser(t);
    const frame = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    const file = path.join(directory, 'wide-history.html');
    fs.writeFileSync(file, renderLesson('history', history));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate(`document.getElementById('topic')?.textContent === ${JSON.stringify(history.topic)}`)) break;
        await delay(20);
    }
    await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    for (const [width, height] of [[1870, 900], [390, 844]]) {
        const wide = width >= 1024;
        await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await evaluate(`window.switchTutorTab('learning')`);
        await evaluate('window.scrollTo(0, 0)');
        await frame();
        const top = await evaluate(`(() => {
            const header = document.getElementById('page-header');
            const text = document.querySelector('#learning-content .card p');
            const style = getComputedStyle(text);
            const context = document.createElement('canvas').getContext('2d');
            context.font = style.fontSize + ' ' + style.fontFamily;
            const sample = 'Před povstáním vládli v českých zemích Habsburkové, rod se třemi panovníky. ';
            const tabs = [...document.querySelectorAll('.tab-group-label, [role="tab"]')].filter(item => item.checkVisibility()).map(item => item.getBoundingClientRect()).reduce((last, rect) => rect.right > last.right ? rect : last);
            const counter = document.getElementById('learning-counter').getBoundingClientRect();
            const tools = document.getElementById('learning-controls').getBoundingClientRect();
            return {
                header: header.getBoundingClientRect().height, scrollHeight: document.documentElement.scrollHeight,
                main: document.querySelector('main').getBoundingClientRect().width,
                characters: text.getBoundingClientRect().width / (context.measureText(sample).width / sample.length),
                capped: Math.abs(text.getBoundingClientRect().width - parseFloat(style.maxInlineSize)) <= 1,
                timeline: document.querySelector('.learning-timeline').getBoundingClientRect().width,
                toolbarInTabRow: tabs.right <= counter.left && counter.right <= tools.left &&
                    tools.top < tabs.bottom && tools.bottom > tabs.top && counter.top < tabs.bottom,
                overflow: document.documentElement.scrollWidth > innerWidth
            };
        })()`);
        assert.equal(top.overflow, false, `${width}: no horizontal overflow`);
        if (wide) {
            assert.equal(top.main, 1368, 'lesson panel fills the 1400px shell');
            assert.ok(top.header <= 150, `expanded header is compact: ${top.header}px`);
            assert.equal(top.toolbarInTabRow, true, 'progress and tools share the tab row');
            assert.equal(top.capped, true, 'wide text stops at the reading measure');
            assert.ok(top.characters >= 85 && top.characters <= 105, `about 90–100 characters per line: ${top.characters}`);
            assert.ok(top.timeline > 256 && top.timeline <= 416, `timeline uses extra width up to 26rem: ${top.timeline}px`);
        }
        await evaluate('window.scrollTo(0, 1200)');
        await frame();
        const scrolled = await evaluate(`(() => {
            const header = document.getElementById('page-header');
            const title = document.getElementById('topic').getBoundingClientRect();
            return {
                compact: header.classList.contains('header-compact'), header: header.getBoundingClientRect().height,
                scrollY: window.scrollY, scrollHeight: document.documentElement.scrollHeight,
                subtitle: document.getElementById('subtitle').checkVisibility(),
                singleLine: title.height <= 32, theme: document.getElementById('theme').getBoundingClientRect().height,
                overflow: document.documentElement.scrollWidth > innerWidth
            };
        })()`);
        assert.equal(scrolled.compact, true, `${width}: header compacts after scrolling`);
        assert.ok(scrolled.header < top.header - 40, `${width}: compact header saves height (${top.header} → ${scrolled.header})`);
        if (wide) assert.ok(scrolled.header <= 110, `compact wide header: ${scrolled.header}px`);
        assert.equal(scrolled.scrollY, 1200, `${width}: compaction never moves the scroll position`);
        assert.equal(scrolled.scrollHeight, top.scrollHeight, `${width}: compaction keeps the document height`);
        assert.equal(scrolled.subtitle, false);
        assert.equal(scrolled.singleLine, true, `${width}: compact title uses one line`);
        assert.ok(scrolled.theme >= 44, `${width}: theme switch keeps its target`);
        assert.equal(scrolled.overflow, false);
        await evaluate(`document.querySelectorAll('.learning-segment')[3].click()`);
        await frame();
        assert.deepEqual(await evaluate(`(() => {
            const header = document.getElementById('page-header');
            const card = document.getElementById(document.querySelectorAll('.learning-segment')[3].getAttribute('aria-controls'));
            return { compact: header.classList.contains('header-compact'),
                aligned: Math.abs(card.getBoundingClientRect().top - header.getBoundingClientRect().bottom - 16) < 2 };
        })()`), { compact: true, aligned: true }, `${width}: segment navigation lands below the compact header`);
        await evaluate(`document.querySelectorAll('.learning-segment')[0].click()`);
        await frame();
        assert.equal(await evaluate(`(() => {
            const header = document.getElementById('page-header');
            const card = document.getElementById(document.querySelectorAll('.learning-segment')[0].getAttribute('aria-controls'));
            return Math.abs(card.getBoundingClientRect().top - header.getBoundingClientRect().bottom - 16) < 2 &&
                (${!wide} || !header.classList.contains('header-compact') && header.getBoundingClientRect().height === ${top.header});
        })()`), true, `${width}: returning to the first card lands below the header, restoring it at the top of the page`);
        await evaluate(`window.switchTutorTab('quiz')`);
        const columns = await evaluate(`(() => {
            const game = document.getElementById('game');
            const answers = document.getElementById('answers');
            game.hidden = false;
            answers.replaceChildren(...['A', 'B', 'C', 'D'].map(text => Object.assign(document.createElement('button'), { type: 'button', textContent: text })));
            const choice = getComputedStyle(answers).gridTemplateColumns.split(' ').length;
            answers.prepend(document.createElement('input'));
            const typed = getComputedStyle(answers).gridTemplateColumns.split(' ').length;
            answers.replaceChildren();
            game.hidden = true;
            return { choice, typed };
        })()`);
        assert.deepEqual(columns, { choice: wide ? 2 : 1, typed: 1 }, `${width}: choice answers use two columns only on wide screens`);
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});
});
