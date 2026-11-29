'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');
const { renderLesson } = require('../build.js');
const lesson = require('../examples/my-collections.json');
const { browserPath, openBrowser } = require('./helpers/browser.js');

test('English groups, chapters and line layouts preserve source, highlights and compact card actions', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 60000
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    await client.send('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
        Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
            getVoices: () => [{ name: 'Test English', lang: 'en-GB', localService: true, default: true }],
            addEventListener() {}, cancel() {}, pause() {}, resume() {},
            speak(utterance) { window.lastUtterance = utterance; utterance.onstart(); }
        } });
    ` });
    const source = structuredClone(lesson);
    source.original = [
        { group: 'Komiks', heading: 'Obrázek 1', language: 'en-GB', panelDescription: 'Dítě ukazuje sbírku.', text: 'My collektion!' },
        { heading: 'Obrázek 2', language: 'en-GB', panelDescription: 'Kamarád se usmívá.', text: '' },
        { group: 'Vysvětlení', heading: 'Sbírka', language: 'en-GB', text: 'This is my collection.' }
    ];
    source.originalNotes = [{ section: 0, quote: 'collektion', kind: 'spelling', explanation: 'Správně je collection.' }];
    source.chunks[0].chapter = 'Slova a příklady';
    source.chunks[0].layout = 'examples';
    source.chunks[0].sentences = ['I have a collection.', 'It is my collection.'];
    source.chunks[0].audio = { text: source.chunks[0].sentences.join(' '), language: 'en-GB' };
    source.chunks[1].layout = 'dialogue';
    source.chunks[2].chapter = 'Čtení a poslech';
    source.chunks[2].layout = 'reading';
    source.highlights = [{ target: 'chunks.0.sentences', quote: source.chunks[0].sentences[1], color: 'yellow' }];
    const file = path.join(directory, 'english-structure.html');
    fs.writeFileSync(file, renderLesson('english', source));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate(`!!document.querySelector('[data-learning-card]')`)) break;
        await delay(20);
    }
    const structure = await evaluate(`(async () => {
        const originals = [...document.querySelectorAll('#original-content article')];
        const groups = [...document.querySelectorAll('.source-group')];
        await window.switchTutorTab('learning');
        const first = document.getElementById('learning-chunk-0');
        first.querySelector('.hint-toggle').click();
        const explanation = first.querySelector('.hint-toggle').getAttribute('aria-expanded') === 'true';
        first.querySelector('.explored-control input').click();
        const glossary = first.querySelector('.term');
        glossary.click();
        const popup = document.getElementById('definition').matches(':popover-open');
        document.getElementById('definition-close').click();
        const passage = first.querySelector('.english-passage');
        const authored = [...passage.querySelectorAll('mark[data-highlight-color="yellow"]')].map(mark => mark.textContent).join('');
        const range = document.createRange();
        range.selectNodeContents(passage);
        document.getSelection().removeAllRanges();
        document.getSelection().addRange(range);
        document.dispatchEvent(new Event('selectionchange'));
        document.querySelector('[data-highlight-action="blue"]').click();
        const saved = JSON.parse(sessionStorage.getItem('tutor-highlights:v1:english:' +
            JSON.parse(document.getElementById('lesson-data').textContent).id));
        return {
            originals: originals.map(card => card.querySelector('.original-text').textContent),
            groups: groups.map(group => ({ title: group.querySelector('h2').textContent, cards: group.querySelectorAll('article').length })),
            silent: !originals[1].querySelector('.listening-toggle'),
            noteBeforeFooter: !!(originals[0].querySelector('.original-note').compareDocumentPosition(
                originals[0].querySelector('.original-card-footer')) & Node.DOCUMENT_POSITION_FOLLOWING),
            chapters: [...document.querySelectorAll('.learning-chapter > h2')].map(title => title.textContent),
            headings: [...document.querySelectorAll('[data-learning-card]')].every(card => !!card.querySelector('h3')),
            examples: first.querySelectorAll('.english-examples > p').length,
            dialogue: document.querySelectorAll('#learning-chunk-1 .english-dialogue > p').length,
            reading: document.querySelectorAll('#learning-chunk-2 .english-reading > p').length,
            blue: [...passage.querySelectorAll('mark[data-highlight-color="blue"]')].map(mark => mark.textContent).join(''),
            saved: saved.edits[0], authored, explanation, popup,
            complete: first.dataset.explored === 'true',
            counter: document.getElementById('learning-counter').textContent,
            warning: !document.getElementById('highlight-warning').hidden
        };
    })()`);
    assert.deepEqual(structure.originals, source.original.map(section => section.text));
    assert.deepEqual(structure.groups, [{ title: 'Komiks', cards: 2 }, { title: 'Vysvětlení', cards: 1 }]);
    assert.deepEqual(structure.chapters, ['Slova a příklady', 'Čtení a poslech']);
    assert.equal(structure.examples, 2);
    assert.equal(structure.dialogue, source.chunks[1].sentences.length);
    assert.equal(structure.reading, 1);
    assert.equal(structure.blue, source.chunks[0].sentences.join(''));
    assert.equal(structure.authored, source.chunks[0].sentences[1]);
    assert.deepEqual(structure.saved, {
        target: 'chunks.0.sentences', text: source.chunks[0].sentences.join(' '),
        ranges: [
            { start: 0, end: source.chunks[0].sentences[0].length, color: 'blue' },
            { start: source.chunks[0].sentences[0].length + 1, end: source.chunks[0].sentences.join(' ').length, color: 'blue' }
        ]
    });
    for (const key of ['silent', 'noteBeforeFooter', 'headings', 'explanation', 'popup', 'complete']) {
        assert.equal(structure[key], true, key);
    }
    assert.equal(structure.warning, false);
    assert.equal(structure.counter, `1/${source.chunks.length} Prozkoumáno`);
    for (const width of [320, 375, 760, 1100, 1280]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        for (const theme of ['light', 'dark']) {
            await evaluate(`document.documentElement.dataset.theme = '${theme}'`);
            for (const tab of ['original', 'learning']) {
                await evaluate(`window.switchTutorTab('${tab}')`);
                const geometry = await evaluate(`(() => {
                    const cards = [...document.querySelectorAll('#${tab}-content article')];
                    return {
                        overflow: document.documentElement.scrollWidth > innerWidth,
                        invalid: cards.flatMap(card => {
                            const footer = card.querySelector('.original-card-footer, .learning-card-footer');
                            if (!footer) return [];
                            const bounds = card.getBoundingClientRect();
                            const controls = [...footer.querySelectorAll('.listening-toggle, .hint-toggle, .explored-control')]
                                .map(control => control.getBoundingClientRect());
                            const fits = controls.every(control => control.height >= 44 &&
                                Math.abs((control.top + control.bottom) / 2 - bounds.bottom) <= 2 &&
                                control.left >= bounds.left && control.right <= bounds.right) &&
                                controls.every((control, index) => !index || controls[index - 1].right + 3 <= control.left);
                            return fits ? [] : [{ card: card.id, bounds: bounds.toJSON(), controls: controls.map(rect => rect.toJSON()) }];
                        }),
                        compact: [...document.querySelectorAll('#${tab}-content .listening-toggle')]
                            .every(control => control.getBoundingClientRect().height <= 48)
                    };
                })()`);
                assert.deepEqual(geometry, { overflow: false, invalid: [], compact: true }, `${width}/${theme}/${tab}`);
                if (tab === 'original') {
                    for (const font of width >= 1100 ? ['', 'monospace'] : ['']) {
                        await evaluate(`document.querySelector('.lesson-share').style.fontFamily = '${font}'`);
                        const flow = await evaluate(`(() => {
                            const group = document.querySelector('.source-group').getBoundingClientRect();
                            const share = document.querySelector('.lesson-share').getBoundingClientRect();
                            const original = document.getElementById('original').getBoundingClientRect();
                            const qr = document.querySelector('.lesson-share svg').getBoundingClientRect();
                            const textBounds = [...document.querySelectorAll('.lesson-share p, .lesson-share a')]
                                .flatMap(element => {
                                    const range = document.createRange();
                                    range.selectNodeContents(element);
                                    return [...range.getClientRects()];
                                });
                            return { below: group.top >= share.bottom,
                                fullWidth: Math.abs(group.width - original.width) <= 1,
                                shareWidth: share.width,
                                textFits: textBounds.length > 0 && textBounds.every(rect =>
                                    rect.width > 0 && rect.height > 0 && rect.left >= share.left &&
                                    rect.right <= share.right && rect.top >= share.top && rect.bottom <= qr.top) };
                        })()`);
                        assert.equal(flow.below, true, 'comic stays below the introduction/QR row');
                        assert.equal(flow.fullWidth, true, 'comic retains the full content width');
                        assert.equal(flow.textFits, true, `${width}/${theme}/${font || 'system-ui'}: QR instruction and URL fit above the code`);
                        if (width >= 1100) {
                            assert.equal(flow.shareWidth, 352);
                        }
                    }
                    await evaluate(`document.querySelector('.lesson-share').style.fontFamily = ''`);
                }
                if ((width === 375 || width === 1280) && theme === 'dark') await capture(`english-structure-${tab}-${width}`);
            }
        }
    }
    const playbackError = await evaluate(`(() => {
        const card = document.getElementById('learning-chunk-0');
        const button = card.querySelector('.listening-toggle');
        button.click();
        const text = window.lastUtterance.text;
        window.lastUtterance.onerror({ error: 'synthesis-failed' });
        const status = card.querySelector('.listening-controls [role="status"]');
        const message = status.getBoundingClientRect(), bounds = card.getBoundingClientRect(), toggle = button.getBoundingClientRect();
        return { text, visible: !status.hidden && !!status.textContent,
            fits: message.left >= bounds.left && message.right <= bounds.right && message.bottom <= toggle.top };
    })()`);
    assert.deepEqual(playbackError, { text: source.chunks[0].audio.text, visible: true, fits: true });
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('successful tab switches reset scroll after long source pages in animated and reduced-motion modes', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 120000
}, async t => {
    const { directory, client, evaluate, exceptions } = await openBrowser(t);
    for (const [subject, prepared] of [
        ['english', lesson], ['history', require('../examples/defenestrace.json')],
        ['maths', require('../examples/zlomky-a-prevody-delky.json')]
    ]) {
        const source = structuredClone(prepared);
        source.original.push(...Array.from({ length: 20 }, () => structuredClone(source.original[0])));
        const file = path.join(directory, `${subject}-scroll.html`);
        fs.writeFileSync(file, renderLesson(subject, source));
        await client.send('Page.navigate', { url: pathToFileURL(file).href });
        for (let attempt = 0; attempt < 100; attempt++) {
            if (await evaluate(`!!document.querySelector('[data-learning-card]')`)) break;
            await delay(20);
        }
        for (const width of [375, 1280]) {
            await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
            for (const motion of ['reduce', 'no-preference']) {
                await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion }] });
                for (const destination of ['learning', 'quiz']) {
                    const result = await evaluate(`(async () => {
                        await window.switchTutorTab('original');
                        window.scrollTo(0, document.documentElement.scrollHeight);
                        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                        const before = scrollY;
                        await window.switchTutorTab('${destination}');
                        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                        return { before, after: scrollY, visible: !document.getElementById('${destination}').hidden };
                    })()`);
                    assert.ok(result.before > 100, 'fixture exercises a genuinely scrolled outgoing tab');
                    assert.equal(result.after, 0, `${subject}/${width}/${motion}/${destination}`);
                    assert.equal(result.visible, true);
                }
                const keyboard = await evaluate(`(async () => {
                    await window.switchTutorTab('original');
                    window.scrollTo(0, document.documentElement.scrollHeight);
                    document.getElementById('tab-original').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
                    await window.waitForTutorTab();
                    return { y: scrollY, visible: !document.getElementById('learning').hidden,
                        current: document.querySelector('.learning-segment[aria-current]')?.getAttribute('aria-controls') };
                })()`);
                assert.deepEqual(keyboard, { y: 0, visible: true,
                    current: subject === 'maths' ? 'learning-example-0' : 'learning-chunk-0' });
            }
        }
    }
    assert.deepEqual(exceptions, []);
});

test('comic context combines opening prose under its heading beside the QR code', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 60000
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    const panels = [
        { heading: 'Obrázek 1', language: 'en-GB', panelDescription: 'Dítě ukazuje kamarádovi krabici.', text: 'Look at my collection!' },
        { heading: 'Obrázek 2', language: 'en-GB', panelDescription: 'Děti společně prohlížejí krabici.', text: 'Wow!' }
    ];
    const introduction = 'Dítě ukazuje kamarádovi svou sbírku. Společně si prohlížejí krabici.';
    const guidance = 'Čti obrázky postupně. Když něčemu nerozumíš, vrať se k předchozí větě.';
    const cases = [
        { original: lesson.original },
        { original: panels, comicIntroduction: '<b>Úvod není HTML.</b>', comicGuidance: '<img src=x onerror=alert(1)>' },
        { original: panels },
        { original: panels, comicIntroduction: introduction },
        { original: panels, comicGuidance: guidance },
        { original: panels, comicIntroduction: introduction, comicGuidance: guidance }
    ];
    for (const [index, context] of cases.entries()) {
        const source = { ...structuredClone(lesson), ...context, topic: `Komiks ${index}` };
        const file = path.join(directory, `comic-context-${index}.html`);
        fs.writeFileSync(file, renderLesson('english', source));
        await client.send('Page.navigate', { url: pathToFileURL(file).href });
        let ready = false;
        for (let attempt = 0; attempt < 100; attempt++) {
            ready = await evaluate(`document.getElementById('topic')?.textContent === ${JSON.stringify(source.topic)}`);
            if (ready) break;
            await delay(20);
        }
        assert.equal(ready, true);
        const result = await evaluate(`(() => {
            const container = document.getElementById('original-content');
            const context = container.querySelector('.comic-context');
            const firstCard = container.querySelector('.card');
            return {
                originals: [...container.querySelectorAll('.original-text')].map(element => element.textContent),
                notices: container.querySelectorAll('.comic-description-note').length,
                prose: context?.querySelector('p')?.textContent ?? null,
                heading: context?.querySelector('h2')?.textContent ?? null,
                singleParagraph: !context || (context.querySelectorAll('p').length === 1 &&
                    !context.querySelector('.comic-guidance, .comic-introduction')),
                top: !context || (context === container.firstElementChild &&
                    context.getBoundingClientRect().bottom <= firstCard.getBoundingClientRect().top),
                separate: !container.querySelector('.card .comic-context, .original-text .comic-context'),
                plainText: !context?.querySelector('b, img, script'),
                quiet: !context?.querySelector('h1, h3, .card, .callout, [role="alert"]'),
                language: context?.lang ?? null
            };
        })()`);
        assert.deepEqual(result.originals, source.original.map(section => section.text));
        assert.equal(result.notices, context.original === panels ? 1 : 0);
        assert.equal(result.prose, context.original === panels ? [
            context.comicIntroduction,
            'Menší český text popisuje obrázky. Text z komiksu je přepsaný beze změn.',
            context.comicGuidance || 'Čti obrázky postupně. Anglický text každého obrázku si můžeš také poslechnout.'
        ].filter(Boolean).join(' ') : null);
        assert.equal(result.heading, context.original === panels ? 'Jak číst přepis' : null);
        assert.equal(result.language, context.original === panels ? 'cs-CZ' : null);
        for (const key of ['top', 'separate', 'plainText', 'quiet', 'singleParagraph']) assert.equal(result[key], true, `${index}: ${key}`);
    }
    for (const width of [320, 375, 760, 1280]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        for (const theme of ['light', 'dark']) {
            const layout = await evaluate(`(() => {
                document.documentElement.dataset.theme = '${theme}';
                const note = document.querySelector('.comic-description-note');
                const context = document.querySelector('.comic-context');
                const share = document.querySelector('.lesson-share');
                const a = context.getBoundingClientRect();
                const b = share.getBoundingClientRect();
                const text = document.querySelector('.original-text');
                return {
                    readable: note.checkVisibility() && share.checkVisibility(),
                    positioned: innerWidth > 760 ? b.left >= a.right && Math.abs(b.top - a.top) < 1 :
                        b.top >= a.bottom && Math.abs(b.left - a.left) < 1,
                    cardsBelowQr: [...document.querySelectorAll('#original-content .card')].every(card =>
                        card.getBoundingClientRect().top >= b.bottom),
                    sizes: [note, text].map(element => parseFloat(getComputedStyle(element).fontSize)),
                    colors: [note, text].map(element => getComputedStyle(element).color),
                    noDecoration: [note].every(element => {
                        const style = getComputedStyle(element);
                        return style.backgroundColor === 'rgba(0, 0, 0, 0)' &&
                            style.borderLeftWidth === '0px' && style.boxShadow === 'none';
                    }),
                    overflow: document.documentElement.scrollWidth > innerWidth
                };
            })()`);
            assert.equal(layout.readable, true);
            assert.equal(layout.positioned, true);
            assert.equal(layout.cardsBelowQr, true);
            assert.ok(layout.sizes[0] < layout.sizes[1]);
            assert.notEqual(layout.colors[0], layout.colors[1]);
            assert.equal(layout.noDecoration, true);
            assert.equal(layout.overflow, false);
            await capture(`comic-context-${width}-${theme}`);
        }
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('original sections share the English listening lifecycle and speak only their own source text', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 60000
}, async t => {
    const { directory, client, evaluate, exceptions, network } = await openBrowser(t);
    await client.send('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.speechCalls = [];
        window.cancelledSpeech = 0;
        window.pausedSpeech = 0;
        window.resumedSpeech = 0;
        window.testVoices = [
            { name: 'Microsoft David Desktop - English (United States)', lang: 'en-US', localService: true, default: true },
            { name: 'Microsoft Zira Desktop - English (United States)', lang: 'en-US', localService: true }
        ];
        Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: function(text) { this.text = text; } });
        Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
            getVoices: () => window.testVoices,
            addEventListener: (event, action) => { if (event === 'voiceschanged') window.fireVoicesChanged = action; },
            speak: utterance => { window.speechCalls.push(utterance); utterance.onstart(); },
            pause: () => { window.pausedSpeech++; window.speechSynthesis.paused = true; },
            resume: () => { window.resumedSpeech++; window.speechSynthesis.paused = false; },
            cancel: () => { window.cancelledSpeech++; }
        } });
    ` });
    const source = structuredClone(lesson);
    source.original = [
        { heading: 'Obrázek 1', language: 'en-GB', panelDescription: 'Dítě ukazuje sbírku.', text: 'Look!\nMy collektion!' },
        { heading: 'Obrázek 2', language: 'en-GB', panelDescription: 'Kamarád se usmívá.', text: '"Wow!"\n\nIt\'s big!',
            paragraphs: [{ style: 'quote', text: '"Wow!"' }, { style: 'plain', text: 'It\'s big!' }] },
        { heading: 'Vysvětlení', language: 'en-GB', text: 'Use have got with I and you.' },
        { heading: 'Tichý obrázek', language: 'en-GB', panelDescription: 'Děti odcházejí.', text: '' },
        { heading: 'Český text', language: 'cs-CZ', text: 'České vysvětlení.' }
    ];
    source.originalNotes = [{ section: 0, quote: 'collektion', kind: 'spelling', explanation: 'Správně je collection.' }];
    const file = path.join(directory, 'original-listening.html');
    fs.writeFileSync(file, renderLesson('english', source));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
        ready = await evaluate(`document.querySelectorAll('#original-content .card').length === 5`);
        if (ready) break;
        await delay(20);
    }
    assert.equal(ready, true);
    assert.deepEqual(await evaluate(`(() => {
        const cards = [...document.querySelectorAll('#original-content .card')];
        return {
            counts: cards.map(card => card.querySelectorAll('.listening-toggle').length),
            originals: cards.map(card => card.querySelector('.original-text').textContent),
            separate: cards.every(card => !card.querySelector('.original-text .listening-controls')),
            accessible: cards.slice(0, 3).every(card => {
                const button = card.querySelector('.listening-toggle');
                return button.type === 'button' && button.getAttribute('aria-label') === 'Přehrát anglický poslech';
            })
        };
    })()`), { counts: [1, 1, 1, 0, 0], originals: source.original.map(section => section.text),
        separate: true, accessible: true });
    const playback = await evaluate(`(async () => {
        const buttons = [...document.querySelectorAll('#original-content .listening-toggle')];
        buttons[0].focus();
        buttons[0].click();
        const first = window.speechCalls.at(-1);
        buttons[0].click();
        const paused = window.pausedSpeech === 1 && buttons[0].textContent.includes('Pokračuj');
        buttons[0].click();
        const resumed = window.resumedSpeech === 1 && window.speechCalls.length === 1;
        buttons[1].click();
        const second = window.speechCalls.at(-1);
        const replaced = window.cancelledSpeech === 1 && buttons[0].textContent.includes('Poslouchej');
        first.onend();
        const lateIgnored = buttons[1].textContent.includes('Pauza');
        second.onend();
        const reset = buttons[1].textContent.includes('Poslouchej');
        buttons[1].click();
        document.getElementById('voice-switch').click();
        const voiceStops = buttons[1].textContent.includes('Poslouchej');
        buttons[2].click();
        const explanation = window.speechCalls.at(-1);
        const female = explanation.voice.name.includes('Zira');
        await window.switchTutorTab('learning');
        const navigationStops = buttons[2].textContent.includes('Poslouchej');
        document.querySelector('#learning-content .listening-toggle').click();
        const learningText = window.speechCalls.at(-1).text;
        await window.switchTutorTab('original');
        buttons[0].click();
        window.testVoices = [];
        window.fireVoicesChanged();
        const unavailable = !document.getElementById('voice-warning').hidden &&
            buttons[0].textContent.includes('Poslouchej') &&
            document.querySelectorAll('.voice-warning:not([hidden])').length === 1;
        buttons[0].click();
        return {
            texts: [first.text, second.text, explanation.text],
            english: [first, second, explanation].every(utterance => utterance.lang === 'en-GB'),
            paused, resumed, replaced, lateIgnored, reset, voiceStops, female, navigationStops,
            learningText, unavailable, calls: window.speechCalls.length
        };
    })()`);
    assert.deepEqual(playback.texts, source.original.slice(0, 3).map(section => section.text));
    assert.equal(playback.learningText, source.chunks[0].audio.text);
    assert.equal(playback.calls, 6);
    for (const key of ['english', 'paused', 'resumed', 'replaced', 'lateIgnored', 'reset',
        'voiceStops', 'female', 'navigationStops', 'unavailable']) assert.equal(playback[key], true, key);
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('English comic panels and spelling feedback preserve source text and distinguish UK/US notes in orange themes', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 60000
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    const source = structuredClone(lesson);
    source.original = [
        { heading: 'Komiks – obrázek 1', language: 'en-GB', panelDescription: 'Dítě ukazuje sbírku. <b>Popis není HTML.</b>',
            text: 'I have a collektion.\nMy "favorite" colour is orange!' },
        { heading: 'Komiks – obrázek 2', language: 'en-GB', panelDescription: 'Kamarád prohlíží barevnou vitrínu.',
            text: 'This center has a colourful display.\n\nMy neighbour likes its organization and color.',
            paragraphs: [
                { style: 'plain', text: 'This center has a colourful display.' },
                { style: 'quote', text: 'My neighbour likes its organization and color.' }
            ] },
        { heading: 'Komiks – obrázek 3', language: 'en-GB', panelDescription: 'Děti odcházejí společně.', text: '' }
    ];
    const spelling = { section: 0, quote: 'collektion', kind: 'spelling', explanation: 'Správně je collection. <b>Text není HTML.</b>' };
    const variants = ['favorite', 'center', 'organization', 'color'].map((quote, index) => ({
        section: index ? 1 : 0, quote, kind: 'spellingVariant', explanation: 'Platná americká varianta; sjednoť britský a americký pravopis.'
    }));
    source.highlights = [{ target: 'original.0.text', quote: spelling.quote, color: 'yellow' }];
    for (const count of [0, 1, 2, 3, 4]) {
        source.originalNotes = [spelling, ...variants.slice(0, count)];
        const file = path.join(directory, `spelling-${count}.html`);
        fs.writeFileSync(file, renderLesson('english', source));
        await client.send('Page.navigate', { url: pathToFileURL(file).href });
        let ready = false;
        for (let attempt = 0; attempt < 100; attempt++) {
            ready = await evaluate(`document.querySelectorAll('#original-content .card').length === 3`);
            if (ready) break;
            await delay(20);
        }
        assert.equal(ready, true);
        const feedback = await evaluate(`(() => {
            const cards = [...document.querySelectorAll('#original-content .card')];
            const notes = [...document.querySelectorAll('.original-note')];
            const spelling = document.querySelector('.correction:not(.correction-variant)');
            spelling.click();
            const popup = document.getElementById('definition');
            const popupOpen = popup.matches(':popover-open') &&
                document.getElementById('definition-title').textContent.includes('Pravopisná chyba') &&
                document.getElementById('definition-text').textContent.includes('collection');
            document.getElementById('definition-close').click();
            return {
                originals: cards.map(card => card.querySelector('.original-text').textContent),
                headings: cards.map(card => card.querySelector('.heading-text').textContent),
                descriptions: cards.map(card => card.querySelector('.comic-panel-description p').textContent),
                descriptionLanguages: cards.map(card => card.querySelector('.comic-panel-description').lang),
                sourceLanguages: cards.map(card => card.querySelector('.original-text').lang),
                descriptionSeparate: cards.every(card => !card.querySelector('.original-text .comic-panel-description')),
                descriptionLiteral: !cards[0].querySelector('.comic-panel-description b'),
                descriptionIntegrated: cards.every(card => card.querySelector('.comic-panel-description').parentElement === card),
                noRepeatedTitles: cards.every(card => card.querySelectorAll('h2').length === 1 &&
                    !card.querySelector('.comic-panel-label') &&
                    !['Autorský popis', 'Popis obrázku:', 'Text z obrázku:'].some(title => card.textContent.includes(title))),
                silent: cards[2].querySelector('.original-text').textContent === '' &&
                    cards[2].querySelector('.comic-panel-description').checkVisibility(),
                labels: notes.map(note => note.querySelector('strong').textContent),
                noteCounts: cards.map(card => card.querySelectorAll('.original-note').length),
                marks: cards.map(card => card.querySelectorAll('.correction').length),
                visible: notes.every(note => note.checkVisibility()),
                literal: !notes[0].querySelector('b') && notes[0].textContent.includes('<b>Text není HTML.</b>'),
                highlighted: !!spelling.querySelector('[data-highlight-color="yellow"]'),
                popupOpen, focusRestored: document.activeElement === spelling
            };
        })()`);
        assert.deepEqual(feedback.originals, source.original.map(section => section.text));
        assert.deepEqual(feedback.headings, source.original.map(section => section.heading));
        assert.deepEqual(feedback.descriptions, source.original.map(section => section.panelDescription));
        assert.deepEqual(feedback.descriptionLanguages, ['cs-CZ', 'cs-CZ', 'cs-CZ']);
        assert.deepEqual(feedback.sourceLanguages, ['en-GB', 'en-GB', 'en-GB']);
        assert.deepEqual(feedback.noteCounts, count >= 3 ? [2, count - 1, 0] : [1, 0, 0]);
        assert.deepEqual(feedback.marks, feedback.noteCounts);
        assert.deepEqual(feedback.labels, ['Pravopisná chyba: ',
            ...Array(count >= 3 ? count : 0).fill('Pravopisná varianta (UK/US): ')]);
        for (const key of ['visible', 'literal', 'highlighted', 'popupOpen', 'focusRestored',
            'descriptionSeparate', 'descriptionLiteral', 'descriptionIntegrated', 'noRepeatedTitles', 'silent']) assert.equal(feedback[key], true, key);
        if (count >= 3) {
            assert.equal(await evaluate(`(() => {
                const variant = document.querySelector('.correction-variant');
                variant.click();
                const title = document.getElementById('definition-title').textContent;
                const neutral = title.includes('Pravopisná varianta (UK/US)') && !title.includes('chyba');
                document.getElementById('definition-close').click();
                return neutral;
            })()`), true);
        }
    }
    for (const width of [320, 1280]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        for (const automatic of [false, true]) {
            for (const theme of ['light', 'dark']) {
                await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
                const colors = await evaluate(`(() => {
                    ${automatic ? 'delete document.documentElement.dataset.theme;' : `document.documentElement.dataset.theme = '${theme}';`}
                    const original = document.querySelector('#original-content .card');
                    const label = document.querySelector('.original-note.callout-note strong');
                    const description = getComputedStyle(original.querySelector('.comic-panel-description'));
                    const explanation = getComputedStyle(document.querySelector('.comic-description-note'));
                    const source = getComputedStyle(original.querySelector('.original-text p'));
                    const luminance = color => {
                        const rgb = color.match(/[\\d.]+/g).slice(0, 3).map(value => {
                            const channel = Number(value) / (color.startsWith('color(srgb') ? 1 : 255);
                            return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
                        });
                        return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
                    };
                    const contrast = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
                    const accent = getComputedStyle(label).color;
                    return {
                        accent,
                        mark: getComputedStyle(document.querySelector('.correction-variant')).color,
                        heading: getComputedStyle(original.querySelector('h2')).color,
                        contrast: contrast(luminance(accent), luminance(getComputedStyle(original).backgroundColor)),
                        noteContrast: contrast(luminance(accent), luminance(getComputedStyle(label.parentElement).backgroundColor)),
                        descriptionContrast: contrast(luminance(description.color), luminance(getComputedStyle(original).backgroundColor)),
                        explanationContrast: contrast(luminance(explanation.color), luminance(getComputedStyle(document.querySelector('main')).backgroundColor)),
                        explanationColor: explanation.color,
                        descriptionColor: description.color,
                        sourceColor: source.color,
                        smallerDescription: parseFloat(description.fontSize) < parseFloat(source.fontSize),
                        descriptionsWithinCards: [...document.querySelectorAll('.comic-panel-description')].every(comment => {
                            const bounds = comment.getBoundingClientRect();
                            const card = comment.closest('#original-content .card').getBoundingClientRect();
                            return bounds.top >= card.top && bounds.bottom <= card.bottom &&
                                bounds.left >= card.left && bounds.right <= card.right;
                        }),
                        descriptionBorder: description.borderLeftWidth,
                        descriptionBackground: description.backgroundColor,
                        overflow: document.documentElement.scrollWidth > innerWidth
                    };
                })()`);
                assert.equal(colors.accent, theme === 'light' ? 'rgb(163, 68, 0)' : 'rgb(255, 182, 117)');
                assert.equal(colors.mark, colors.accent);
                assert.equal(colors.heading, colors.accent);
                assert.ok(colors.contrast >= 4.5, `${width}/${theme}: readable accent`);
                assert.ok(colors.noteContrast >= 4.5, `${width}/${theme}: readable note label`);
                assert.ok(colors.descriptionContrast >= 4.5, `${width}/${theme}: readable description`);
                assert.ok(colors.explanationContrast >= 4.5, `${width}/${theme}: readable explanation near the top`);
                assert.equal(colors.explanationColor, colors.descriptionColor);
                assert.equal(colors.smallerDescription, true);
                assert.equal(colors.descriptionColor, theme === 'light' ? 'rgb(71, 85, 105)' : 'rgb(203, 213, 225)');
                assert.notEqual(colors.descriptionColor, colors.sourceColor);
                assert.equal(colors.descriptionsWithinCards, true);
                assert.equal(colors.descriptionBorder, '0px');
                assert.equal(colors.descriptionBackground, 'rgba(0, 0, 0, 0)');
                assert.equal(colors.overflow, false);
                if (!automatic) await capture(`english-original-${width}-${theme}`);
            }
        }
    }
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});

test('English real page covers all exercise formats, listening lifecycle, grading, modes, storage and mobile themes', {
    skip: !browserPath && 'No local Edge/Chrome; set TUTOR_BROWSER_PATH for browser verification',
    timeout: 60000
}, async t => {
    const { directory, client, evaluate, capture, exceptions, network } = await openBrowser(t);
    const previousKey = `english-tutor:v5:${lesson.id}`;
    const previousRecords = JSON.stringify([
        { id: 'historical-run', name: 'Tester', mode: 'hard', total: 126.8, maximum: 210, grade: 2, time: 'včera' }
    ]);
    await client.send('Page.addScriptToEvaluateOnNewDocument', { source: `
        sessionStorage.setItem(${JSON.stringify(previousKey)}, ${JSON.stringify(previousRecords)});
        window.speechCalls = [];
        window.cancelledSpeech = 0;
        window.pausedSpeech = 0;
        window.resumedSpeech = 0;
        window.testVoicePair = [
            { name: 'Microsoft David Desktop - English (United States)', lang: 'en-US', localService: true, default: true },
            { name: 'Microsoft Zira Desktop - English (United States)', lang: 'en-US', localService: true }
        ];
        window.testVoices = window.testVoicePair;
        Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: function(text) { this.text = text; } });
        Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
            getVoices: () => window.testVoices,
            addEventListener: (event, action) => { if (event === 'voiceschanged') window.fireVoicesChanged = action; },
            speak: utterance => { window.speechCalls.push(utterance); utterance.onstart(); },
            pause: () => { window.pausedSpeech++; window.speechSynthesis.paused = true; },
            resume: () => { window.resumedSpeech++; window.speechSynthesis.paused = false; },
            cancel: () => { window.cancelledSpeech++; }
        } });
    ` });
    const file = path.join(directory, 'english.html');
    fs.writeFileSync(file, renderLesson('english', lesson));
    await client.send('Page.navigate', { url: pathToFileURL(file).href });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
        ready = await evaluate(`document.getElementById('topic')?.textContent === ${JSON.stringify(lesson.topic)}`);
        if (ready) break;
        await delay(20);
    }
    assert.equal(ready, true);
    const introduction = await evaluate(`(async () => {
        const $ = id => document.getElementById(id);
        await window.switchTutorTab('learning');
        const chunks = document.querySelectorAll('[data-learning-card]');
        const hintsClosed = [...document.querySelectorAll('.hint-toggle')].every(button => button.getAttribute('aria-expanded') === 'false');
        const controls = document.querySelector('.listening-controls');
        controls.querySelector('button').click();
        controls.querySelector('button').click();
        const paused = controls.querySelector('button').textContent.includes('Pokračuj') && pausedSpeech === 1;
        controls.querySelector('button').click();
        const pauseResume = paused && speechCalls.length === 1 && resumedSpeech === 1 && cancelledSpeech === 0;
        const oneButton = controls.querySelectorAll('button').length === 1;
        const noAvailableMessages = $('voice-warning').hidden &&
            [...document.querySelectorAll('.listening-controls p')].every(status => status.hidden && !status.textContent);
        $('voice-switch').click();
        controls.querySelector('button').click();
        const voiceSelected = $('voice-switch').getAttribute('aria-checked') === 'true' &&
            speechCalls[1].voice.name.includes('Zira') && cancelledSpeech === 1;
        const language = document.querySelector('#learning-content p[lang]').lang;
        const count = $('learning-counter').textContent;
        await window.switchTutorTab('quiz');
        const cancelledOnTab = cancelledSpeech === 2;
        $('player').value = 'Ab';
        document.querySelector('[data-mode="hard"]').click();
        return { cards: chunks.length, hintsClosed, pauseResume, oneButton, noAvailableMessages, voiceSelected, language, count, cancelledOnTab,
            blocked: !$('setup').hidden && !!$('name-error').textContent, noBonus: !$('bonus') };
    })()`);
    assert.deepEqual(introduction, { cards: 7, hintsClosed: true, pauseResume: true, oneButton: true,
        noAvailableMessages: true, voiceSelected: true, language: 'en-GB', count: '0/7 Prozkoumáno',
        cancelledOnTab: true, blocked: true, noBonus: true });

    const results = await evaluate(`(async () => {
        const $ = id => document.getElementById(id);
        const lesson = JSON.parse($('lesson-data').textContent);
        const originalSelect = selectExercises;
        const seen = new Set();
        let partial = false;
        let noTranscript = true;
        let transcriptAfter = true;
        let noGlossaryLeak = true;
        let cancellation = true;
        let languageFields = true;
        let missingVoice = false;
        const finished = [];
        const rounds = ['easy', 'medium', 'hard', 'hard', 'hard'];
        for (let round = 0; round < rounds.length; round++) {
            if (round > 0) $('restart').click();
            if (round >= 2) {
                const batch = round - 2;
                selectExercises = exercises => ['easy', 'medium', 'hard'].flatMap((level, index) =>
                    exercises.filter(e => e.difficulty === level).slice(batch * [2,5,3][index], (batch + 1) * [2,5,3][index]));
            }
            $('player').value = 'Kontrola';
            document.querySelector('[data-mode="' + rounds[round] + '"]').click();
            let answers = 0;
            while (!$('game').hidden && answers < 11) {
                const question = lesson.exercises.find(e => e.prompt === $('question').textContent);
                seen.add(question.type);
                noGlossaryLeak &&= !$('question-material').querySelector('.term');
                if (question.audio) {
                    noTranscript &&= !$('question-material').textContent.includes(question.audio.text);
                    const play = $('question-material').querySelector('button');
                    if (!missingVoice) {
                        testVoices = [];
                        play.click();
                        missingVoice = !$('voice-warning').hidden && $('voice-warning').textContent.includes('není dostupný') &&
                            $('voice-warning').classList.contains('callout-warning') &&
                            document.querySelectorAll('#voice-warning').length === 1 &&
                            !$('question-material').textContent.includes('není dostupný') &&
                            $('voice-switch').hidden;
                        testVoices = [{lang: 'en-US', localService: true}];
                        fireVoicesChanged();
                        missingVoice &&= $('voice-warning').hidden;
                    }
                    play.click();
                    const count = cancelledSpeech;
                    Object.defineProperty(document, 'hidden', {configurable: true, value: true});
                    document.dispatchEvent(new Event('visibilitychange'));
                    cancellation &&= cancelledSpeech === count + 1;
                    Object.defineProperty(document, 'hidden', {configurable: true, value: false});
                    document.dispatchEvent(new Event('visibilitychange'));
                    play.click();
                }
                if (question.options) $('answers').querySelectorAll('button')[question.answer].click();
                else {
                    languageFields &&= $('answer-input').lang === question.answerLanguage;
                    const typo = question.id === 'translate-magazine';
                    $('answer-input').value = typo ? 'magazin' : question.acceptedAnswers[0];
                    $('answers').requestSubmit();
                    if (typo) partial ||= $('feedback').textContent.includes('80 % bodů');
                }
                if (question.audio) transcriptAfter &&= $('feedback').textContent.includes(question.audio.text);
                const score = $('score').textContent;
                const replay = $('question-material').querySelector('.listening-controls button');
                if (replay) {
                    replay.click();
                    cancellation &&= $('score').textContent === score;
                }
                $('next').click();
                answers++;
            }
            finished.push({ answers, grade: $('grade').textContent, duration: $('answer-duration').textContent });
        }
        selectExercises = originalSelect;
        const stored = JSON.parse(sessionStorage.getItem(subjectForLesson(lesson).storagePrefix + ':' + lesson.id));
        return { seen: [...seen].sort(), partial, noTranscript, transcriptAfter, noGlossaryLeak, cancellation,
            languageFields, missingVoice, finished, stored: stored.length,
            validRecords: stored.every(row => subjectForLesson(lesson).validRecord(row) && Number.isInteger(row.total)),
            previous: sessionStorage.getItem(${JSON.stringify(previousKey)}),
            separateRanking: $('leaderboard-content').textContent.includes('samostatné pořadí') &&
                !$('leaderboard-content').textContent.includes('126,8') &&
                !$('leaderboard-content').textContent.includes('126.8') &&
                $('leaderboard-content').querySelectorAll('tbody tr').length === stored.length,
            otherStorage: sessionStorage.getItem('history-tutor:v1:' + lesson.id) };
    })()`);
    assert.deepEqual(results.seen, ['choice', 'gapFill', 'listening', 'text', 'translation', 'trueFalse', 'wordOrder'].sort());
    for (const key of ['partial', 'noTranscript', 'transcriptAfter', 'noGlossaryLeak', 'cancellation', 'languageFields', 'missingVoice', 'validRecords']) assert.equal(results[key], true, key);
    assert.deepEqual(results.finished.map(result => result.answers), [3, 5, 10, 10, 10]);
    assert.ok(results.finished.every(result => result.duration.includes('Doba odpovídání:') && result.grade.includes('Známka: 1')));
    assert.equal(results.stored, 5);
    assert.equal(results.previous, previousRecords);
    assert.equal(results.separateRanking, true);
    assert.equal(results.otherStorage, null);
    await evaluate(`testVoices = testVoicePair; fireVoicesChanged();`);

    for (const width of [320, 1280]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        for (const theme of ['light', 'dark']) {
            const layout = await evaluate(`(async () => {
                document.documentElement.dataset.theme = '${theme}';
                await window.switchTutorTab('learning');
                const card = document.querySelector('[data-learning-card]');
                const toggle = document.querySelector('.listening-toggle');
                const voice = document.getElementById('voice-switch');
                const settings = document.getElementById('settings');
                const closedByDefault = !settings.open && !voice.checkVisibility();
                settings.open = true;
                const voiceBounds = voice.getBoundingClientRect();
                const panelBounds = document.getElementById('settings-panel').getBoundingClientRect();
                const labelBounds = document.getElementById('voice-label').getBoundingClientRect();
                const active = voice.querySelector(voice.getAttribute('aria-checked') === 'true' ? '.voice-female' : '.voice-male');
                const inactive = voice.querySelector(voice.getAttribute('aria-checked') === 'true' ? '.voice-male' : '.voice-female');
                return { overflow: document.documentElement.scrollWidth > innerWidth,
                    paper: getComputedStyle(card).backgroundColor,
                    oneButton: [...document.querySelectorAll('.listening-controls')].every(panel => panel.querySelectorAll('button').length === 1),
                    childFriendly: toggle.getBoundingClientRect().height >= 44 &&
                        toggle.getBoundingClientRect().height <= 48 && parseFloat(getComputedStyle(toggle).borderRadius) >= 20,
                    switchVisible: voice.checkVisibility() && voice.getAttribute('role') === 'switch' && !!voice.getAttribute('aria-label'),
                    activeFilter: getComputedStyle(active).filter, inactiveFilter: getComputedStyle(inactive).filter,
                    noOverlap: closedByDefault && voiceBounds.left >= labelBounds.right &&
                        voiceBounds.left >= panelBounds.left && voiceBounds.right <= panelBounds.right &&
                        panelBounds.left >= 0 && panelBounds.right <= innerWidth &&
                        settings.closest('.header-actions') !== null && (settings.open = false, true),
                    warningAtTop: document.getElementById('voice-warning').parentElement.tagName === 'MAIN',
                    english: [...document.querySelectorAll('#learning-content p[lang="en-GB"]')].length };
            })()`);
            assert.equal(layout.overflow, false, `${width}/${theme}`);
            assert.notEqual(layout.paper, 'rgba(0, 0, 0, 0)');
            assert.equal(layout.english, 7);
            for (const key of ['oneButton', 'childFriendly', 'switchVisible', 'noOverlap', 'warningAtTop']) assert.equal(layout[key], true, `${width}/${theme}: ${key}`);
            assert.equal(layout.activeFilter, 'none');
            assert.equal(layout.inactiveFilter, 'grayscale(1)');
            await capture(`english-${width}-${theme}`);
        }
    }
    await client.send('Page.reload');
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await evaluate(`!!document.getElementById('leaderboard-content')?.querySelector('table')`)) break;
        await delay(20);
    }
    assert.equal(await evaluate(`document.getElementById('storage-warning').hidden`), true);
    assert.deepEqual(exceptions, []);
    assert.deepEqual(network, []);
});
