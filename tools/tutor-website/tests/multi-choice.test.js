'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');
const { evaluateSelection } = require('../assessment.js');
const { scoreAnswer } = require('../history.js');
const { scoreExercise } = require('../english.js');
const { validateLesson } = require('../validate.js');
const { renderLesson } = require('../build.js');
const { page } = require('./helpers/runtime.js');
const { browserPath, openBrowser } = require('./helpers/browser.js');
const history = require('../examples/defenestrace.json');
const english = require('../examples/my-collections.json');

const easyQuestion = {
    id: 'e-vse-stavy', difficulty: 'easy', type: 'multiChoice',
    prompt: 'Vyber všechno, co patřilo ke stavům.',
    options: ['Šlechta', 'Rytíři', 'Města', 'Duchovenstvo'],
    correctAnswers: [0, 1, 2, 3],
    explanation: 'Všechny čtyři skupiny měly stavovská práva.'
};
const mediumQuestion = {
    id: 'm-vice-pozadavky', difficulty: 'medium', type: 'multiChoice',
    prompt: 'Které dva požadavky stavy prosazovaly?',
    options: ['Náboženskou svobodu', 'Zákaz obchodu', 'Svá práva', 'Zrušení měst'],
    correctAnswers: [0, 2],
    explanation: 'Stavy hájily svobodu vyznání a svá práva.'
};

// Multiple-selection questions become the first easy/medium tasks, so the fake runtime's fixed random order selects them.
function historyLesson() {
    const lesson = structuredClone(history);
    const easy = lesson.questions.findIndex(question => question.difficulty === 'easy');
    lesson.questions[easy] = structuredClone(easyQuestion);
    const medium = lesson.questions.findIndex(question => question.difficulty === 'medium');
    lesson.questions[medium] = structuredClone(mediumQuestion);
    return lesson;
}

function englishLesson() {
    const lesson = structuredClone(english);
    const medium = lesson.exercises.findIndex(exercise => exercise.difficulty === 'medium');
    lesson.exercises[medium] = {
        id: 'collection-words', difficulty: 'medium', type: 'multiChoice', skill: 'meaning',
        prompt: 'Vyber všechna slova, která označují věci ve sbírce.',
        options: ['stamps', 'quickly', 'coins', 'shells'],
        correctAnswers: [0, 2, 3],
        explanation: 'Stamps, coins a shells jsou věci. Quickly je příslovce.'
    };
    return lesson;
}

test('selection credit subtracts wrong picks, ignores order and rejects malformed selections', () => {
    const question = { options: ['a', 'b', 'c', 'd'], correctAnswers: [0, 2] };
    for (const [selected, fraction] of [
        [[0, 2], 1], [[2, 0], 1], [[0], .5], [[0, 1], 0], [[0, 1, 2], .5], [[0, 1, 2, 3], 0], [[1, 3], 0]
    ]) {
        const result = evaluateSelection(question, selected);
        assert.equal(result.fraction, fraction, JSON.stringify(selected));
        assert.equal(result.valid, true);
        assert.equal(result.status, fraction === 1 ? 'correct' : fraction > 0 ? 'partial' : 'incorrect');
    }
    assert.match(evaluateSelection(question, [0]).message, /správně označeno 1 z 2, špatně označeno 0/);
    for (const selected of [[], undefined, [0, 0], [4], [-1], [.5], ['0']]) {
        const result = evaluateSelection(question, selected);
        assert.equal(result.valid, false, JSON.stringify(selected));
        assert.equal(result.fraction, 0);
    }
});

test('history and English award rounded partial points; only full history selections earn the speed bonus', () => {
    const easy = easyQuestion;
    for (const [selected, base] of [[[0, 1, 2, 3], 10], [[0, 1, 2], 8], [[0, 1], 5], [[0], 3]]) {
        assert.equal(scoreAnswer(easy, selected, 20000).base, base);
    }
    assert.deepEqual(scoreAnswer(mediumQuestion, [2, 0], 1000), scoreAnswer(mediumQuestion, [0, 2], 1000));
    assert.equal(scoreAnswer(mediumQuestion, [0, 2], 1000).total, 40);
    assert.equal(scoreAnswer(mediumQuestion, [0, 2], 15000).total, 20);
    assert.equal(scoreAnswer(mediumQuestion, [0], 1000).total, 10);
    assert.equal(scoreAnswer(mediumQuestion, [0, 1], 1000).total, 0);
    const three = { ...mediumQuestion, correctAnswers: [0, 1, 2] };
    assert.equal(scoreAnswer(three, [0], 20000).total, 7);
    const exercise = englishLesson().exercises.find(task => task.type === 'multiChoice');
    assert.equal(scoreExercise(exercise, [0, 2, 3]).total, 20);
    assert.equal(scoreExercise(exercise, [0]).total, 7);
    assert.equal(scoreExercise(exercise, [0, 1, 2]).total, 7);
    assert.equal(scoreExercise(exercise, [1]).total, 0);
    assert.equal(scoreExercise(exercise, []).assessment.valid, false);
});

test('v6 accepts multiple selection with agreed cardinality and rejects it in other contracts or shapes', () => {
    assert.ok(validateLesson('history', historyLesson()));
    assert.ok(validateLesson('english', englishLesson()));
    const legacyHistory = structuredClone(history);
    legacyHistory.version = 3;
    const legacyEnglish = structuredClone(english);
    legacyEnglish.version = 5;
    assert.ok(validateLesson('history', legacyHistory));
    assert.ok(validateLesson('english', legacyEnglish));
    const rejectHistory = (change, pattern) => {
        const lesson = historyLesson();
        change(lesson, lesson.questions.find(q => q.id === mediumQuestion.id), lesson.questions.find(q => q.id === easyQuestion.id));
        assert.throws(() => validateLesson('history', lesson), pattern);
    };
    rejectHistory((lesson, medium, easy) => { easy.correctAnswers = [0, 1, 2]; }, /correctAnswers: needs at least 4 items/);
    rejectHistory((lesson, medium) => { medium.correctAnswers = [0, 1, 2, 3]; }, /allows at most 3 items/);
    rejectHistory((lesson, medium) => { medium.difficulty = 'hard'; }, /difficulty: expected one of easy, medium/);
    rejectHistory((lesson, medium) => { medium.correctAnswers = [0, 0]; }, /items must be unique/);
    rejectHistory((lesson, medium) => { medium.correctAnswers = [4]; }, /maximum is 3/);
    rejectHistory((lesson, medium) => { medium.correctAnswers = []; }, /needs at least 1 items/);
    rejectHistory((lesson, medium) => { medium.options.pop(); }, /needs at least 4 items/);
    rejectHistory((lesson, medium) => { medium.options[1] = '  '; }, /must not be blank/);
    rejectHistory((lesson, medium) => { medium.options[1] = medium.options[0].toUpperCase(); }, /options for m-vice-pozadavky/);
    rejectHistory((lesson, medium) => { delete medium.correctAnswers; }, /missing correctAnswers/);
    for (const extra of [{ answer: 0 }, { acceptedAnswers: ['x'] }, { year: false },
        { assessment: { input: 'number', exact: { type: 'number', value: '0' } } }]) {
        rejectHistory((lesson, medium) => Object.assign(medium, extra), /forbidden/);
    }
    rejectHistory(lesson => { lesson.questions.find(q => q.type === 'choice').correctAnswers = [0]; }, /forbidden/);
    rejectHistory(lesson => { lesson.version = 3; }, /forbidden/);
    rejectHistory(lesson => { delete lesson.questions.find(q => q.type === 'choice').assessment; }, /missing assessment/);
    const oldEnglish = englishLesson();
    oldEnglish.version = 5;
    assert.throws(() => validateLesson('english', oldEnglish), /forbidden/);
    const duplicateEnglish = englishLesson();
    duplicateEnglish.exercises.find(task => task.type === 'multiChoice').options[1] = 'Stamps';
    assert.throws(() => validateLesson('english', duplicateEnglish), /options for collection-words/);
    const wrongEnglish = englishLesson();
    wrongEnglish.exercises.find(task => task.type === 'multiChoice').answerLanguage = 'en-GB';
    assert.throws(() => validateLesson('english', wrongEnglish), /forbidden/);
    const wrongSubject = structuredClone(english);
    wrongSubject.version = 3;
    assert.throws(() => validateLesson('english', wrongSubject), /version: expected one of 5, 6/);
    const maths = structuredClone(require('../examples/zlomky-a-prevody-delky.json'));
    maths.version = 6;
    assert.throws(() => validateLesson('maths', maths), /Invalid maths lesson/);
    const exported = historyLesson();
    const html = renderLesson('history', exported);
    const embedded = JSON.parse(html.match(/type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.deepEqual(embedded.questions.find(q => q.id === mediumQuestion.id).correctAnswers, [0, 2]);
    assert.equal(renderLesson('history', validateLesson('history', embedded)), html);
});

test('checkbox questions need explicit submission, reject empty selections and report every option', () => {
    const runtime = page('history', [], historyLesson());
    assert.match(runtime.get('scoring').textContent, /více správnými odpověďmi/);
    runtime.start('easy');
    const inputs = () => runtime.get('answers').querySelectorAll('input');
    assert.equal(runtime.get('question').textContent, easyQuestion.prompt);
    assert.equal(inputs().length, 4);
    assert.ok(inputs().every(input => input.type === 'checkbox' && !input.checked));
    assert.match(runtime.get('answers').textContent, /Vyber všechny správné odpovědi a potom stiskni Odpovědět/);
    runtime.get('answers').dispatch('submit');
    assert.equal(runtime.get('feedback').textContent, 'Vyber alespoň jednu odpověď.');
    assert.equal(runtime.get('next').hidden, true);
    assert.equal(runtime.get('quiz-progress').value, 0);
    assert.ok(inputs().every(input => !input.disabled));
    [0, 1, 2].forEach(index => { inputs()[index].checked = true; });
    runtime.advance(1000);
    runtime.get('answers').dispatch('submit');
    assert.ok(inputs().every(input => input.disabled));
    assert.equal(runtime.get('next').hidden, false);
    const feedback = runtime.get('feedback').textContent;
    assert.match(feedback, /Částečně správně/);
    assert.match(feedback, /Tvoje odpověď: Šlechta; Rytíři; Města\./);
    assert.match(feedback, /Správné odpovědi: Šlechta; Rytíři; Města; Duchovenstvo\./);
    assert.match(feedback, /Body: 8\./);
    assert.doesNotMatch(feedback, /bonus/);
    const labels = runtime.get('answers').querySelectorAll('.answer-choice');
    assert.deepEqual(labels.map(label => label.dataset.answerState), ['correct', 'correct', 'correct', 'correct']);
    assert.match(labels[3].textContent, /Správná odpověď/);
    assert.match(labels[0].textContent, /✓ Správně/);
    runtime.get('next').dispatch('click');

    assert.equal(runtime.get('question').textContent, mediumQuestion.prompt);
    inputs()[0].checked = true;
    inputs()[1].checked = true;
    inputs()[1].checked = false;
    inputs()[2].checked = true;
    runtime.advance(1000);
    runtime.get('answers').dispatch('submit');
    assert.match(runtime.get('feedback').textContent, /Správně!/);
    assert.match(runtime.get('feedback').textContent, /bonus \+20/);
    runtime.get('next').dispatch('click');

    const hard = history.questions.find(question => question.prompt === runtime.get('question').textContent);
    runtime.get('answer-input').value = hard.acceptedAnswers[0];
    runtime.advance(1000);
    runtime.get('answers').dispatch('submit');
    runtime.get('next').dispatch('click');
    assert.match(runtime.get('grade').textContent, /Body: 108 \(základ 58\/60, bonus 50\)/);
    assert.match(runtime.get('summary').textContent, /Správné odpovědi: Šlechta; Rytíři; Města; Duchovenstvo/);
    assert.equal(runtime.records()[0].total, 108);
});

test('English checkboxes work by keyboard in a real browser and keep English option language', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 120000
}, async t => {
    const { directory, client, evaluate, exceptions } = await openBrowser(t);
    const lesson = englishLesson();
    const file = path.join(directory, `${lesson.id}.html`);
    fs.writeFileSync(file, renderLesson('english', lesson));
    await client.send('Page.addScriptToEvaluateOnNewDocument', { source: 'Math.random = () => .999999;' });
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100 && !await evaluate(`!!document.querySelector('[data-mode]')`); attempt++) await delay(20);
    const easy = lesson.exercises.find(task => task.difficulty === 'easy');
    await evaluate(`(async () => {
        await window.switchTutorTab('quiz');
        document.getElementById('player').value = 'Kontrola';
        document.querySelector('[data-mode="easy"]').click();
        document.querySelectorAll('#answers button')[${easy.answer}].click();
        document.getElementById('next').click();
    })()`);
    const key = async (key, code, keyCode, text) => {
        await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, text });
        await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
    };
    const state = () => evaluate(`({
        checked: [...document.querySelectorAll('#answers input[type="checkbox"]')].map(input => input.checked),
        feedback: document.getElementById('feedback').hidden ? '' : document.getElementById('feedback').textContent,
        next: document.getElementById('next').hidden,
        languages: [...document.querySelectorAll('.answer-choice-text')].map(text => text.lang),
        labelled: [...document.querySelectorAll('#answers input[type="checkbox"]')].every(input => input.labels.length === 1),
        legend: document.querySelector('#answers legend')?.textContent
    })`);
    let current = await state();
    assert.deepEqual(current.checked, [false, false, false, false]);
    assert.deepEqual(current.languages, ['en-GB', 'en-GB', 'en-GB', 'en-GB']);
    assert.equal(current.labelled, true);
    assert.match(current.legend, /Vyber všechny správné odpovědi/);
    await evaluate(`document.querySelector('#answers button[type="submit"]').focus()`);
    await key('Enter', 'Enter', 13, '\r');
    current = await state();
    assert.equal(current.feedback, 'Vyber alespoň jednu odpověď.');
    assert.equal(current.next, true);
    await evaluate(`document.getElementById('answer-option-0').focus()`);
    await key(' ', 'Space', 32, ' ');
    await key('Tab', 'Tab', 9);
    await key(' ', 'Space', 32, ' ');
    await key(' ', 'Space', 32, ' ');
    await key('Tab', 'Tab', 9);
    await key(' ', 'Space', 32, ' ');
    current = await state();
    assert.deepEqual(current.checked, [true, false, true, false]);
    assert.equal(current.next, true);
    await evaluate(`document.querySelector('#answers button[type="submit"]').focus()`);
    await key('Enter', 'Enter', 13, '\r');
    current = await state();
    assert.equal(current.next, false);
    assert.match(current.feedback, /Částečně správně: správně označeno 2 z 3, špatně označeno 0/);
    assert.match(current.feedback, /Body: 13\./);
    assert.equal(await evaluate(`[...document.querySelectorAll('#answers input')].every(input => input.disabled)`), true);
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('.answer-choice')].map(label => label.dataset.answerState || '')`),
        ['correct', '', 'correct', 'correct']);
    assert.deepEqual(exceptions, []);
});
