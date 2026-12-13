'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { capabilities, renderLesson } = require('../build.js');
const { validateLesson } = require('../validate.js');
const { schemaErrors } = require('../schema.js');
const schema = require('../lesson.schema.json');
const history = require('../examples/defenestrace.json');
const { mathsLesson } = require('./fixture.js');

test('both subjects discover one v3 contract and require shared motivational metadata', () => {
    assert.equal(capabilities('history').schemaPath, capabilities('maths').schemaPath);
    for (const [subject, source] of [['history', history], ['maths', mathsLesson()]]) {
        assert.deepEqual(schemaErrors(source, schema), []);
        for (const key of ['subject', 'language', 'subtitle']) {
            const lesson = structuredClone(source);
            delete lesson[key];
            assert.throws(() => validateLesson(subject, lesson), new RegExp(`missing ${key}`));
        }
        for (const subtitle of ['', '   ', null, 123]) {
            assert.throws(() => validateLesson(subject, { ...source, subtitle }), /subtitle/);
        }
    }
});

test('optional plain-text icons cover section, card, quiz and glossary headers without requiring migration', () => {
    for (const [subject, source, keys] of [
        ['history', history, ['original', 'chunks', 'questions', 'glossary']],
        ['maths', mathsLesson(), ['original', 'examples', 'exercises', 'glossary']]
    ]) {
        for (const key of keys) {
            const lesson = structuredClone(source);
            for (const icon of ['🏰', '⚖️', '📐', '👩🏽‍🏫', '<img src=x onerror=alert(1)>']) {
                lesson[key][0].icon = icon;
                assert.equal(validateLesson(subject, lesson), lesson);
                const html = renderLesson(subject, lesson);
                assert.deepEqual(JSON.parse(html.match(/type="application\/json">([\s\S]*?)<\/script>/)[1]), lesson);
                assert.ok(!html.includes('<img src=x onerror=alert(1)>'));
            }
            for (const icon of ['', ' ', null, 1, {}, 'a'.repeat(33)]) {
                lesson[key][0].icon = icon;
                assert.throws(() => validateLesson(subject, lesson), /icon/);
            }
        }
    }
});

test('legacy history v1 and maths v2 use the same validator without inventing original material', () => {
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
        const before = JSON.stringify(lesson);
        assert.equal(validateLesson(subject, lesson), lesson);
        assert.deepEqual(schemaErrors(lesson, schema), []);
        assert.match(renderLesson(subject, lesson), /Každým krokem objevíš/);
        assert.equal(JSON.stringify(lesson), before);
        const withoutOriginal = { ...lesson };
        delete withoutOriginal.original;
        assert.throws(() => validateLesson(subject, withoutOriginal), /missing original/);
    }
    assert.throws(() => validateLesson('history', legacyMaths), /expected history/);
    assert.throws(() => validateLesson('maths', legacyHistory), /expected maths/);
    assert.throws(() => schemaErrors({}, { $ref: './lesson.schema.json' }), /Unsupported schema reference/);
});

test('history source groups preserve data and references across current and legacy versions', () => {
    for (const version of [1, 3, 6]) {
        const lesson = structuredClone(history);
        lesson.version = version;
        if (version === 1) {
            delete lesson.subject;
            lesson.questions.forEach(question => { delete question.assessment; });
        }
        lesson.original[1].group = 'Povstání a bitva';
        lesson.original[4].group = '</script><img src=x onerror=alert(1)>';
        const before = structuredClone(lesson);
        assert.equal(validateLesson('history', lesson), lesson);
        const html = renderLesson('history', lesson);
        assert.deepEqual(JSON.parse(html.match(/type="application\/json">([\s\S]*?)<\/script>/)[1]), before);
        assert.deepEqual(lesson, before);
        assert.ok(!html.includes(lesson.original[4].group));
        for (const group of ['', ' ', null, {}, ['Skupina']]) {
            const invalid = structuredClone(lesson);
            invalid.original[1].group = group;
            assert.throws(() => validateLesson('history', invalid), /original\[1\]\.group/);
        }
        const invalid = structuredClone(lesson);
        invalid.corrections[0].section = 0;
        assert.throws(() => validateLesson('history', invalid), /quote/);
    }
    for (const [subject, source] of [
        ['maths', mathsLesson()], ['biology', require('../examples/rostliny-a-zivocichove.json')]
    ]) {
        const lesson = structuredClone(source);
        lesson.original[0].group = 'Skupina';
        assert.throws(() => validateLesson(subject, lesson), /forbidden properties/);
    }
    const lesson = structuredClone(history);
    lesson.original[0].group = 'Skupina';
    lesson.original[0].panelDescription = 'English-only panel metadata';
    assert.throws(() => validateLesson('history', lesson), /forbidden properties/);
});

test('semantic paragraphs are shared, plain-text only and reject arbitrary styling fields', () => {
    for (const [subject, source, sectionKey] of [['history', history, 'chunks'], ['maths', mathsLesson(), 'examples']]) {
        for (const style of ['plain', 'note', 'example', 'tip', 'warning', 'comment', 'fun', 'quote']) {
            const lesson = structuredClone(source);
            const original = lesson.original[0].text;
            lesson.original[0].style = style;
            lesson.original[0].paragraphs = [{ style, text: original }];
            lesson[sectionKey][0].paragraphs = [{ style, text: '</script><img src=x onerror=alert(1)>' }];
            assert.equal(validateLesson(subject, lesson), lesson);
            const html = renderLesson(subject, lesson);
            assert.ok(!html.includes('</script><img src=x'));
            assert.equal(lesson.original[0].text, original);
        }
        for (const block of [
            { style: 'unknown', text: 'Text' }, { style: 'note', text: '' },
            { style: 'note', text: 'Text', className: 'injected' }, { text: 'Text' }
        ]) {
            const lesson = structuredClone(source);
            lesson[sectionKey][0].paragraphs = [block];
            assert.throws(() => validateLesson(subject, lesson), /paragraphs/);
        }
        const lesson = structuredClone(source);
        lesson.original[0].style = 'note" onclick="alert(1)';
    }
});

test('extra paragraphs are allowed in teaching content but not in original text', () => {
    const lesson = structuredClone(history);
    lesson.chunks[0].paragraphs = [{ style: 'extra', text: 'Zajímavost.' }];
    assert.equal(validateLesson('history', lesson), lesson);
    assert.match(renderLesson('history', lesson), /Zajímavost navíc/);
    lesson.original[0].style = 'extra';
    assert.throws(() => validateLesson('history', lesson), /style/);
    delete lesson.original[0].style;
    lesson.original[0].paragraphs = [{ style: 'extra', text: lesson.original[0].text }];
    assert.throws(() => validateLesson('history', lesson), /style/);
});

test('styled original paragraphs preserve exact source text and correction boundaries', () => {
    for (const [subject, source] of [['history', history], ['maths', mathsLesson()]]) {
        const lesson = structuredClone(source);
        lesson.original[0].text = 'První odstavec.\n\nDruhý odstavec.';
        lesson.original[0].paragraphs = [
            { style: 'comment', text: 'První odstavec.' },
            { style: 'quote', text: 'Druhý odstavec.' }
        ];
        assert.equal(validateLesson(subject, lesson), lesson);
        for (const text of ['Změněný odstavec.', 'První odstavec.\nDruhý odstavec.', 'První odstavec.\n\nDruhý odstavec. ']) {
            assert.throws(() => validateLesson(subject, { ...lesson, original: [{ ...lesson.original[0], text }] }),
                /must exactly preserve/);
        }
        lesson.original[0].paragraphs[0].className = 'injected';
        assert.throws(() => validateLesson(subject, lesson), /paragraphs/);
    }
    const lesson = structuredClone(history);
    const section = lesson.original[lesson.corrections[0].section];
    section.paragraphs = [{ style: 'fun', text: section.text }];
    assert.equal(validateLesson('history', lesson), lesson);
    const parts = section.text.split('\n');
    section.text = parts.join('\n\n');
    section.paragraphs = parts.map(text => ({ style: 'plain', text }));
    lesson.corrections[0].quote = `${parts[0]}\n\n${parts[1]}`;
    assert.throws(() => validateLesson('history', lesson), /must stay within one styled original paragraph/);
});

test('important is optional original-only presentation and preserves source validation', () => {
    for (const [subject, source, learningKey] of [['history', history, 'chunks'], ['maths', mathsLesson(), 'examples']]) {
        const lesson = structuredClone(source);
        const section = lesson.original[0];
        section.style = 'important';
        section.paragraphs = [{ style: 'important', text: section.text }];
        const before = JSON.stringify(lesson);
        assert.equal(validateLesson(subject, lesson), lesson);
        const html = renderLesson(subject, lesson);
        assert.deepEqual(JSON.parse(html.match(/type="application\/json">([\s\S]*?)<\/script>/)[1]), lesson);
        assert.equal(JSON.stringify(lesson), before);
        section.paragraphs[0].text += ' ';
        assert.throws(() => validateLesson(subject, lesson), /must exactly preserve/);
        section.paragraphs[0].text = section.text;
        lesson[learningKey][0].paragraphs = [{ style: 'important', text: 'Text' }];
        assert.throws(() => validateLesson(subject, lesson), /paragraphs/);
        delete lesson[learningKey][0].paragraphs;
        section.paragraphs[0].animation = 'bounce';
        assert.throws(() => validateLesson(subject, lesson), /unknown property animation/);
    }
    const lesson = structuredClone(history);
    const section = lesson.original[lesson.corrections[0].section];
    section.paragraphs = [{ style: 'important', text: section.text }];
    assert.equal(validateLesson('history', lesson), lesson);
    const parts = section.text.split('\n');
    section.text = parts.join('\n\n');
    section.paragraphs = parts.map(text => ({ style: 'important', text }));
    lesson.corrections[0].quote = `${parts[0]}\n\n${parts[1]}`;
    assert.throws(() => validateLesson('history', lesson), /must stay within one styled original paragraph/);
});
