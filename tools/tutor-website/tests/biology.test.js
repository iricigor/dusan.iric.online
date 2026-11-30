'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { capabilities, build, renderLesson } = require('../build.js');
const { validateLesson } = require('../validate.js');
const { selectQuestions, scoreAnswer } = require('../biology.js');
const { selectQuestions: selectHistory } = require('../history.js');
const lesson = require('../examples/rostliny-a-zivocichove.json');
const { page } = require('./helpers/runtime.js');

test('biology default builds through guarded handoff and retains source numbering and review', t => {
    const info = capabilities('biology');
    assert.deepEqual(JSON.parse(fs.readFileSync(info.examplePath, 'utf8')), lesson);
    assert.equal(validateLesson('biology', lesson), lesson);
    assert.equal(lesson.questions.length, 50);
    assert.ok(lesson.questions.length >= info.authoringRequirements.preferredTaskRange.min);
    assert.equal(lesson.chunks.length, 16);
    assert.equal(lesson.original.length, 17);
    for (let index = 0; index < 16; index++) assert.ok(lesson.original[index].heading.startsWith(`${index + 1}. `));
    assert.match(lesson.original[9].text, /^1\. Ryby[\s\S]+5\. Savci/);
    assert.equal(lesson.original[10].heading, '11. Jak živočichové dýchají?');
    const turtle = lesson.corrections.find(correction => correction.section === 12);
    assert.ok(lesson.original[12].text.includes(turtle.quote));
    assert.match(turtle.explanation, /dýchají vzduch plícemi/);
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'biology-build-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const inputPath = path.join(directory, `${lesson.id}.json`);
    const outputPath = path.join(directory, `${lesson.id}.html`);
    fs.copyFileSync(info.examplePath, inputPath);
    const result = build({ operation: 'build', subject: 'biology', artifactDirectory: directory, inputPath, outputPath });
    const html = fs.readFileSync(outputPath, 'utf8');
    assert.equal(result.generation, 'lesson-and-quiz');
    assert.match(html, /data-subject="biology"/);
    assert.match(html, /Přírodověda/);
    assert.match(html, /id="bonus"/);
    assert.doesNotMatch(html, /@@[A-Z_]+@@/);
    assert.throws(() => build({ operation: 'build', subject: 'biology', artifactDirectory: directory, inputPath, outputPath }), /EEXIST/);
});

test('biology selects all modes without years while history keeps its year guarantee', () => {
    for (const [mode, count] of [['easy', 3], ['medium', 5], ['hard', 10]]) {
        const questions = selectQuestions(lesson.questions, mode, () => .42);
        assert.equal(questions.length, count);
        assert.equal(new Set(questions.map(question => question.id)).size, count);
        const levels = questions.map(question => ['easy', 'medium', 'hard'].indexOf(question.difficulty));
        assert.deepEqual(levels, [...levels].sort());
        assert.ok(questions.every(question => !Object.hasOwn(question, 'year')));
    }
    const noYears = lesson.questions.map(question => ({ ...question, year: false }));
    assert.throws(() => selectHistory(noYears, 'hard'), /needs a year question/);
    assert.throws(() => selectQuestions([], 'hard'), /Not enough easy questions/);
    assert.throws(() => selectQuestions(lesson.questions, 'other'), /Unknown quiz mode/);
});

test('biology rejects incompatible subject fields and invalid source corrections', () => {
    for (const modify of [
        source => { source.version = 3; },
        source => { source.timeline = []; },
        source => { source.questions.find(question => question.difficulty === 'hard').year = false; },
        source => { source.chunks[0].image = '../plant.webp'; },
        source => { source.questions[0].assessment.exact.value = '1'; },
        source => { source.corrections[0].sourceUrl = 'https://example.org/unlisted'; },
        source => { source.corrections[0].quote = 'Not present in the source'; },
        source => { source.original[0].language = 'en-GB'; }
    ]) {
        const source = structuredClone(lesson);
        modify(source);
        assert.throws(() => validateLesson('biology', source), /Invalid biology lesson/);
    }
    assert.throws(() => renderLesson('history', lesson), /Invalid lesson/);
});

test('biology sample teaches school-level concepts without exception-focused corrections or questions', () => {
    const teaching = JSON.stringify({
        corrections: lesson.corrections, chunks: lesson.chunks,
        glossary: lesson.glossary, questions: lesson.questions
    });
    assert.doesNotMatch(teaching, /kytov|češul|nedokonal|evolučn|šištic|povinnost|ne každý|ne všechny|všech ryb/);
    assert.ok(!lesson.corrections.some(correction => [0, 1, 5, 9, 11, 14, 15].includes(correction.section)));
    assert.match(lesson.chunks[9].sentences.join(' '), /Obojživelníci.*žijí ve vodě i na souši/);
    assert.match(lesson.questions.find(question => question.id === 'm-promena').prompt, /po housence a před dospělcem/);
    assert.match(lesson.questions.find(question => question.id === 'm-zelvy').prompt, /umožňuje pomocné dýchání/);
});

test('biology runtime renders learning and finishes every mode with separate results', () => {
    const runtime = page('biology', [], lesson);
    assert.equal(runtime.get('learning-content').querySelectorAll('[data-learning-card]').length, lesson.chunks.length);
    assert.match(runtime.get('original-content').textContent, /11\. Jak živočichové dýchají/);
    for (const [mode, count, maximum] of [['easy', 3, 60], ['medium', 5, 110], ['hard', 10, 210]]) {
        runtime.start(mode);
        for (let index = 0; index < count; index++) {
            const question = lesson.questions.find(question => question.prompt === runtime.get('question').textContent);
            assert.ok(question);
            runtime.advance(14999);
            if (question.type === 'multiChoice') {
                runtime.get('answers').querySelectorAll('input').forEach((input, option) => {
                    input.checked = question.correctAnswers.includes(option);
                });
                runtime.get('answers').dispatch('submit');
            } else if (question.type === 'text') {
                runtime.get('answer-input').value = question.acceptedAnswers[0];
                runtime.get('answers').dispatch('submit');
            } else runtime.get('answers').children[question.answer].dispatch('click');
            assert.match(runtime.get('feedback').textContent, /bonus \+/);
            runtime.get('next').dispatch('click');
        }
        assert.equal(runtime.records().at(-1).total, maximum * 2);
        assert.equal(runtime.records().at(-1).grade, 1);
        runtime.get('restart').dispatch('click');
    }
    assert.equal(runtime.records().length, 3);
});

test('biology structure groups canonical learning sentences into introduced lists', () => {
    const source = structuredClone(lesson);
    const chunk = source.chunks[1];
    chunk.structure = [{ type: 'text', sentences: [0] }, { type: 'numbered', sentences: [1, 2] },
        { type: 'text', sentences: [3] }, { type: 'bulleted', sentences: [4, 5] }];
    assert.equal(chunk.sentences.length, 6);
    const count = chunk.sentences.length;
    assert.equal(validateLesson('biology', source), source);
    for (const structure of [
        [{ type: 'numbered', sentences: [0, 1] }, { type: 'text', sentences: [...Array(count).keys()].slice(2) }],
        [{ type: 'text', sentences: [0] }, { type: 'bulleted', sentences: [1, 2] }, { type: 'numbered', sentences: [...Array(count).keys()].slice(3) }],
        [{ type: 'text', sentences: [0] }, { type: 'bulleted', sentences: [1] }, { type: 'text', sentences: [...Array(count).keys()].slice(2) }],
        [{ type: 'text', sentences: [0] }, { type: 'bulleted', sentences: [2, 1, ...[...Array(count).keys()].slice(3)] }],
        [{ type: 'text', sentences: [0] }, { type: 'bulleted', sentences: [1, 2] }]
    ]) {
        chunk.structure = structure;
        assert.throws(() => validateLesson('biology', source), /Invalid biology lesson/);
    }
    const history = structuredClone(require('../examples/defenestrace.json'));
    history.chunks[0].structure = [{ type: 'text', sentences: [0] }, { type: 'text', sentences: [...Array(history.chunks[0].sentences.length).keys()].slice(1) }];
    assert.throws(() => validateLesson('history', history), /Invalid lesson/);
});

test('biology runtime renders structured sentences as real lists with canonical text', () => {
    const source = structuredClone(lesson);
    const chunk = source.chunks[0];
    chunk.structure = [{ type: 'text', sentences: [0] }, { type: 'numbered', sentences: [...Array(chunk.sentences.length).keys()].slice(1) }];
    const card = page('biology', [], source).get('learning-content').querySelectorAll('[data-learning-card]')[0];
    const prompt = card.querySelector('.hint-prompt');
    assert.equal(prompt.querySelectorAll('p')[0].textContent, chunk.sentences[0]);
    assert.deepEqual(prompt.querySelectorAll('li').map(item => item.textContent), chunk.sentences.slice(1));
    assert.equal(prompt.querySelector('ol').classList.contains('learning-list'), true);
});

test('biology explicit Czech answers and partial selections share the existing scoring contract', () => {
    const recall = lesson.questions.find(question => question.id === 'h-oplozeni');
    assert.equal(scoreAnswer(recall, 'OPLODNENI', 14999).total, 60);
    assert.equal(scoreAnswer(recall, 'oplození', 15000).total, 30);
    assert.equal(scoreAnswer(recall, 'opylení', 0).total, 0);
    const seed = lesson.questions.find(question => question.id === 'h-semeno');
    for (const answer of ['semeno', 'semínko', 'seminko']) assert.equal(scoreAnswer(seed, answer, 15000).total, 30, answer);
    const multiple = lesson.questions.find(question => question.id === 'm-vstupy');
    assert.equal(scoreAnswer(multiple, [0], 0).total, 10);
    assert.equal(scoreAnswer(multiple, [0, 1], 0).total, 40);
    assert.equal(scoreAnswer(multiple, [0, 2], 0).total, 0);
});
