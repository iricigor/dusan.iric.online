'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createQrSvg } = require('./qr.js');

function readRuntimeSource(subject) {
    if (!['history', 'maths', 'english', 'biology'].includes(subject)) throw new Error(`Unsupported subject: ${subject}`);
    return [
        'assessment.js', 'highlights.js', 'learning.js', ...(subject === 'english' ? ['speech.js'] : []), 'runtime.js',
        path.join('runtime', 'learning.js'), path.join('runtime', 'navigation.js'),
        path.join('runtime', 'results.js'), path.join('runtime', 'quiz.js'),
        ...(['history', 'biology'].includes(subject) ? ['knowledge.js'] : []), `${subject}.js`
    ]
        .map(file => fs.readFileSync(path.join(__dirname, file), 'utf8')).join('\n');
}

function renderPage(lesson, subject, publicationUrl, images) {
    if (!['history', 'maths', 'english', 'biology'].includes(subject)) throw new Error(`Unsupported subject: ${subject}`);
    const escapeHtml = text => text.replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
    const json = value => JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,
        char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
    const replacements = {
        TITLE: escapeHtml(lesson.topic),
        FAVICON: encodeURIComponent(fs.readFileSync(path.join(__dirname, 'favicon.svg'), 'utf8')).replace(/'/g, '%27'),
        WEBPAGE_LOGO: fs.readFileSync(path.join(__dirname, 'webpage-logo.svg'), 'utf8'),
        SUBJECT: { history: 'Dějepis', maths: 'Matematika', english: 'Angličtina', biology: 'Přírodověda' }[subject],
        SUBJECT_ID: subject,
        VOICE_SWITCH: subject === 'english' ? '<div class="settings-row"><span id="voice-label">Hlas předčítání</span><button id="voice-switch" class="voice-switch" type="button" role="switch" aria-label="Ženský hlas" aria-checked="false" hidden></button></div>' : '',
        VOICE_WARNING: subject === 'english' ? '<p id="voice-warning" class="voice-warning callout callout-warning" role="status" aria-live="polite" aria-atomic="true" hidden></p>' : '',
        TIMING: ['history', 'biology'].includes(subject) ? '<div id="bonus" aria-hidden="true"><div id="bonus-bar"></div></div>' : '',
        SHARE: `<aside class="lesson-share" aria-label="Odkaz na lekci"><div><p>Otevři si tuto lekci na jiném zařízení naskenováním QR kódu nebo kliknutím na odkaz:</p><a href="${escapeHtml(publicationUrl)}">${escapeHtml(publicationUrl)}</a></div>${createQrSvg(publicationUrl)}</aside>`,
        STYLES: fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8'),
        DATA: json(lesson),
        IMAGES: images ? `\n    <script id="lesson-images" type="application/json">${json(images)}</script>` : '',
        APP: readRuntimeSource(subject)
    };
    return fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8')
        .replace(/@@(TITLE|FAVICON|WEBPAGE_LOGO|SUBJECT|SUBJECT_ID|VOICE_SWITCH|VOICE_WARNING|TIMING|SHARE|STYLES|DATA|IMAGES|APP)@@/g, (_, key) => replacements[key]);
}

module.exports = { renderPage, readRuntimeSource };
