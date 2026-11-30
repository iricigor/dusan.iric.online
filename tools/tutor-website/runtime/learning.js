'use strict';

function initializeTutorLearning(lesson, subject) {
    const $ = id => document.getElementById(id);
    const node = (tag, text, className) => {
        const element = document.createElement(tag);
        if (text !== undefined) element.textContent = text;
        if (className) element.className = className;
        return element;
    };
    const button = (text, action, className) => {
        const element = node('button', text, className);
        element.type = 'button';
        element.addEventListener('click', action);
        return element;
    };
    const disclose = (label, ...content) => {
        const details = node('details');
        details.append(node('summary', label), ...content);
        return details;
    };
    const iconNode = icon => {
        const element = node('span', icon, 'card-icon');
        element.setAttribute('aria-hidden', 'true');
        return element;
    };
    const highlighting = tutorHighlights.initialize(lesson, document);
    const stickyHeader = (() => {
        const header = $('page-header');
        const height = () => header.getBoundingClientRect().height;
        let compact = false;
        let delta;
        const measure = () => {
            if (delta === undefined) {
                header.classList.toggle('header-compact', false);
                const expanded = height();
                header.classList.toggle('header-compact', true);
                delta = Math.max(0, expanded - height());
                header.classList.toggle('header-compact', compact);
            }
            return delta;
        };
        const apply = value => {
            compact = value;
            header.classList.toggle('header-compact', value);
            // The bottom margin keeps the in-flow height constant, so content never jumps while the header shrinks.
            header.style.marginBottom = value ? `${measure()}px` : '';
        };
        const sync = () => {
            const value = measure() > 0 && window.scrollY > measure();
            if (value !== compact) apply(value);
        };
        // Registered before the learning controller so it measures the updated header on each scroll.
        document.addEventListener('scroll', sync, { passive: true });
        window.addEventListener('resize', () => {
            delta = undefined;
            if (compact) apply(true);
            sync();
        });
        return {
            sync,
            // Header height once the page is scrolled so that element sits just below the header.
            heightFor(element) {
                const current = height();
                const small = compact ? current : current - measure();
                const top = element.getBoundingClientRect().top + window.scrollY;
                return top - small - 16 > measure() ? small : small + measure();
            }
        };
    })();
    const hints = [];
    const hint = (text, explanation, tag = 'p', targets = {}) => {
        const block = node('div', undefined, 'hint');
        const prompt = targets.content || paragraph(text, tag, { target: targets.prompt, prefix: targets.prefix });
        prompt.className = 'hint-prompt';
        const content = paragraph(explanation, 'p', { target: targets.explanation });
        content.className = 'hint-content';
        content.id = `hint-content-${hints.length + 1}`;
        const drawer = node('div', undefined, 'hint-drawer');
        drawer.append(content);
        let animation;
        const setOpen = (expanded, animate = true) => {
            const from = drawer.getBoundingClientRect().height;
            animation?.cancel();
            trigger.setAttribute('aria-expanded', String(expanded));
            drawer.inert = !expanded;
            content.hidden = false;
            drawer.hidden = false;
            const finish = () => {
                content.hidden = !expanded;
                drawer.hidden = !expanded;
                animation = undefined;
            };
            if (!animate || !drawer.checkVisibility() || matchMedia('(prefers-reduced-motion: reduce)').matches) {
                finish();
                return;
            }
            const current = drawer.animate([
                { height: `${from}px`, opacity: expanded ? .4 : 1 },
                { height: `${expanded ? drawer.getBoundingClientRect().height : 0}px`, opacity: expanded ? 1 : 0 }
            ], { duration: 220, easing: 'ease-out' });
            animation = current;
            current.finished.then(() => {
                if (animation === current) finish();
            }).catch(error => {
                if (error.name !== 'AbortError') console.error('Animaci nápovědy se nepodařilo dokončit.', error);
            });
        };
        const trigger = button('', () => {
            setOpen(trigger.getAttribute('aria-expanded') !== 'true');
            syncLearningControls();
        }, 'hint-toggle');
        trigger.append(iconNode('💡'), document.createTextNode(' '), node('span', 'Nápověda'));
        trigger.setAttribute('aria-controls', content.id);
        block.append(prompt, trigger, drawer);
        setOpen(false, false);
        hints.push({ content, setOpen, get open() { return trigger.getAttribute('aria-expanded') === 'true'; } });
        return block;
    };
    const heading = (text, icon, fallback, tag = 'h2') => {
        const element = node(tag);
        element.append(iconNode(icon || fallback), node('span', text, 'heading-text'));
        return element;
    };
    const focusContent = element => {
        element.focus({ preventScroll: true });
        const top = $('page-header').getBoundingClientRect().bottom + 16;
        const bounds = element.getBoundingClientRect();
        if (bounds.top < top || bounds.bottom > innerHeight) {
            element.style.scrollMarginTop = `${stickyHeader.heightFor(element) + 16}px`;
            element.scrollIntoView({ block: 'start' });
            stickyHeader.sync();
        }
    };
    let definitionTrigger = null;
    const positionDefinition = () => {
        if (!definitionTrigger || !$('definition').matches(':popover-open')) return;
        const anchor = definitionTrigger.getBoundingClientRect();
        const panel = $('definition');
        // Layout dimensions stay stable while the popup's flip transforms its painted bounds.
        const bounds = { width: panel.offsetWidth, height: panel.offsetHeight };
        const gap = 12;
        const top = anchor.bottom + gap + bounds.height <= innerHeight
            ? anchor.bottom + gap : anchor.top - gap - bounds.height;
        panel.style.left = `${Math.max(gap, Math.min(anchor.left, innerWidth - bounds.width - gap))}px`;
        panel.style.top = `${Math.max(gap, Math.min(top, innerHeight - bounds.height - gap))}px`;
    };
    const closeDefinition = (restoreFocus = false) => {
        const trigger = definitionTrigger;
        $('definition').hidePopover();
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
        definitionTrigger = null;
        if (restoreFocus && trigger) trigger.focus({ preventScroll: true });
    };
    const definition = (trigger, title, text, icon = '📖') => {
        if (definitionTrigger === trigger && $('definition').matches(':popover-open')) {
            closeDefinition(true);
            return;
        }
        if (definitionTrigger) definitionTrigger.setAttribute('aria-expanded', 'false');
        definitionTrigger = trigger;
        trigger.setAttribute('aria-controls', 'definition');
        trigger.setAttribute('aria-expanded', 'true');
        $('definition-title').replaceChildren(iconNode(icon), node('span', title));
        $('definition-text').textContent = text;
        const panel = $('definition');
        panel.classList.remove('definition-flip');
        if (trigger.classList.contains('term') && trigger.closest('#learning-content')) {
            // Replay the entrance when another term replaces an already-open popup.
            void panel.offsetWidth;
            panel.classList.add('definition-flip');
        }
        $('definition').showPopover();
        positionDefinition();
        $('definition-close').focus({ preventScroll: true });
    };
    const definitionButton = (label, title, text, className, icon) => {
        const trigger = button(label, () => definition(trigger, title, text, icon), className);
        trigger.setAttribute('aria-haspopup', 'dialog');
        trigger.setAttribute('aria-controls', 'definition');
        trigger.setAttribute('aria-expanded', 'false');
        return trigger;
    };
    $('definition-close').addEventListener('click', () => closeDefinition(true));
    $('definition').addEventListener('toggle', event => {
        if (event.newState === 'closed' && definitionTrigger) {
            const restoreFocus = $('definition').contains(document.activeElement) || document.activeElement === document.body;
            closeDefinition(restoreFocus);
        }
    });
    const closeGlossary = (restoreFocus = true) => {
        closeDefinition();
        $('glossary-drawer').hidePopover();
        $('glossary-toggle').setAttribute('aria-expanded', 'false');
        if (restoreFocus && !$('glossary-toggle').hidden) $('glossary-toggle').focus({ preventScroll: true });
    };
    $('glossary-toggle').addEventListener('click', () => {
        if ($('glossary-drawer').matches(':popover-open')) {
            closeGlossary();
            return;
        }
        closeDefinition();
        $('glossary-drawer').showPopover();
        $('glossary-toggle').setAttribute('aria-expanded', 'true');
        $('glossary-close').focus({ preventScroll: true });
    });
    $('glossary-close').addEventListener('click', () => closeGlossary());
    const closeSettings = (restoreFocus = false) => {
        if (!$('settings').open) return;
        $('settings').open = false;
        if (restoreFocus) $('settings').querySelector('summary').focus({ preventScroll: true });
    };
    const dismissGlossaryOutside = event => {
        if ($('glossary-drawer').matches(':popover-open') &&
            !$('glossary-drawer').contains(event.target) &&
            !$('definition').contains(event.target) &&
            !$('glossary-toggle').contains(event.target)) closeGlossary(false);
    };
    document.addEventListener('pointerdown', dismissGlossaryOutside);
    document.addEventListener('focusin', dismissGlossaryOutside);
    const dismissSettingsOutside = event => {
        if (!$('settings').contains(event.target)) closeSettings();
    };
    document.addEventListener('pointerdown', dismissSettingsOutside);
    document.addEventListener('focusin', dismissSettingsOutside);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && $('definition').matches(':popover-open')) {
            event.preventDefault();
            closeDefinition(true);
        } else if (event.key === 'Escape' && $('glossary-drawer').matches(':popover-open')) {
            event.preventDefault();
            closeGlossary();
        } else if (event.key === 'Escape' && $('settings').open) {
            event.preventDefault();
            closeSettings(true);
        }
    });
    window.addEventListener('resize', positionDefinition);
    document.addEventListener('scroll', positionDefinition, true);
    const forms = new Map();
    lesson.glossary.forEach(entry => [entry.term, ...entry.forms].forEach(form => forms.set(form.toLocaleLowerCase('cs'), entry)));
    const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${[...forms.keys()].sort((a, b) => b.length - a.length).map(escapeRegex).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    const paragraph = (text, tag = 'p', highlight = {}) => {
        const element = node(tag);
        const prefix = highlight.prefix || 0;
        if (prefix) element.append(document.createTextNode(text.slice(0, prefix)));
        text = text.slice(prefix);
        const container = highlight.target ? node('span', undefined, 'highlight-text') : element;
        const linkedEntries = new Set();
        let offset = 0;
        for (const match of text.matchAll(pattern)) {
            container.append(document.createTextNode(text.slice(offset, match.index)));
            const entry = forms.get(match[0].toLocaleLowerCase('cs'));
            if (linkedEntries.has(entry)) container.append(document.createTextNode(match[0]));
            else {
                container.append(definitionButton(match[0], entry.term, entry.definition, 'term', entry.icon));
                linkedEntries.add(entry);
            }
            offset = match.index + match[0].length;
        }
        container.append(document.createTextNode(text.slice(offset)));
        if (highlight.target) {
            element.append(container);
            highlighting.register(container, highlight.target, highlight.offset || 0);
        }
        return element;
    };
    const styles = { note: 'Poznámka', example: 'Příklad', tip: 'Tip', warning: 'Pozor',
        comment: 'Komentář', fun: 'Zajímavost', extra: 'Zajímavost navíc', quote: 'Citace', important: 'Důležité' };
    const styleParagraph = (element, style = 'plain', labelled = true) => {
        if (style !== 'plain') {
            element.className = `${element.className || ''} callout callout-${style}`.trim();
            if (labelled) {
                const label = node('strong', `${styles[style]}: `, 'callout-label');
                if (style === 'important') label.prepend(iconNode('⭐'));
                element.prepend(label);
            } else {
                element.setAttribute('aria-label', styles[style]);
                if (style === 'important' || style === 'extra') element.setAttribute('role', 'note');
            }
        }
        return element;
    };
    const paragraphs = (blocks, target, { extraLabelled = true } = {}) => (blocks || []).map((block, index) =>
        styleParagraph(paragraph(block.text, block.style === 'quote' ? 'blockquote' : 'p',
            { target: target ? `${target}.${index}.text` : undefined }), block.style,
        block.style !== 'extra' || extraLabelled));
    // Image files stay next to the page; the build supplies only verified metadata.
    const imageData = $('lesson-images')?.textContent ? JSON.parse($('lesson-images').textContent) : { files: {} };
    const figure = file => {
        const data = imageData.files[file];
        const source = `${imageData.folder}/${file}`;
        // Only relative <lesson-id>-img/<name>.webp paths, never other URLs.
        if (!data || !/^[a-z0-9]+(?:-[a-z0-9]+)*-img\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/.test(source)) return undefined;
        const element = node('figure', undefined, `lesson-figure ${data.height > data.width ? 'lesson-figure-portrait' : 'lesson-figure-wide'}`);
        const image = node('img');
        image.src = source;
        image.alt = data.alt;
        image.width = data.width;
        image.height = data.height;
        image.loading = 'lazy';
        image.decoding = 'async';
        element.append(image);
        if (data.caption) element.append(node('figcaption', data.caption));
        return element;
    };
    const speech = subject.listening ? initializeTutorSpeech({ node, button,
        warning: $('voice-warning'), voiceSwitch: $('voice-switch') }) : null;
    const context = { $, node, button, disclose, hint, paragraph, paragraphs, heading, speech, figure };
    $('topic').textContent = lesson.topic;
    $('subtitle').textContent = lesson.subtitle || 'Každým krokem objevíš něco nového. Zkus to!';
    subject.renderOriginalIntroduction?.(context, lesson);
    let originalGroup;
    lesson.original.forEach((section, index) => {
        if (lesson.subject === 'english' && section.group) {
            originalGroup = node('section', undefined, 'lesson-section source-group');
            const title = node('h2', section.group, 'lesson-section-heading');
            title.id = `original-group-${index}`;
            originalGroup.setAttribute('aria-labelledby', title.id);
            originalGroup.append(title);
            $('original-content').append(originalGroup);
        }
        const article = node('article', undefined, 'card');
        article.append(heading(section.heading, section.icon, '📄', originalGroup ? 'h3' : 'h2'));
        if (section.panelDescription) {
            const description = node('aside', undefined, 'comic-panel-description');
            description.lang = 'cs-CZ';
            description.append(node('p', section.panelDescription));
            article.append(description);
        }
        const text = node('div', undefined, 'original-text');
        if (section.language) text.lang = section.language;
        const corrections = (subject.originalCorrections || lesson.corrections || []).filter(correction => correction.section === index)
            .sort((a, b) => section.text.indexOf(a.quote) - section.text.indexOf(b.quote));
        let paragraphOffset = 0;
        (section.paragraphs || [{ style: 'plain', text: section.text }]).forEach((block, blockIndex) => {
            if (blockIndex) text.append(document.createTextNode('\n\n'));
            const content = node(block.style === 'quote' ? 'blockquote' : 'p');
            const source = node('span', undefined, 'highlight-text');
            let offset = 0;
            for (const correction of corrections.filter(item => block.text.includes(item.quote))) {
                const start = block.text.indexOf(correction.quote);
                source.append(document.createTextNode(block.text.slice(offset, start)));
                const mark = definitionButton(correction.quote, correction.title || subject.correctionTitle || 'Historická oprava', correction.explanation,
                    correction.kind === 'spellingVariant' ? 'correction correction-variant' : 'correction', '🔎');
                mark.title = correction.title ? `${correction.title}: ${correction.explanation}` : correction.explanation;
                source.append(mark);
                offset = start + correction.quote.length;
            }
            source.append(document.createTextNode(block.text.slice(offset)));
            content.append(source);
            highlighting.register(source, `original.${index}.text`, paragraphOffset);
            paragraphOffset += block.text.length + 2;
            text.append(styleParagraph(content, block.style, false));
        });
        styleParagraph(article, section.style);
        article.append(text);
        subject.renderOriginalNotes?.(context, article, section, index);
        subject.renderOriginalControls?.(context, article, section, index);
        (originalGroup || $('original-content')).append(article);
    });
    subject.renderLearning(context, lesson);
    const learning = initializeLearning(lesson, document, stickyHeader);
    const learningDetails = [...$('learning-content').querySelectorAll('details')];
    const syncLearningControls = () => {
        $('expand-learning').disabled = learningDetails.every(details => details.open) && hints.every(hint => hint.open);
        $('collapse-learning').disabled = learningDetails.every(details => !details.open) && hints.every(hint => !hint.open);
    };
    const setLearningOpen = open => {
        learningDetails.forEach(details => { details.open = open; });
        hints.forEach(hint => hint.setOpen(open));
        syncLearningControls();
    };
    $('expand-learning').addEventListener('click', () => setLearningOpen(true));
    $('collapse-learning').addEventListener('click', () => setLearningOpen(false));
    $('learning-content').addEventListener('toggle', syncLearningControls, true);
    syncLearningControls();
    lesson.glossary.forEach(entry => {
        const trigger = definitionButton(entry.term, entry.term, entry.definition, undefined, entry.icon);
        trigger.prepend(iconNode(entry.icon || '📖'));
        $('glossary').append(trigger);
    });
    return { ...context, focusContent, closeGlossary, closeSettings, highlighting, learning, stickyHeader,
        finishLearningAnimations: () => hints.forEach(hint => hint.setOpen(hint.open, false)) };
}
