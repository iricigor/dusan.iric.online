'use strict';

const { MODES, POINTS, shuffle, grade } = typeof module !== 'undefined' && module.exports
    ? require('./runtime.js') : tutorQuiz;

const { evaluate, evaluateSelection, normalizeAnswer, legacyHistoryPolicy } = typeof module !== 'undefined' && module.exports
    ? require('./assessment.js') : tutorAssessment;

function selectKnowledgeQuestions(questions, mode, random = Math.random, requireYear = false) {
    if (!Object.hasOwn(MODES, mode)) throw new Error(`Unknown quiz mode: ${mode}`);
    const selected = [];
    ['easy', 'medium', 'hard'].forEach((level, index) => {
        const pool = questions.filter(q => q.difficulty === level);
        const count = MODES[mode][index];
        if (pool.length < count) throw new Error(`Not enough ${level} questions`);
        if (requireYear && mode === 'hard' && level === 'hard') {
            const years = pool.filter(q => q.year);
            if (!years.length) throw new Error('Hard mode needs a year question');
            const year = shuffle(years, random)[0];
            const hard = [year, ...shuffle(pool.filter(q => q.id !== year.id), random).slice(0, count - 1)];
            selected.push(...shuffle(hard, random));
        } else {
            selected.push(...shuffle(pool, random).slice(0, count));
        }
    });
    return selected;
}

// Multiple-selection questions take the whole selected index array; others take one value.
function scoreAnswer(question, answer, elapsedMs) {
    const result = question.type === 'multiChoice' ? evaluateSelection(question, answer) :
        evaluate(question.assessment || legacyHistoryPolicy(question), typeof answer === 'number' ? String(answer) : answer);
    const { fraction } = result;
    const base = Math.round(POINTS[question.difficulty] * fraction);
    const bonus = fraction === 1 && elapsedMs >= 0 && elapsedMs < 15000 ? base : 0;
    return { fraction, base, bonus, total: base + bonus, assessment: result };
}

function compareResults(a, b) {
    return b.total - a.total || (a.answerDurationMs ?? a.duration * 1000) - (b.answerDurationMs ?? b.duration * 1000);
}

function createKnowledgeSubject({ storagePrefix, icon, requireYear = false, correctionTitle = 'Historická oprava',
    illustrationNote = 'Obrázky jsou ilustrace vytvořené pomocí AI, nejsou to dobové prameny.' }) {
    const subject = {
        storagePrefix,
        icon,
        correctionTitle,
        speedBonus: true,
        rules: [
            'Lehká otázka: 10 bodů. Střední: 20 bodů. Těžká: 30 bodů.',
            'Za zcela správnou odpověď za méně než 15 sekund získáš 2× body. Tenký proužek postupně bledne a po 12 sekundách zmizí. Bonus platí ještě další 3 sekundy. Po 15 sekundách můžeš dál odpovídat za základní body. Nemusíš spěchat.',
            'Známka nezávisí na rychlosti: 1 od 80 %, 2 od 60 %, 3 od 40 %, 4 od 20 %, jinak 5.',
            'Pokusy řadíme podle bodů. Při stejných bodech rozhoduje kratší doba odpovídání. Čtení vysvětlení ani pobyt mimo kvíz se do ní nepočítají. U starších pokusů zůstává původní celková doba.'
        ],
        select: (lesson, mode) => selectKnowledgeQuestions(lesson.questions, mode, Math.random, requireYear),
        maximum: questions => questions.reduce((sum, question) => sum + POINTS[question.difficulty], 0),
        score: (question, values, elapsed) => scoreAnswer(question, question.type === 'multiChoice' ? values : values[0], elapsed),
        correctOption: question => question.options ? question.answer : undefined,
        acceptSubmission: values => typeof values[0] !== 'string' || Boolean(values[0].trim()),
        fields: question => [{ id: 'answer-input', label: 'Tvoje odpověď', inputMode: question.year ? 'numeric' : undefined }],
        compareResults,
        validRecord: row => Object.hasOwn(MODES, row.mode) && Number.isFinite(row.total) && row.total >= 0 &&
            Number.isFinite(row.duration) && row.duration >= 0 && Number.isInteger(row.grade) && row.grade >= 1 && row.grade <= 5,
        renderLearning({ $, node, paragraph, paragraphs, hint, heading, figure }, lesson) {
            // Optional biology structure groups canonical sentences; highlight offsets stay in the space-joined text.
            const structured = (chunk, target) => {
                const starts = [];
                chunk.sentences.reduce((offset, sentence) => (starts.push(offset), offset + sentence.length + 1), 0);
                const content = node('div');
                chunk.structure.forEach(block => {
                    if (block.type === 'text') {
                        content.append(paragraph(block.sentences.map(sentence => chunk.sentences[sentence]).join(' '), 'p',
                            { target, offset: starts[block.sentences[0]] }));
                        return;
                    }
                    const list = node(block.type === 'numbered' ? 'ol' : 'ul', undefined, 'learning-list');
                    block.sentences.forEach(sentence => list.append(paragraph(chunk.sentences[sentence], 'li',
                        { target, offset: starts[sentence] })));
                    content.append(list);
                });
                return content;
            };
            const topicFigure = lesson.topicImage && figure(lesson.topicImage);
            const chunkFigures = lesson.chunks.map(chunk => chunk.image && figure(chunk.image));
            if (topicFigure || chunkFigures.some(Boolean)) {
                const intro = node('section', undefined, 'learning-intro');
                intro.setAttribute('aria-label', 'Úvod k učivu');
                if (topicFigure) intro.append(topicFigure);
                intro.append(node('p', illustrationNote, 'ai-note'));
                $('learning-content').append(intro);
            }
            let portraits = 0;
            const chunks = node('div');
            chunks.id = 'chunks';
            lesson.chunks.forEach((chunk, index) => {
                const article = node('article', undefined, 'card');
                article.id = `learning-chunk-${index}`;
                article.dataset.learningCard = 'true';
                article.tabIndex = -1;
                const image = chunkFigures[index];
                const portrait = image?.classList.contains('lesson-figure-portrait');
                if (portrait) image.classList.add(portraits++ % 2 ? 'lesson-figure-start' : 'lesson-figure-end');
                article.append(heading(chunk.heading, chunk.icon, icon), ...(portrait ? [image] : []),
                    hint(chunk.sentences.join(' '), chunk.explanation, 'p', {
                        prompt: `chunks.${index}.sentences`, explanation: `chunks.${index}.explanation`,
                        content: chunk.structure && structured(chunk, `chunks.${index}.sentences`)
                    }), ...paragraphs(chunk.paragraphs, `chunks.${index}.paragraphs`, {
                        extraLabelled: !chunk.heading.startsWith('Zajímavost navíc:')
                    }), ...(image && !portrait ? [image] : []));
                chunks.append(article);
            });
            $('learning-content').append(chunks);
        },
        feedback({ node }, container, { question, values, score }) {
            const labels = indices => [...indices].sort((a, b) => a - b).map(index => question.options[index]).join('; ');
            const multiple = question.type === 'multiChoice';
            const correct = question.type === 'text' ? question.acceptedAnswers[0] :
                multiple ? labels(question.correctAnswers) : question.options[question.answer];
            const display = question.type === 'text' ? values[0] : multiple ? labels(values) : question.options[values[0]];
            const correction = score.fraction === 1 ? '' : ` ${multiple ? 'Správné odpovědi' : 'Správná odpověď'}: ${correct}.`;
            const response = score.fraction === 1 ? '' : ` Tvoje odpověď: ${display}.${correction}`;
            const message = score.fraction === 1 ? '' :
                score.fraction > 0 || !score.assessment.valid ? `${score.assessment.message} ` : '';
            container.append(node('p', `${message}${response} ${question.explanation} Body: ${score.total}${score.bonus ? ` (bonus +${score.bonus})` : ''}.`.trim(),
                score.fraction > 0 ? 'correct' : 'incorrect'));
        },
        result(answers, questions) {
            const base = answers.reduce((sum, answer) => sum + answer.score.base, 0);
            const bonus = answers.reduce((sum, answer) => sum + answer.score.bonus, 0);
            const maximum = subject.maximum(questions);
            const mark = grade(base, maximum);
            return { total: base + bonus, maximum, grade: mark,
                text: `Body: ${base + bonus} (základ ${base}/${maximum}, bonus ${bonus}). Známka: ${mark}` };
        }
    };
    return subject;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { normalizeAnswer, shuffle, selectKnowledgeQuestions, scoreAnswer, grade, compareResults, createKnowledgeSubject };
}
