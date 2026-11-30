'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');
const { renderLesson } = require('../build.js');
const { IMAGE_LIMITS, convertToWebp, readWebpSize } = require('../images.js');
const history = require('../examples/defenestrace.json');
const biology = require('../examples/rostliny-a-zivocichove.json');
const { browserPath, openBrowser } = require('./helpers/browser.js');

// Mimics the image tool's PNG output with a detailed RGB pattern.
function png(width, height) {
    const row = width * 3 + 1;
    const raw = Buffer.alloc(row * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) raw.set([(x * 7) % 256, (y * 5) % 256, ((x ^ y) * 3) % 256], y * row + 1 + x * 3);
    }
    const table = Array.from({ length: 256 }, (_, n) => {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        return c >>> 0;
    });
    const crc = data => (data.reduce((c, byte) => table[(c ^ byte) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
    const chunk = (type, data) => {
        const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(data.length);
        const check = Buffer.alloc(4);
        check.writeUInt32BE(crc(body));
        return Buffer.concat([size, body, check]);
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 2], 8);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
        chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

for (const subject of ['history', 'biology']) {
test(`converted AI images load offline beside or below ${subject} explanations and stack on narrow screens`, {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 120000
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    const lesson = structuredClone(subject === 'history' ? history : biology);
    const images = path.join(directory, `${lesson.id}-img`);
    const sources = { 'topic.webp': [1536, 1024], 'okno.webp': [1024, 1536], 'snem.webp': [1024, 1024], 'kral.webp': [1024, 1536] };
    for (const [file, [width, height]] of Object.entries(sources)) {
        const source = path.join(directory, `${file}.png`);
        fs.writeFileSync(source, png(width, height));
        const result = await convertToWebp(source, path.join(images, file), { removeSource: true });
        assert.equal(fs.existsSync(source), false);
        assert.ok(result.bytes <= IMAGE_LIMITS.maxBytes);
        assert.deepEqual(readWebpSize(fs.readFileSync(result.outputPath)), { width: result.width, height: result.height });
    }
    assert.deepEqual(readWebpSize(fs.readFileSync(path.join(images, 'topic.webp'))), { width: 800, height: 533 });
    assert.deepEqual(readWebpSize(fs.readFileSync(path.join(images, 'okno.webp'))), { width: 533, height: 800 });
    assert.deepEqual(readWebpSize(fs.readFileSync(path.join(images, 'snem.webp'))), { width: 600, height: 600 });
    lesson.topicImage = 'topic.webp';
    lesson.chunks[0].image = 'okno.webp';
    lesson.chunks[1].image = 'snem.webp';
    lesson.chunks[2].image = 'kral.webp';
    fs.writeFileSync(path.join(images, 'manifest.json'), JSON.stringify({
        'topic.webp': { alt: 'Pražský hrad nad řekou.', caption: 'Praha kolem roku 1618', prompt: 'Prague castle, 1618' },
        'okno.webp': { alt: 'Otevřené okno hradní kanceláře.', caption: 'Okno kanceláře', prompt: 'castle window' },
        'snem.webp': { alt: 'Shromáždění stavů v sále.', prompt: 'estates assembly' },
        'kral.webp': { alt: 'Král v zimním plášti.', prompt: 'king in winter cloak' }
    }));
    const file = path.join(directory, `${lesson.id}.html`);
    fs.writeFileSync(file, renderLesson(subject, lesson, undefined, images));
    await client.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100 && !await evaluate(`!!document.querySelector('[data-learning-card]')`); attempt++) await delay(20);
    const layout = () => evaluate(`(async () => {
        await window.switchTutorTab('learning');
        const figures = [...document.querySelectorAll('.lesson-figure')];
        for (const figure of figures) {
            const image = figure.querySelector('img');
            image.scrollIntoView();
            await image.decode();
        }
        const box = element => element.getBoundingClientRect();
        const card = index => document.getElementById('learning-chunk-' + index);
        const side = index => {
            const figure = box(card(index).querySelector('.lesson-figure'));
            const prompt = box(card(index).querySelector('.hint-prompt'));
            const footer = box(card(index).querySelector('.learning-card-footer'));
            return { float: getComputedStyle(card(index).querySelector('.lesson-figure')).float,
                beside: prompt.top < figure.bottom && (prompt.right <= figure.left + 1 || prompt.left >= figure.right - 1),
                below: figure.top >= prompt.bottom - 1, above: figure.bottom <= prompt.top + 1, footerClear: footer.top >= figure.bottom - 1,
                fits: figure.left >= box(card(index)).left && figure.right <= box(card(index)).right };
        };
        const wide = card(1);
        return {
            loaded: figures.map(figure => figure.querySelector('img').naturalWidth),
            masks: figures.map(figure => getComputedStyle(figure.querySelector('img')).maskImage),
            widths: figures.map(figure => box(figure.querySelector('img')).width),
            alts: figures.map(figure => figure.querySelector('img').alt),
            captions: figures.map(figure => figure.querySelector('figcaption')?.textContent || null),
            notes: [...document.querySelectorAll('.ai-note')].map(note => note.closest('.learning-intro') && note.textContent),
            introFigure: !!document.querySelector('.learning-intro .lesson-figure img[src="${lesson.id}-img/topic.webp"]'),
            first: side(0), wide: side(1), third: side(2),
            wideOrder: [...wide.children].indexOf(wide.querySelector('.lesson-figure')) > [...wide.children].indexOf(wide.querySelector('.hint-prompt')),
            cards: document.querySelectorAll('[data-learning-card]').length,
            overflow: document.documentElement.scrollWidth > innerWidth
        };
    })()`);
    const desktop = await layout();
    assert.deepEqual(desktop.loaded, [800, 533, 600, 533]);
    assert.ok(desktop.masks.every(mask => mask.includes('linear-gradient')));
    if (subject === 'biology') {
        assert.deepEqual([desktop.widths[0], desktop.widths[1], desktop.widths[3]], [800, 320, 320]);
        assert.ok(desktop.widths[2] >= 320 && desktop.widths[2] < 600, `1200: the side image shrinks within its track (${desktop.widths[2]})`);
        for (const width of [1440, 1920]) {
            await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
            const wideScreen = await layout();
            assert.deepEqual(wideScreen.widths, [800, 320, 600, 320], `${width}: diagrams use source width without upscaling`);
            assert.ok(wideScreen.first.fits && wideScreen.third.fits && wideScreen.wide.fits);
            assert.ok(wideScreen.first.beside && wideScreen.third.beside && wideScreen.wide.beside && wideScreen.wide.footerClear);
            assert.equal(wideScreen.overflow, false);
            await capture(`images-${width}`);
        }
        for (const [width, beside] of [[1023, false], [1024, true]]) {
            await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
            const boundary = await layout();
            assert.equal(boundary.wide.beside, beside, `${width}: wide diagram placement`);
            assert.equal(boundary.wide.below, !beside, `${width}: stacked below the text`);
            assert.ok(boundary.widths[2] >= 320 && boundary.wide.fits && !boundary.overflow, `${width}: readable diagram fits`);
        }
        await client.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
        await layout();
    }
    assert.deepEqual(desktop.alts, ['Pražský hrad nad řekou.', 'Otevřené okno hradní kanceláře.', 'Shromáždění stavů v sále.', 'Král v zimním plášti.']);
    assert.deepEqual(desktop.captions, ['Praha kolem roku 1618', 'Okno kanceláře', null, null]);
    assert.deepEqual(desktop.notes, [subject === 'history'
        ? 'Obrázky jsou ilustrace vytvořené pomocí AI, nejsou to dobové prameny.'
        : 'Obrázky jsou ilustrace vytvořené pomocí AI. Pomáhají s učením, nejsou to fotografie.']);
    assert.ok(desktop.introFigure);
    assert.deepEqual([desktop.first.float, desktop.third.float, desktop.wide.float], ['right', 'left', 'none']);
    assert.ok(desktop.first.beside && desktop.third.beside && desktop.first.footerClear && desktop.third.footerClear, JSON.stringify(desktop));
    assert.ok((subject === 'biology' ? desktop.wide.beside && desktop.wide.footerClear : desktop.wide.below) &&
        desktop.wideOrder && desktop.wide.fits, JSON.stringify(desktop.wide));
    assert.equal(desktop.cards, lesson.chunks.length);
    assert.equal(desktop.overflow, false);
    const show = selector => evaluate(`scrollTo(0, document.querySelector('${selector}').getBoundingClientRect().top + scrollY -
        document.getElementById('page-header').getBoundingClientRect().height - 16)`);
    await show('.learning-intro');
    await capture('images-intro');
    await show('#learning-chunk-0');
    await capture('images-portrait');
    await show('#learning-chunk-1');
    await capture('images-wide');
    const interaction = await evaluate(`(() => {
        const card = document.getElementById('learning-chunk-0');
        card.querySelector('.hint-toggle').click();
        card.querySelector('.explored-control input').click();
        const theme = document.getElementById('theme');
        const before = theme.getAttribute('aria-checked');
        theme.click();
        return { hint: card.querySelector('.hint-toggle').getAttribute('aria-expanded'), explored: card.dataset.explored,
            toggled: theme.getAttribute('aria-checked') !== before,
            caption: getComputedStyle(card.querySelector('figcaption')).color !== getComputedStyle(card).backgroundColor };
    })()`);
    assert.deepEqual(interaction, { hint: 'true', explored: 'true', toggled: true, caption: true });
    await capture('images-other-theme');
    await client.send('Emulation.setDeviceMetricsOverride', { width: 400, height: 800, deviceScaleFactor: 1, mobile: true });
    const narrow = await layout();
    assert.deepEqual(narrow.masks, desktop.masks);
    assert.deepEqual([narrow.first.float, narrow.third.float], ['none', 'none']);
    assert.ok(narrow.first.above && narrow.third.above && narrow.first.fits && narrow.third.fits && narrow.wide.fits, JSON.stringify(narrow));
    assert.equal(narrow.overflow, false);
    if (subject === 'biology') {
        for (const width of [320, 375, 550, 551, 768]) {
            await client.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: width <= 550 });
            const responsive = await layout();
            assert.ok(responsive.first.fits && responsive.third.fits && responsive.wide.fits, `${width}: all figures fit`);
            assert.ok(responsive.widths.every((size, index) => size <= responsive.loaded[index]), `${width}: no upscaling`);
            assert.equal(responsive.overflow, false, `${width}: no horizontal overflow`);
            assert.ok(responsive.wide.below, `${width}: wide diagram stacks below the text`);
            if (width <= 550) {
                assert.deepEqual([responsive.first.float, responsive.third.float], ['none', 'none']);
                assert.ok(responsive.first.above && responsive.third.above);
            }
        }
        await client.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 1, mobile: true });
        await layout();
    }
    await show('#learning-chunk-0');
    await capture('images-narrow');
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});
}
