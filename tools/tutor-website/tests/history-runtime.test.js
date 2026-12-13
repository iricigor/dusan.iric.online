'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const lesson = require('../examples/defenestrace.json');
const mathsLesson = require('../examples/zlomky-a-prevody-delky.json');
const { page } = require('./helpers/runtime.js');

test('history groups retain ordered subsection cards, original text and correction indices', () => {
    for (const legacy of [false, true]) {
        const source = structuredClone(lesson);
        if (legacy) {
            source.version = 1;
            delete source.subject;
            source.questions.forEach(question => { delete question.assessment; });
        }
        source.original[1].group = 'Povstání a válka';
        source.original[4].group = 'Povstání a válka';
        const runtime = page('history', [], source);
        const container = runtime.get('original-content');
        const groups = container.querySelectorAll('.source-group');
        assert.equal(groups.length, 2, 'an explicit group starts a new section even when its label repeats');
        assert.equal(container.children[0].tag, 'article');
        assert.equal(container.children[0].querySelector('h2').querySelector('.heading-text').textContent, source.original[0].heading);
        assert.deepEqual(groups.map(group => group.getAttribute('aria-labelledby')), ['original-group-1', 'original-group-4']);
        groups.forEach((group, index) => {
            assert.equal(group.querySelector('h2').id, group.getAttribute('aria-labelledby'));
            assert.equal(group.querySelector('h2').textContent, source.original[[1, 4][index]].group);
            assert.equal(group.querySelectorAll('article').length, 3);
            assert.equal(group.querySelectorAll('h3').length, 3);
        });
        const cards = container.querySelectorAll('article');
        assert.deepEqual(cards.map(card => card.querySelector('.heading-text').textContent), source.original.map(section => section.heading));
        assert.deepEqual(cards.map(card => card.querySelector('.original-text').textContent), source.original.map(section => section.text));
        source.corrections.forEach(correction => {
            const button = cards[correction.section].querySelector('.correction');
            assert.equal(button.textContent, correction.quote);
            assert.equal(button.title, correction.explanation);
        });
    }
    const runtime = page();
    assert.equal(runtime.get('original-content').querySelectorAll('.source-group').length, 0);
    assert.equal(runtime.get('original-content').querySelectorAll('h2').length, lesson.original.length);
});

test('history extra article headings replace only repeated extra paragraph labels', () => {
    const source = structuredClone(lesson);
    source.chunks[0].heading = 'Zajímavost navíc: Další souvislosti';
    source.chunks[0].paragraphs = [
        { style: 'extra', text: 'První souvislost.' },
        { style: 'extra', text: 'Druhá souvislost.' },
        { style: 'note', text: 'Důležitá poznámka.' },
        { style: 'quote', text: 'Citovaná slova.' },
        { style: 'plain', text: 'Běžný odstavec.' }
    ];
    const runtime = page('history', [], source);
    const card = runtime.get('learning-content').querySelectorAll('[data-learning-card]')[0];
    assert.equal(card.querySelector('h2').querySelector('.heading-text').textContent, source.chunks[0].heading);
    const extra = card.querySelectorAll('.callout-extra');
    assert.equal(extra.length, 2);
    extra.forEach((paragraph, index) => {
        assert.equal(paragraph.textContent, source.chunks[0].paragraphs[index].text);
        assert.equal(paragraph.classList.contains('callout'), true);
        assert.equal(paragraph.querySelector('.callout-label'), undefined);
        assert.equal(paragraph.getAttribute('aria-label'), 'Zajímavost navíc');
        assert.equal(paragraph.getAttribute('role'), 'note');
    });
    assert.equal(card.querySelector('.callout-note').textContent, 'Poznámka: Důležitá poznámka.');
    assert.equal(card.querySelector('blockquote').textContent, 'Citace: Citovaná slova.');
    assert.ok(card.querySelectorAll('p').some(paragraph => paragraph.textContent === 'Běžný odstavec.'));
});

test('extra labels stay visible without the exact history heading prefix and in maths', () => {
    for (const heading of ['Běžný článek', 'Další Zajímavost navíc: Souvislosti', 'Zajímavost navíc bez dvojtečky']) {
        const source = structuredClone(lesson);
        source.chunks[0].heading = heading;
        source.chunks[0].paragraphs = [{ style: 'extra', text: 'Další souvislost.' }];
        const runtime = page('history', [], source);
        const extra = runtime.get('learning-content').querySelector('.callout-extra');
        assert.equal(extra.querySelector('.callout-label').textContent, 'Zajímavost navíc: ', heading);
    }
    const source = structuredClone(mathsLesson);
    source.examples[0].heading = 'Zajímavost navíc: Další postup';
    source.examples[0].paragraphs = [{ style: 'extra', text: 'Další souvislost.' }];
    const runtime = page('maths', [], source);
    assert.equal(runtime.get('learning-content').querySelector('.callout-extra')
        .querySelector('.callout-label').textContent, 'Zajímavost navíc: ');
});

test('the whole bonus indicator fades over 12 seconds without changing its 15-second deadline', () => {
    const runtime = page();
    runtime.start('easy');
    for (const [advance, opacity, remaining] of [
        [0, 1, 1], [6000, .5, .6], [6000, 0, .2], [2000, 0, 1 / 15], [1000, 0, 0], [1000, 0, 0]
    ]) {
        runtime.advance(advance);
        assert.equal(Number(runtime.get('bonus').style.opacity), opacity);
        const scale = Number(runtime.get('bonus-bar').style.transform.match(/scaleX\((.*)\)/)[1]);
        assert.ok(Math.abs(scale - remaining) < 1e-12);
        assert.equal(runtime.get('feedback').hidden, true);
        assert.equal(runtime.get('next').hidden, true);
    }
    assert.equal(runtime.intervals.size, 0);
});

test('every mode and restarted run enables the bonus, waits for progression and stores totals', () => {
    const runtime = page();
    for (const [mode, count, maximum] of [['easy', 3, 60], ['medium', 5, 110], ['hard', 10, 210]]) {
        runtime.start(mode);
        assert.equal(runtime.get('score').textContent, 'Skóre: 0 b');
        assert.equal(runtime.get('quiz-progress').max, count);
        for (let index = 0; index < count; index++) {
            assert.equal(runtime.get('quiz-progress').value, index);
            assert.equal(runtime.get('bonus').textContent, '');
            assert.equal(runtime.get('bonus').style.opacity, '1');
            assert.equal(runtime.get('bonus-bar').style.transform, 'scaleX(1)');
            assert.equal(runtime.intervals.size, 1);
            const question = lesson.questions.find(q => q.prompt === runtime.get('question').textContent);
            runtime.advance(14999);
            assert.equal(runtime.get('bonus').style.opacity, '0');
            if (question.type === 'text') {
                runtime.get('answer-input').value = question.acceptedAnswers[0];
                runtime.get('answers').dispatch('submit');
            } else {
                runtime.get('answers').children[question.answer].dispatch('click');
            }
            assert.match(runtime.get('feedback').textContent, /bonus \+/);
            assert.equal(runtime.get('quiz-progress').value, index + 1);
            assert.equal(runtime.intervals.size, 0);
            const progress = runtime.get('progress').textContent;
            runtime.advance(20000);
            assert.equal(runtime.get('progress').textContent, progress);
            runtime.get('next').dispatch('click');
        }
        assert.ok(runtime.get('grade').textContent.includes(`Body: ${2 * maximum} (z\u00e1klad ${maximum}/${maximum}, bonus ${maximum}). Zn\u00e1mka: 1`));
        assert.equal(runtime.get('summary').children.length, count);
        const record = runtime.records().at(-1);
        assert.equal(record.mode, mode);
        assert.equal(record.total, 2 * maximum);
        assert.equal(record.grade, 1);
        assert.equal(record.answerDurationMs, count * 14999);
        assert.equal(record.duration, Math.round(count * 14999 / 1000));
        assert.equal(runtime.get('score').textContent, `Skóre: ${record.total} b`);
        assert.ok(runtime.get('leaderboard-content').textContent.includes(`${2 * maximum} b`));
        assert.equal(runtime.get('leaderboard').open, true);
        runtime.get('restart').dispatch('click');
        assert.equal(runtime.get('setup').hidden, false);
        assert.equal(runtime.get('leaderboard').open, false);
    }
    assert.equal(runtime.records().length, 3);
});
test('deadline leaves answers available and speed changes totals, not grades or partial credit', () => {
    for (const elapsed of [14999, 15000, 60000]) {
        const runtime = page();
        runtime.start('hard');
        for (let index = 0; index < 10; index++) {
            const question = lesson.questions.find(q => q.prompt === runtime.get('question').textContent);
            runtime.advance(elapsed);
            if (elapsed >= 15000) {
                assert.equal(runtime.get('bonus-bar').style.transform, 'scaleX(0)');
                assert.equal(runtime.get('bonus').style.opacity, '0');
                assert.equal(runtime.intervals.size, 0);
                assert.equal(runtime.get('feedback').hidden, true);
                assert.equal(runtime.get('next').hidden, true);
            }
            if (question.type === 'text') {
                runtime.get('answer-input').value = question.id === 'h-defenestrace' ? '1619' : 'wrong';
                runtime.get('answers').dispatch('submit');
                assert.doesNotMatch(runtime.get('feedback').textContent, /bonus \+/);
            } else {
                runtime.get('answers').children[question.answer].dispatch('click');
            }
            runtime.get('next').dispatch('click');
        }
        const bonus = elapsed < 15000 ? 120 : 0;
        assert.ok(runtime.get('grade').textContent.includes(`Body: ${135 + bonus} (z\u00e1klad 135/210, bonus ${bonus}). Zn\u00e1mka: 2`));
        assert.equal(runtime.records()[0].total, 135 + bonus);
        assert.equal(runtime.get('score').textContent, `Skóre: ${135 + bonus} b`);
        assert.equal(runtime.records()[0].grade, 2);
        assert.ok(runtime.get('leaderboard-content').textContent.includes(`${135 + bonus} b`));
        assert.equal(runtime.intervals.size, 0);
    }
});
