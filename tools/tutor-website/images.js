'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');

const IMAGE_LIMITS = Object.freeze({ longSide: 800, shortSide: 600, maxBytes: 150 * 1024 });
const IMAGE_FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;
const MANIFEST = 'manifest.json';
const MANIFEST_FIELDS = { alt: 250, caption: 200, prompt: 4000 };

function imageFolderName(lessonId) {
    return `${lessonId}-img`;
}

function referencedImages(lesson) {
    return [
        ...(lesson.topicImage ? [{ file: lesson.topicImage, at: '$.topicImage' }] : []),
        ...(lesson.chunks || []).flatMap((chunk, index) => chunk.image ? [{ file: chunk.image, at: `$.chunks[${index}].image` }] : [])
    ];
}

// Reads dimensions from the RIFF/WebP header without decoding pixels.
function readWebpSize(buffer) {
    const fail = message => { throw new Error(`not a valid WebP image (${message})`); };
    if (buffer.length < 30 || buffer.toString('latin1', 0, 4) !== 'RIFF' || buffer.toString('latin1', 8, 12) !== 'WEBP') fail('missing RIFF/WEBP header');
    if (buffer.readUInt32LE(4) + 8 !== buffer.length) fail('RIFF size does not match file size');
    const chunk = buffer.toString('latin1', 12, 16);
    if (chunk === 'VP8 ') {
        if (buffer[23] !== 0x9d || buffer[24] !== 0x01 || buffer[25] !== 0x2a) fail('missing VP8 start code');
        return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === 'VP8L') {
        if (buffer[20] !== 0x2f) fail('missing VP8L signature');
        const bits = buffer.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') {
        if (buffer[20] & 0x02) fail('animated WebP is not supported');
        return { width: buffer.readUIntLE(24, 3) + 1, height: buffer.readUIntLE(27, 3) + 1 };
    }
    return fail(`unsupported chunk ${JSON.stringify(chunk)}`);
}

function checkDimensions({ width, height }) {
    const long = Math.max(width, height);
    const short = Math.min(width, height);
    if (long > IMAGE_LIMITS.longSide || short > IMAGE_LIMITS.shortSide) {
        return `${width}×${height} exceeds ${IMAGE_LIMITS.longSide}×${IMAGE_LIMITS.shortSide} (portrait ${IMAGE_LIMITS.shortSide}×${IMAGE_LIMITS.longSide})`;
    }
    return undefined;
}

// Validates <lesson-id>-img/ against the lesson and returns render metadata.
function loadLessonImages(lesson, directory) {
    const references = referencedImages(lesson);
    if (!references.length) return undefined;
    const errors = [];
    const label = `Invalid lesson images in ${directory}`;
    const fail = () => { throw new Error(`${label}:\n${errors.join('\n')}`); };
    let entries;
    try {
        entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch (error) {
        throw new Error(`${label}: cannot read image folder ${imageFolderName(lesson.id)} next to the HTML (${error.code || error.message})`);
    }
    let manifest;
    try {
        manifest = JSON.parse(fs.readFileSync(path.join(directory, MANIFEST), 'utf8'));
    } catch (error) {
        errors.push(`${MANIFEST}: cannot read valid JSON (${error.code || error.message})`);
        fail();
    }
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
        errors.push(`${MANIFEST}: expected an object keyed by image file name`);
        fail();
    }
    const referenced = new Set();
    for (const { file, at } of references) {
        if (referenced.has(file)) errors.push(`${at}: ${file} is already used by another image slot`);
        referenced.add(file);
        if (!Object.hasOwn(manifest, file)) errors.push(`${at}: ${file} is missing from ${MANIFEST}`);
    }
    for (const [file, entry] of Object.entries(manifest)) {
        const at = `${MANIFEST}.${file}`;
        if (!referenced.has(file)) errors.push(`${at}: not referenced by the lesson`);
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
            errors.push(`${at}: expected an object with alt, prompt and optional caption`);
            continue;
        }
        for (const key of Object.keys(entry)) if (!Object.hasOwn(MANIFEST_FIELDS, key)) errors.push(`${at}: unknown property ${key}`);
        for (const [key, max] of Object.entries(MANIFEST_FIELDS)) {
            if (!Object.hasOwn(entry, key)) {
                if (key !== 'caption') errors.push(`${at}: missing ${key}`);
            } else if (typeof entry[key] !== 'string' || !entry[key].trim()) errors.push(`${at}.${key}: expected nonblank text`);
            else if (entry[key].length > max) errors.push(`${at}.${key}: allows at most ${max} characters`);
        }
    }
    for (const entry of entries) {
        if (entry.name === MANIFEST && entry.isFile()) continue;
        if (!entry.isFile() || !referenced.has(entry.name)) errors.push(`${entry.name}: unexpected entry; the folder may contain only referenced images and ${MANIFEST}`);
    }
    const files = {};
    for (const file of referenced) {
        const location = path.join(directory, file);
        let buffer;
        try {
            if (fs.lstatSync(location).isSymbolicLink()) throw Object.assign(new Error('links are not allowed'), { code: 'ELINK' });
            buffer = fs.readFileSync(location);
        } catch (error) {
            errors.push(`${file}: missing or unreadable (${error.code || error.message})`);
            continue;
        }
        if (buffer.length > IMAGE_LIMITS.maxBytes) errors.push(`${file}: ${buffer.length} bytes exceeds ${IMAGE_LIMITS.maxBytes} bytes`);
        try {
            const size = readWebpSize(buffer);
            const oversize = checkDimensions(size);
            if (oversize) errors.push(`${file}: ${oversize}`);
            const entry = manifest[file] || {};
            files[file] = { ...size, alt: entry.alt, ...(entry.caption ? { caption: entry.caption } : {}) };
        } catch (error) {
            errors.push(`${file}: ${error.message}`);
        }
    }
    if (errors.length) fail();
    return { folder: imageFolderName(lesson.id), files };
}

function findBrowser() {
    return process.env.TUTOR_BROWSER_PATH || [
        path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe')
    ].find(file => fs.existsSync(file));
}

// Browser-side resize/encode; runs inside headless Edge/Chrome.
const ENCODE = `async (source, limits) => {
    const image = new Image();
    image.src = source;
    await image.decode();
    const portrait = image.naturalHeight > image.naturalWidth;
    const maxWidth = portrait ? limits.shortSide : limits.longSide;
    const maxHeight = portrait ? limits.longSide : limits.shortSide;
    const scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let result;
    for (const quality of [.85, .8, .75, .7, .65, .6, .55, .5]) {
        result = canvas.toDataURL('image/webp', quality);
        if (!result.startsWith('data:image/webp')) throw new Error('This browser cannot encode WebP');
        if (Math.floor((result.length - result.indexOf(',') - 1) * 3 / 4) <= limits.maxBytes) break;
    }
    return { data: result.slice(result.indexOf(',') + 1), width: canvas.width, height: canvas.height };
}`;

async function convertToWebp(inputPath, outputPath, { removeSource = false, browserPath = findBrowser() } = {}) {
    for (const [name, value] of [['input', inputPath], ['output', outputPath]]) {
        if (typeof value !== 'string' || !path.isAbsolute(value)) throw new Error(`${name} must be an absolute path`);
    }
    if (!IMAGE_FILE.test(path.basename(outputPath))) throw new Error('Output file name must be lowercase kebab-case ending in .webp');
    const relative = path.relative(path.resolve(__dirname, '..', '..'), path.resolve(outputPath));
    if (!relative.startsWith('..') && !path.isAbsolute(relative)) throw new Error('Images are drafts; write them outside the repository');
    if (!browserPath) throw new Error('No local Edge/Chrome found; set TUTOR_BROWSER_PATH or build the lesson without images');
    const source = fs.readFileSync(inputPath);
    const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(inputPath).toLowerCase()];
    if (!mime) throw new Error('Input must be a PNG, JPEG or WebP image');
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tutor-image-'));
    const profile = path.join(directory, 'profile');
    const browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
        '--disable-background-networking', '--disable-extensions', '--remote-debugging-port=0',
        `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    let launchError;
    let exited = false;
    browser.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-2000); });
    browser.on('error', error => { launchError = error; });
    browser.on('exit', () => { exited = true; });
    let socket;
    try {
        let port;
        for (let attempt = 0; attempt < 150 && !port; attempt++) {
            if (launchError) throw launchError;
            if (exited) throw new Error(`Browser exited: ${stderr}`);
            try {
                port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').match(/^(\d+)\r?\n\/devtools\/browser\//)?.[1];
            } catch (error) {
                if (!['ENOENT', 'EBUSY'].includes(error.code)) throw error;
            }
            if (!port) await delay(100);
        }
        if (!port) throw new Error(`Browser did not start: ${stderr}`);
        const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
        socket = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
            socket.addEventListener('open', resolve, { once: true });
            socket.addEventListener('error', () => reject(new Error('Cannot connect to the browser')), { once: true });
        });
        const response = await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Image conversion timed out')), 60000);
            socket.addEventListener('message', event => {
                const message = JSON.parse(event.data);
                if (message.id !== 1) return;
                clearTimeout(timeout);
                resolve(message);
            });
            const expression = `(${ENCODE})(${JSON.stringify(`data:${mime};base64,${source.toString('base64')}`)}, ${JSON.stringify(IMAGE_LIMITS)})`;
            socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
        });
        if (response.error || response.result.exceptionDetails) {
            throw new Error(`Image conversion failed: ${JSON.stringify(response.error || response.result.exceptionDetails.exception?.description)}`);
        }
        const { data, width, height } = response.result.result.value;
        const output = Buffer.from(data, 'base64');
        readWebpSize(output);
        if (output.length > IMAGE_LIMITS.maxBytes) throw new Error(`Converted image is ${output.length} bytes, above ${IMAGE_LIMITS.maxBytes}; simplify the illustration and regenerate it`);
        fs.mkdirSync(path.dirname(outputPath), { recursive: true });
        fs.writeFileSync(outputPath, output);
        if (removeSource && path.resolve(inputPath) !== path.resolve(outputPath)) fs.rmSync(inputPath);
        return { outputPath, width, height, bytes: output.length };
    } finally {
        socket?.close();
        if (!exited && browser.pid) browser.kill();
        for (let attempt = 0; attempt < 50 && !exited && browser.pid; attempt++) await delay(100);
        try {
            fs.rmSync(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
        } catch (error) {
            // Browser helper processes can still hold the temporary profile; a leftover temp folder must not fail conversion.
            console.warn(`Tutor: could not remove temporary browser profile ${directory}: ${error.message}`);
        }
    }
}

if (require.main === module) {
    const [operation, input, output, ...flags] = process.argv.slice(2);
    (async () => {
        if (operation !== 'convert' || !input || !output || flags.some(flag => flag !== '--remove-source')) {
            throw new Error('Usage: node tools\\tutor-website\\images.js convert <absolute input.png> <absolute output.webp> [--remove-source]');
        }
        console.log(JSON.stringify(await convertToWebp(input, output, { removeSource: flags.includes('--remove-source') }), null, 2));
    })().catch(error => {
        console.error(`Tutor images failed: ${error.message}`);
        process.exitCode = 1;
    });
}

module.exports = { IMAGE_LIMITS, IMAGE_FILE, MANIFEST, imageFolderName, referencedImages, readWebpSize, checkDimensions, loadLessonImages, findBrowser, convertToWebp };
