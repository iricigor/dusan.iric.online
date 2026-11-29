'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { renderPage } = require('./page.js');
const { validateLesson } = require('./validate.js');
const { MODES } = require('./runtime.js');
const { PROGRESSIVE_MODES, PROGRESSIVE_MEDIUM_MINIMUM } = require('./maths.js');
const { colors } = require('./highlights.js');
const { IMAGE_LIMITS, MANIFEST, imageFolderName, referencedImages, loadLessonImages } = require('./images.js');

const PUBLICATION_ORIGIN = 'https://dusan.iric.online/';

function capabilities(subject) {
    if (!['history', 'maths', 'english', 'biology'].includes(subject)) throw new Error(`Unsupported subject: ${subject}`);
    const knowledge = subject === 'history' || subject === 'biology';
    const levels = ['easy', 'medium', 'hard'];
    const modes = subject === 'maths' ? PROGRESSIVE_MODES : MODES;
    return {
        subject, version: { history: 6, maths: 4, english: 6, biology: 6 }[subject], language: 'cs-CZ', standalone: true,
        tabs: ['original', 'learning', 'quiz', 'print'], tabGroups: { learn: ['original', 'learning'], test: ['quiz', 'print'] },
        playerNameRequired: true,
        schemaPath: path.join(__dirname, 'lesson.schema.json'),
        validatorPath: path.join(__dirname, 'validate.js'),
        builderPath: __filename,
        contractPath: path.join(__dirname, 'README.md'),
        examplePath: path.join(__dirname, 'examples', { history: 'defenestrace.json', maths: 'zlomky-a-prevody-delky.json', english: 'my-collections.json', biology: 'rostliny-a-zivocichove.json' }[subject]),
        generation: 'lesson-and-quiz',
        assessment: 'available',
        authoringRequirements: {
            taskUnit: knowledge ? 'question' : 'whole-exercise',
            minimumTasks: 30,
            minimumByDifficulty: Object.fromEntries(levels.map((level, index) =>
                [level, Math.max(...Object.values(modes).map(mix => mix[index]))])),
            recommendedByDifficulty: subject === 'maths' ? { easy: 9, medium: 12, hard: 9 } : { easy: 6, medium: 15, hard: 9 },
            ...(subject === 'maths' ? {
                minimumMediumByType: { ...PROGRESSIVE_MEDIUM_MINIMUM }, recommendedMediumByType: { choice: 6, number: 6 },
                learningExamples: { topicOnlyDefault: 6, countPolicy: 'source-coverage-or-user-agreement', quizBankInLearning: false }
            } : {}),
            ...(subject === 'english' ? {
                topicOnlyEnglishWords: { min: 800, max: 1000, czechExplanationsIncluded: false, enforcedByValidator: false },
                exerciseTypes: ['trueFalse', 'choice', 'multiChoice', 'gapFill', 'wordOrder', 'text', 'translation', 'listening'],
                learningLanguage: 'en-GB', explanationLanguage: 'cs-CZ'
            } : {}),
            ...(subject === 'maths' ? {} : { multipleSelection: {
                type: 'multiChoice', answerField: 'correctAnswers', indexBase: 0, options: 4, optional: true, minimumPerLesson: 0,
                correctByDifficulty: { easy: { min: 4, max: 4 }, medium: { min: 1, max: 3 } }, hard: false,
                forbiddenFields: ['answer', 'acceptedAnswers', 'assessment', ...(knowledge ? ['year'] : ['answerLanguage', 'words', 'direction'])],
                scoring: 'max(0, selectedCorrect - selectedIncorrect) / correctCount of the question points, rounded to whole points',
                emptySelection: 'rejected-without-locking',
                ...(knowledge ? { speedBonus: 'fully-correct-only' } : {})
            } }),
            preferredTaskRange: { min: knowledge ? 50 : 30, max: 100 },
            minimumTasksEnforcedByValidator: false
        },
        quizModes: Object.fromEntries(Object.entries(modes).map(([mode, mix]) =>
            [mode, Object.fromEntries(levels.map((level, index) => [level, mix[index]]))])),
        timing: knowledge ? 'mandatory-speed-bonus-before-15000ms' : 'none',
        answerDuration: 'active-answering-only-excludes-feedback-and-hidden-quiz',
        inlineHighlighting: { colors: [...colors], tabs: ['original', 'learning'], childStorage: 'tab-session-including-reloads' },
        optionalTimeline: subject === 'history',
        ...(subject === 'history' ? { images: {
            source: 'ai-generated-illustrations', placements: ['topic', 'chunk'], maxPerChunk: 1, recommendedChunkCoverage: 0.5,
            format: 'webp', maxWidth: IMAGE_LIMITS.longSide, maxHeight: IMAGE_LIMITS.shortSide,
            maxPortraitWidth: IMAGE_LIMITS.shortSide, maxPortraitHeight: IMAGE_LIMITS.longSide, maxBytes: IMAGE_LIMITS.maxBytes,
            directory: '<lesson-id>-img next to <lesson-id>.html', manifest: MANIFEST, embedded: false,
            converter: path.join(__dirname, 'images.js')
        } } : {}),
        ...(subject === 'english' ? { listening: { provider: 'browser-speech-synthesis', voice: 'local-English',
            playback: 'single-play-pause-resume-button', availability: 'single-page-warning',
            voiceSelection: 'documented-local-male-female-pair', replay: 'unrestricted', microphone: false } } : {}),
        limitations: [
            'Czech language, educational accuracy and taught coverage require subject-tutor review.',
            ...(subject === 'maths' ? ['Arbitrary symbolic answer evaluation and interactive geometry are unsupported; one-step equations with numerical answers are supported.'] : []),
            ...(subject === 'english' ? ['Listening requires a local English speech-synthesis voice; availability and pronunciation vary by device. No microphone or automatic speaking assessment.',
                'Translations use declared alternatives, not automatic semantic grading. Typo credit excludes known lesson words and explicitly declared grammar/vocabulary confusions.'] : [])
        ]
    };
}

function getPublicationUrl(subject, lessonId, publicationPath = `test/${lessonId}.html`) {
    if (!['history', 'maths', 'english', 'biology'].includes(subject)) throw new Error(`Unsupported subject: ${subject}`);
    if (typeof publicationPath !== 'string' || publicationPath.startsWith('/') ||
        /[?#\\]/.test(publicationPath) || !publicationPath.endsWith('.html')) {
        throw new Error('publicationPath must be a relative .html path under the site root');
    }
    const segments = publicationPath.split('/');
    if (segments.some(segment => !segment || segment === '.' || segment === '..')) {
        throw new Error('publicationPath must not contain empty or traversal segments');
    }
    const encodedPath = segments.map(segment => encodeURIComponent(segment)).join('/');
    return new URL(encodedPath, PUBLICATION_ORIGIN).href;
}

function checkImagePaths(lesson, publicationPath = `test/${lesson.id}.html`) {
    if (!referencedImages(lesson).length) return false;
    if (path.posix.basename(publicationPath) !== `${lesson.id}.html`) {
        throw new Error(`Lessons with images must be published as ${lesson.id}.html next to ${imageFolderName(lesson.id)}/`);
    }
    return true;
}

// imageDirectory is only needed when the lesson references images.
function renderLesson(subject, lesson, publicationPath, imageDirectory) {
    validateLesson(subject, lesson);
    const url = getPublicationUrl(subject, lesson.id, publicationPath);
    const images = checkImagePaths(lesson, publicationPath) ? loadLessonImages(lesson, imageDirectory ||
        (() => { throw new Error(`Lesson images need the ${imageFolderName(lesson.id)} directory`); })()) : undefined;
    return renderPage(lesson, subject, url, images);
}

function within(file, directory) {
    const relative = path.relative(directory, file);
    return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

// Resolve links in existing ancestors even when the final output does not exist.
function canonical(file) {
    try {
        fs.lstatSync(file);
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        const parent = path.dirname(file);
        if (parent === file) throw new Error(`Cannot resolve path: ${file}`);
        return path.join(canonical(parent), path.basename(file));
    }
    return fs.realpathSync(file);
}

function build(request) {
    const keys = ['operation', 'subject', 'artifactDirectory', 'inputPath', 'outputPath', 'publicationPath', 'overwriteApproved'];
    if (!request || typeof request !== 'object' || Array.isArray(request)) throw new Error('Build handoff must be an object');
    for (const key of Object.keys(request)) if (!keys.includes(key)) throw new Error(`Unknown handoff field: ${key}`);
    if (request.operation !== 'build') throw new Error('Expected operation: build');
    const supported = capabilities(request.subject);
    if (request.overwriteApproved !== undefined && typeof request.overwriteApproved !== 'boolean') throw new Error('overwriteApproved must be a boolean');
    for (const key of ['artifactDirectory', 'inputPath', 'outputPath']) {
        if (typeof request[key] !== 'string' || !path.isAbsolute(request[key])) throw new Error(`${key} must be an absolute path`);
    }
    const root = canonical(path.resolve(__dirname, '..', '..'));
    const directory = canonical(request.artifactDirectory);
    const input = canonical(request.inputPath);
    const output = canonical(request.outputPath);
    if (within(directory, root) || within(input, root) || within(output, root)) throw new Error('Draft artifacts must stay outside the repository; publication requires separate approval');
    if (!within(input, directory) || !within(output, directory)) throw new Error('Input and output must resolve inside artifactDirectory (including links)');
    if (input === output || path.extname(output).toLowerCase() !== '.html') throw new Error('Output must be a separate .html file');
    const lesson = JSON.parse(fs.readFileSync(input, 'utf8'));
    validateLesson(request.subject, lesson);
    const lessonUrl = getPublicationUrl(request.subject, lesson.id, request.publicationPath);
    let images;
    let imageDirectory;
    if (checkImagePaths(lesson, request.publicationPath)) {
        if (path.basename(output) !== `${lesson.id}.html`) throw new Error(`Lessons with images must be built as ${lesson.id}.html next to ${imageFolderName(lesson.id)}`);
        imageDirectory = canonical(path.join(path.dirname(output), imageFolderName(lesson.id)));
        if (!within(imageDirectory, directory) || within(imageDirectory, root)) throw new Error('Image folder must resolve inside artifactDirectory (including links)');
        images = loadLessonImages(lesson, imageDirectory);
    }
    const html = renderPage(lesson, request.subject, lessonUrl, images);
    if (fs.existsSync(output) && fs.statSync(output).nlink > 1) throw new Error('Output has multiple hard links; choose a new artifact path');
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, html, { encoding: 'utf8', flag: request.overwriteApproved ? 'w' : 'wx' });
    return {
        inputPath: input, outputPath: output, publicationUrl: lessonUrl,
        ...(images ? { imageDirectory, images: Object.keys(images.files) } : {}),
        generation: supported.generation, assessment: supported.assessment, limitations: supported.limitations
    };
}

if (require.main === module) {
    try {
        const [operation, argument, ...extra] = process.argv.slice(2);
        if (extra.length || !argument || !['capabilities', 'build'].includes(operation)) {
            throw new Error('Usage: node tools\\tutor-website\\build.js capabilities <history|maths|english|biology> OR build <handoff.json>');
        }
        const result = operation === 'capabilities' ? capabilities(argument) : build(JSON.parse(fs.readFileSync(argument, 'utf8')));
        console.log(JSON.stringify(result, null, 2));
    } catch (error) {
        console.error(`Tutor website failed: ${error.message}`);
        process.exitCode = 1;
    }
}

module.exports = { capabilities, getPublicationUrl, renderLesson, build };
