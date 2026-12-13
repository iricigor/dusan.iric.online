'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createQrSvg } = require('../../tools/tutor-website/qr.js');
const { loadLessonImages } = require('../../tools/tutor-website/images.js');

const site = path.join(__dirname, '..', '..', 'site');
const read = relative => fs.readFileSync(path.join(site, ...relative.split('/')), 'utf8');
const routes = JSON.parse(read('staticwebapp.config.json')).routes;
const catalogue = read('lessons/index.html');
const moves = [
    ['test/david-a-golias.html', 'history/david-a-golias.html'],
    ['test/gemini-code-1790835815439.html', 'history/ceske-dejiny-od-praveku-k-habsburkum.html'],
    ['test/osvicenstvi-a-vynalezy.html', 'history/archive/osvicenstvi-a-vynalezy.html'],
    ['test/osvicenstvi-a-vynalezy-v2.html', 'history/osvicenstvi-a-vynalezy.html'],
    ['velka-valka-a-masaryk.html', 'history/velka-valka-a-masaryk.html'],
    ['test/velka-valka-a-masaryk.html', 'history/archive/velka-valka-a-masaryk.html'],
    ['test/zlomky.html', 'maths/zlomky.html'],
    ['test/rovnice-patrani-po-nezname.html', 'maths/rovnice-patrani-po-nezname.html'],
    ['test/birthdays-months-and-possessives.html', 'english/birthdays-months-and-possessives.html'],
    ['test/birthday-possessives-practice.html', 'english/birthday-possessives-practice.html']
];

test('every moved lesson has a direct permanent redirect to a published page', () => {
    assert.equal(new Set(routes.map(route => route.route)).size, routes.length);
    for (const [from, to] of moves) {
        const rule = routes.find(route => route.route === `/${from}`);
        assert.deepEqual(rule, { route: `/${from}`, redirect: `/${to}`, statusCode: 301 });
        assert.ok(!routes.some(route => route.route === rule.redirect), `Redirect chain: ${from}`);
        assert.ok(read(to).startsWith('<!'), `Missing HTML destination: ${to}`);
        assert.ok(!fs.existsSync(path.join(site, ...from.split('/'))), `Legacy file still present: ${from}`);
    }
});

test('the catalogue groups every lesson and clearly separates archives', () => {
    const expected = [
        ...moves.map(([, to]) => to),
        'history/defenestrace.html',
        'history/prvni-ceskoslovenska-republika.html',
        'history/druha-svetova-valka.html'
    ];
    const lessonLinks = [...catalogue.matchAll(/href="\/((?:history|maths|english)\/[^"]+\.html)"/g)]
        .map(match => match[1]);
    assert.deepEqual(lessonLinks.sort(), expected.sort());
    for (const subject of ['history', 'maths', 'english']) {
        const section = catalogue.match(new RegExp(`<section id="${subject}"[\\s\\S]*?</section>`))?.[0];
        assert.ok(section, `Missing ${subject} section`);
        for (const match of section.matchAll(/href="\/([^"]+\.html)"/g)) {
            assert.ok(match[1].startsWith(`${subject}/`), `Wrong subject: ${match[1]}`);
        }
    }
    for (const match of catalogue.matchAll(/href="\/history\/archive\/[^"]+">([^<]+)</g)) {
        assert.match(match[1], /archiv/);
    }
    const index = read('i/index.html');
    assert.doesNotMatch(index, /staticwebapp\.config\.json|-img\//);
    for (const to of expected) assert.ok(index.includes(`href="../${to}"`), `Index missing ${to}`);
    assert.ok(index.includes('href="../lessons/index.html"'));
});

test('sharing links and QR symbols point directly to the new URLs', () => {
    const withSharing = moves.filter(([from]) => ![
        'test/gemini-code-1790835815439.html',
        'test/osvicenstvi-a-vynalezy.html',
        'test/zlomky.html'
    ].includes(from));
    for (const [from, to] of withSharing) {
        const html = read(to);
        const url = `https://dusan.iric.online/${to}`;
        const share = html.match(/<aside class="lesson-share"[\s\S]*?<\/aside>/)?.[0];
        assert.ok(share, `Missing sharing block: ${to}`);
        assert.ok(share.includes(`href="${url}">${url}</a>`));
        assert.equal(share.match(/<svg[\s\S]*?<\/svg>/)?.[0], createQrSvg(url));
        assert.ok(!html.includes(`https://dusan.iric.online/${from}`), `Stale URL: ${to}`);
    }
});

test('illustrated WW1 assets remain adjacent and old image URLs redirect directly', () => {
    const html = read('history/velka-valka-a-masaryk.html');
    const lesson = JSON.parse(html.match(/<script id="lesson-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const metadata = JSON.parse(html.match(/<script id="lesson-images" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const folder = 'velka-valka-a-masaryk-img';
    const loaded = loadLessonImages(lesson, path.join(site, 'history', folder));
    assert.deepEqual(metadata, loaded);
    for (const file of [...Object.keys(loaded.files), 'manifest.json']) {
        const rule = routes.find(route => route.route === `/${folder}/${file}`);
        assert.deepEqual(rule, {
            route: `/${folder}/${file}`, redirect: `/history/${folder}/${file}`, statusCode: 301
        });
        assert.ok(!routes.some(route => route.route === rule.redirect));
    }
    const archive = read('history/archive/velka-valka-a-masaryk.html');
    const oldLesson = JSON.parse(archive.match(/<script id="lesson-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(oldLesson.questions.length, 50);
    assert.equal(lesson.questions.length, 52);
    assert.doesNotMatch(archive, /<script id="lesson-images"/);
});
