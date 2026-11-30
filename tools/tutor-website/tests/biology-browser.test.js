'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');
const { renderLesson } = require('../build.js');
const defaultLesson = require('../examples/rostliny-a-zivocichove.json');
const { browserPath, openBrowser } = require('./helpers/browser.js');

test('biology default runs offline with preserved source, learning, corrections and every quiz mode', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification'
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    let lesson = defaultLesson;
    const file = process.env.TUTOR_BIOLOGY_DRAFT_PATH || path.join(directory, `${lesson.id}.html`);
    if (!process.env.TUTOR_BIOLOGY_DRAFT_PATH) fs.writeFileSync(file, renderLesson('biology', lesson));
    else {
        const html = fs.readFileSync(file, 'utf8');
        lesson = JSON.parse(html.match(/id="lesson-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
        const core = structuredClone(lesson);
        delete core.topicImage;
        core.chunks.forEach(chunk => { delete chunk.image; });
        assert.deepEqual(core, defaultLesson, 'The illustrated draft must preserve the current prepared teaching');
        const images = path.join(path.dirname(file), `${lesson.id}-img`);
        assert.equal(html, renderLesson('biology', lesson, undefined, images), 'Review the current generated draft, not stale HTML');
    }
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate('document.querySelectorAll("[data-learning-card]").length === 16')) break;
        await delay(20);
    }
    assert.deepEqual(await evaluate(`(() => ({
        subject: document.body.dataset.subject,
        sections: [...document.querySelectorAll('#original-content article h2 .heading-text')].map(node => node.textContent),
        cards: document.querySelectorAll('[data-learning-card]').length,
        original: JSON.parse(document.getElementById('lesson-data').textContent).original
    }))()`), { subject: 'biology', sections: lesson.original.map(section => section.heading), cards: 16, original: lesson.original });
    assert.ok(await evaluate('document.querySelectorAll("#original-content .correction").length > 0'));
    await evaluate('document.querySelector("#original-content .correction").click()');
    assert.match(await evaluate('document.getElementById("definition-title").textContent'), /Přírodovědné upřesnění/);
    await evaluate('document.getElementById("definition-close").click()');
    await evaluate(`window.switchTutorTab('learning')`);
    const images = await evaluate(`(async () => {
        const images = [...document.querySelectorAll('.lesson-figure img')];
        for (const image of images) {
            image.scrollIntoView();
            await image.decode();
        }
        scrollTo(0, 0);
        return images.map(image => ({ loaded: image.naturalWidth > 0, alt: image.alt, source: image.getAttribute('src') }));
    })()`);
    const references = [lesson.topicImage, ...lesson.chunks.map(chunk => chunk.image)].filter(Boolean);
    assert.deepEqual(images.map(image => image.source), references.map(file => `${lesson.id}-img/${file}`));
    assert.ok(images.every(image => image.loaded && image.alt.trim()));
    if (references.length) {
        assert.match(await evaluate('document.querySelector(".ai-note").textContent'), /Pomáhají s učením/);
        assert.doesNotMatch(await evaluate('document.querySelector(".ai-note").textContent'), /dobové prameny/);
    }
    for (const width of [320, 1280]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        for (const theme of ['light', 'dark']) {
            await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
            for (const tab of ['original', 'learning', 'quiz', 'print']) {
                await evaluate(`window.switchTutorTab('${tab}')`);
                assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'), false, `${width}/${theme}/${tab}`);
                await capture(`biology-${width}-${theme}-${tab}`);
            }
        }
    }
    await evaluate(`window.switchTutorTab('learning')`);
    const completion = await evaluate(`(() => {
        const control = document.querySelector('.explored-control');
        control.click();
        return control.querySelector('input').checked;
    })()`);
    assert.equal(completion, true);
    await evaluate(`window.switchTutorTab('quiz')`);
    await evaluate(`document.getElementById('player').value = ''`);
    await evaluate(`document.querySelector('[data-mode="easy"]').click()`);
    assert.equal(await evaluate('document.getElementById("game").hidden'), true);
    for (const [mode, count] of [['easy', 3], ['medium', 5], ['hard', 10]]) {
        await evaluate(`document.getElementById('player').value = 'Biologie'`);
        await evaluate(`document.querySelector('[data-mode="${mode}"]').click()`);
        for (let index = 0; index < count; index++) {
            assert.equal(await evaluate(`(() => {
                const lesson = JSON.parse(document.getElementById('lesson-data').textContent);
                const question = lesson.questions.find(q => q.prompt === document.getElementById('question').textContent);
                if (!question) return false;
                const form = document.getElementById('answers');
                if (question.type === 'multiChoice') {
                    form.querySelectorAll('input').forEach(input => input.checked = question.correctAnswers.includes(Number(input.value)));
                    form.requestSubmit();
                } else if (question.type === 'text') {
                    document.getElementById('answer-input').value = question.acceptedAnswers[0];
                    form.requestSubmit();
                } else form.querySelectorAll('button')[question.answer].click();
                return !document.getElementById('feedback').hidden && !document.getElementById('next').hidden;
            })()`), true, `${mode}/${index}`);
            await evaluate('document.getElementById("next").click()');
        }
        assert.equal(await evaluate(`document.getElementById('grade').textContent.includes('Známka: 1')`), true);
        assert.equal(await evaluate(`JSON.parse(sessionStorage.getItem('biology-tutor:v6:${lesson.id}')).at(-1).mode`), mode);
        await evaluate('document.getElementById("restart").click()');
    }
    assert.equal(await evaluate(`sessionStorage.getItem('history-tutor:v1:${lesson.id}')`), null);
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('biology structured learning lists keep canonical highlights, glossary and hint order', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification'
}, async t => {
    const { directory, client, evaluate, exceptions, network } = await openBrowser(t);
    const lesson = structuredClone(defaultLesson);
    const chunk = lesson.chunks[1];
    chunk.structure = [{ type: 'text', sentences: [0] }, { type: 'bulleted', sentences: [1, 2] },
        { type: 'text', sentences: [3] }, { type: 'numbered', sentences: [4, 5] }];
    const joined = chunk.sentences.join(' ');
    lesson.highlights = [{ target: 'chunks.1.sentences', quote: 'korunu. Keř', color: 'green' },
        { target: 'chunks.1.sentences', quote: 'jabloň stromu', color: 'blue' }];
    const file = path.join(directory, 'structured.html');
    fs.writeFileSync(file, renderLesson('biology', lesson));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate('document.querySelectorAll("[data-learning-card]").length === 16')) break;
        await delay(20);
    }
    await evaluate("window.switchTutorTab('learning')");
    const structure = await evaluate(`(() => {
        const prompt = document.querySelector('#learning-chunk-1 .hint-prompt');
        const toggle = document.querySelector('#learning-chunk-1 .hint-toggle');
        return {
            toggleAfter: Boolean(prompt.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING) && !prompt.contains(toggle),
            blocks: [...prompt.children].map(child => child.tagName + ':' + child.textContent.replace(/\\s+/g, ' ').trim()),
            items: [...prompt.querySelectorAll('li')].map(item => item.textContent.trim()),
            marks: [...prompt.querySelectorAll('mark')].map(mark => mark.textContent),
            glossary: prompt.querySelectorAll('.term').length > 0,
            other: document.querySelectorAll('#learning-chunk-0 .learning-list').length
        };
    })()`);
    assert.equal(structure.toggleAfter, true);
    assert.deepEqual(structure.blocks.map(block => block.split(':')[0]), ['P', 'UL', 'P', 'OL']);
    assert.deepEqual(structure.items, chunk.sentences.filter((_, index) => [1, 2, 4, 5].includes(index)));
    assert.deepEqual(structure.marks, ['korunu.', 'Keř', 'jabloň stromu']);
    assert.ok(structure.glossary);
    assert.equal(structure.other, 0);
    assert.ok(joined.includes('korunu. Keř'));
    for (const width of [375, 1440]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'), false, String(width));
        assert.ok(await evaluate(`(() => {
            const list = document.querySelector('#learning-chunk-1 ul').getBoundingClientRect();
            const card = document.getElementById('learning-chunk-1').getBoundingClientRect();
            return list.left > card.left && list.right <= card.right;
        })()`), String(width));
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});
