'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build, capabilities, renderLesson } = require('../build.js');
const { validateLesson } = require('../validate.js');
const { IMAGE_LIMITS, readWebpSize, convertToWebp } = require('../images.js');
const history = require('../examples/defenestrace.json');
const biology = require('../examples/rostliny-a-zivocichove.json');
const { mathsLesson } = require('./fixture.js');

// Header-only lossless WebP: enough for build-time validation, not for decoding.
function webp(width, height, bytes = 64) {
    const buffer = Buffer.alloc(Math.max(bytes, 30) + (Math.max(bytes, 30) % 2));
    buffer.write('RIFF', 0, 'latin1');
    buffer.writeUInt32LE(buffer.length - 8, 4);
    buffer.write('WEBPVP8L', 8, 'latin1');
    buffer.writeUInt32LE(buffer.length - 20, 16);
    buffer[20] = 0x2f;
    buffer.writeUInt32LE(((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14), 21);
    return buffer;
}

function illustrated() {
    const lesson = structuredClone(history);
    lesson.topicImage = 'topic.webp';
    lesson.chunks[0].image = 'prazska-defenestrace.webp';
    lesson.chunks[2].image = 'zimni-kral.webp';
    return lesson;
}

const manifest = {
    'topic.webp': { alt: 'Pražský hrad nad Vltavou.', caption: 'Praha v roce 1618', prompt: 'Prague Castle above the river, 1618, soft illustration' },
    'prazska-defenestrace.webp': { alt: 'Muži vyhazují úředníky z okna hradu.', prompt: 'Defenestration scene, no text' },
    'zimni-kral.webp': { alt: 'Král v zimním plášti.', caption: 'Zimní král', prompt: 'A king in a winter cloak, no likeness' }
};

function setup(t, { lesson = illustrated(), files = { 'topic.webp': webp(800, 533), 'prazska-defenestrace.webp': webp(600, 450), 'zimni-kral.webp': webp(450, 600) }, entries = manifest } = {}) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tutor-images-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const images = path.join(directory, `${lesson.id}-img`);
    fs.mkdirSync(images);
    for (const [file, content] of Object.entries(files)) fs.writeFileSync(path.join(images, file), content);
    if (entries) fs.writeFileSync(path.join(images, 'manifest.json'), JSON.stringify(entries));
    const inputPath = path.join(directory, `${lesson.id}.json`);
    fs.writeFileSync(inputPath, JSON.stringify(lesson));
    const request = { operation: 'build', subject: lesson.subject || 'history', artifactDirectory: directory, inputPath, outputPath: path.join(directory, `${lesson.id}.html`) };
    return { directory, images, request, lesson };
}

test('WebP headers report lossy, lossless and extended dimensions and reject other content', () => {
    assert.deepEqual(readWebpSize(webp(800, 600)), { width: 800, height: 600 });
    const lossy = webp(1, 1);
    lossy.write('VP8 ', 12, 'latin1');
    lossy.set([0x9d, 0x01, 0x2a], 23);
    lossy.writeUInt16LE(640, 26);
    lossy.writeUInt16LE(480, 28);
    assert.deepEqual(readWebpSize(lossy), { width: 640, height: 480 });
    const extended = webp(1, 1);
    extended.write('VP8X', 12, 'latin1');
    extended[20] = 0;
    extended.writeUIntLE(599, 24, 3);
    extended.writeUIntLE(799, 27, 3);
    assert.deepEqual(readWebpSize(extended), { width: 600, height: 800 });
    extended[20] = 0x02;
    assert.throws(() => readWebpSize(extended), /animated/);
    assert.throws(() => readWebpSize(Buffer.from('\x89PNG\r\n\x1a\n'.padEnd(40, '\0'), 'latin1')), /RIFF\/WEBP/);
    assert.throws(() => readWebpSize(webp(10, 10).subarray(0, 40)), /RIFF size/);
});

test('history lessons accept optional image file names; unsupported subjects and invalid names are rejected', () => {
    assert.equal(validateLesson('history', illustrated()).topicImage, 'topic.webp');
    for (const name of ['Topic.webp', 'topic.png', 'img/topic.webp', '../topic.webp', 'topic image.webp', 'https://x.cz/a.webp']) {
        assert.throws(() => validateLesson('history', { ...illustrated(), topicImage: name }), /topicImage/, name);
    }
    const duplicate = illustrated();
    duplicate.chunks[1].image = 'topic.webp';
    assert.throws(() => validateLesson('history', duplicate), /used only once/);
    assert.throws(() => validateLesson('maths', { ...mathsLesson(), topicImage: 'topic.webp' }), /only for history and biology/);
    assert.equal(capabilities('history').images.format, 'webp');
    assert.equal(capabilities('history').images.embedded, false);
    assert.equal(capabilities('maths').images, undefined);
});

test('biology reuses guarded topic and chunk images without adding years or changing lesson data', t => {
    const lesson = structuredClone(biology);
    lesson.topicImage = 'topic.webp';
    lesson.chunks[0].image = 'rostlina.webp';
    lesson.chunks[6].image = 'plody.webp';
    const entries = {
        'topic.webp': { alt: 'Rostliny a živočichové.', prompt: 'Simple educational diagram' },
        'rostlina.webp': { alt: 'Kořen, stonek, list a květ s popisky.', caption: 'Části rostliny', prompt: 'Labelled plant diagram' },
        'plody.webp': { alt: 'Švestka, jablko a rajče v řezu.', prompt: 'Labelled fruit diagram' }
    };
    const { request, images } = setup(t, {
        lesson, entries,
        files: { 'topic.webp': webp(800, 533), 'rostlina.webp': webp(450, 600), 'plody.webp': webp(600, 450) }
    });
    assert.equal(validateLesson('biology', lesson), lesson);
    assert.deepEqual(capabilities('biology').images, capabilities('history').images);
    assert.throws(() => renderLesson('biology', lesson), /Lesson images need/);
    assert.throws(() => build({ ...request, outputPath: path.join(request.artifactDirectory, 'other.html') }), /must be built as/);
    const result = build(request);
    assert.equal(result.imageDirectory, fs.realpathSync(images));
    assert.deepEqual(result.images.sort(), Object.keys(entries).sort());
    const html = fs.readFileSync(request.outputPath, 'utf8');
    assert.deepEqual(JSON.parse(html.match(/id="lesson-data" type="application\/json">([\s\S]*?)<\/script>/)[1]), lesson);
    assert.equal(JSON.parse(html.match(/id="lesson-images" type="application\/json">([\s\S]*?)<\/script>/)[1]).files['rostlina.webp'].alt, entries['rostlina.webp'].alt);
    assert.doesNotMatch(html, /data:image\/webp/);
    lesson.chunks[1].image = 'rostlina.webp';
    assert.throws(() => validateLesson('biology', lesson), /used only once/);
});

test('build links verified images from <lesson-id>-img without embedding them or changing exported lesson data', t => {
    const { request, images, lesson } = setup(t);
    const result = build(request);
    assert.equal(result.imageDirectory, fs.realpathSync(images));
    assert.deepEqual(result.images.sort(), Object.keys(manifest).sort());
    const html = fs.readFileSync(request.outputPath, 'utf8');
    assert.deepEqual(JSON.parse(html.match(/id="lesson-data" type="application\/json">([\s\S]*?)<\/script>/)[1]), lesson);
    const metadata = JSON.parse(html.match(/id="lesson-images" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(metadata.folder, `${lesson.id}-img`);
    assert.deepEqual(metadata.files['zimni-kral.webp'], { width: 450, height: 600, alt: manifest['zimni-kral.webp'].alt, caption: 'Zimní král' });
    assert.doesNotMatch(html, /data:image\/webp|no likeness|UklGR/);
    assert.doesNotMatch(renderLesson('history', history), /id="lesson-images"/);
});

test('build rejects image folders that break the agreed naming, manifest and size rules', async t => {
    const cases = [
        [{ files: { 'topic.webp': webp(800, 533), 'prazska-defenestrace.webp': webp(600, 450) } }, /zimni-kral\.webp: missing or unreadable/],
        [{ files: { 'topic.webp': webp(801, 500), 'prazska-defenestrace.webp': webp(600, 450), 'zimni-kral.webp': webp(450, 600) } }, /801×500 exceeds/],
        [{ files: { 'topic.webp': webp(800, 533), 'prazska-defenestrace.webp': webp(600, 450), 'zimni-kral.webp': webp(601, 800) } }, /601×800 exceeds/],
        [{ files: { 'topic.webp': webp(800, 533, IMAGE_LIMITS.maxBytes + 2), 'prazska-defenestrace.webp': webp(600, 450), 'zimni-kral.webp': webp(450, 600) } }, /exceeds 153600 bytes/],
        [{ files: { 'topic.webp': Buffer.from('not an image'.padEnd(40)), 'prazska-defenestrace.webp': webp(600, 450), 'zimni-kral.webp': webp(450, 600) } }, /topic\.webp: not a valid WebP/],
        [{ files: { 'topic.webp': webp(800, 533), 'prazska-defenestrace.webp': webp(600, 450), 'zimni-kral.webp': webp(450, 600), 'extra.png': webp(10, 10) } }, /extra\.png: unexpected entry/],
        [{ entries: { ...manifest, 'topic.webp': undefined } }, /topic\.webp is missing from manifest\.json/],
        [{ entries: { ...manifest, 'unused.webp': manifest['topic.webp'] } }, /unused\.webp: not referenced/],
        [{ entries: { ...manifest, 'topic.webp': { prompt: 'x', caption: ' ' } } }, /topic\.webp: missing alt[\s\S]*caption: expected nonblank/],
        [{ entries: { ...manifest, 'topic.webp': { ...manifest['topic.webp'], credit: 'x' } } }, /unknown property credit/],
        [{ entries: null }, /manifest\.json: cannot read valid JSON/]
    ];
    for (const [options, expected] of cases) {
        await t.test(String(expected), t => {
            const { request } = setup(t, options);
            assert.throws(() => build(request), expected);
            assert.equal(fs.existsSync(request.outputPath), false);
        });
    }
});

test('image lessons must keep the HTML name, publication name and folder together inside the artifacts', t => {
    const { request, images, directory, lesson } = setup(t);
    assert.throws(() => build({ ...request, outputPath: path.join(directory, 'lesson.html') }), /must be built as defenestrace-a-bila-hora\.html/);
    assert.throws(() => build({ ...request, publicationPath: 'history/bila-hora.html' }), /published as defenestrace-a-bila-hora\.html/);
    assert.equal(build({ ...request, publicationPath: `history/${lesson.id}.html` }).publicationUrl, `https://dusan.iric.online/history/${lesson.id}.html`);
    assert.throws(() => build({ ...request, outputPath: path.join(directory, 'nested', `${lesson.id}.html`) }), /cannot read image folder/);
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'tutor-images-outside-'));
    t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
    fs.renameSync(images, path.join(outside, 'moved'));
    fs.symlinkSync(path.join(outside, 'moved'), images, 'junction');
    assert.throws(() => build({ ...request, overwriteApproved: true }), /Image folder must resolve inside artifactDirectory/);
});

test('the converter refuses repository outputs and non-kebab WebP names before starting a browser', async () => {
    const input = path.join(os.tmpdir(), 'source.png');
    await assert.rejects(convertToWebp(input, path.join(os.tmpdir(), 'Topic.webp'), { browserPath: 'none' }), /lowercase kebab-case/);
    await assert.rejects(convertToWebp(input, path.join(__dirname, 'topic.webp'), { browserPath: 'none' }), /outside the repository/);
    await assert.rejects(convertToWebp('relative.png', path.join(os.tmpdir(), 'topic.webp')), /absolute path/);
});
