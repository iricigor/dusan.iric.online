'use strict';

function initializeTutorNavigation(context, quiz) {
    const { $, closeGlossary, closeSettings, highlighting, learning, finishLearningAnimations, stickyHeader } = context;
    const { pauseAnswerClock, resumeAnswerClock, abandonQuiz } = quiz;
    const tabs = [...document.querySelectorAll('[data-tab]')];
    const groups = [...document.querySelectorAll('.tab-group')].map(group => ({
        label: group.querySelector('.tab-group-label'),
        list: group.querySelector('[role="tablist"]'),
        tabs: [...group.querySelectorAll('[data-tab]')]
    }));
    const groupOf = tab => groups.find(group => group.tabs.includes(tab));
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let requestedTab = tabs[0];
    let pendingTab = null;
    let tabTransition;
    let tabEntrance;
    reducedMotion.addEventListener('change', event => {
        if (event.matches) {
            tabTransition?.skipTransition();
            tabEntrance?.cancel();
            finishLearningAnimations();
        }
    });
    const activateTab = (tab, focus = false) => {
        if (tab === requestedTab) return true;
        if (quiz.isActive()) {
            if ($('quiz-leave-dialog').open) return false;
            pauseAnswerClock();
            closeGlossary(false);
            closeSettings();
            pendingTab = tab;
            $('quiz-leave-dialog').showModal();
            $('quiz-stay').focus({ preventScroll: true });
            return false;
        }
        requestedTab = tab;
        tabTransition?.skipTransition();
        tabEntrance?.cancel();
        const update = () => {
            if (tab !== requestedTab) return;
            closeGlossary(false);
            closeSettings();
            $('glossary-toggle').hidden = tab.dataset.tab !== 'learning';
            $('learning-controls').hidden = tab.dataset.tab !== 'learning';
            highlighting.setTab(tab.dataset.tab);
            pauseAnswerClock();
            groups.forEach(group => {
                const open = group === groupOf(tab);
                group.label.setAttribute('aria-expanded', String(open));
                group.list.hidden = !open;
            });
            tabs.forEach(other => {
                const active = other === tab;
                other.setAttribute('aria-selected', String(active));
                other.tabIndex = active ? 0 : -1;
                $(other.dataset.tab).hidden = !active;
            });
            window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
            stickyHeader.sync();
            learning.setTab(tab.dataset.tab);
            resumeAnswerClock();
            if (focus) tab.focus({ preventScroll: true });
        };
        if (typeof document.startViewTransition === 'function' && !reducedMotion.matches) {
            tabTransition = document.startViewTransition(update);
            tabTransition.ready.catch(error => {
                if (error.name !== 'AbortError') console.error('Animaci přepnutí záložky se nepodařilo spustit.', error);
            });
        } else {
            update();
            const panel = $(tab.dataset.tab);
            if (!reducedMotion.matches && typeof panel.animate === 'function') {
                tabEntrance = panel.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }],
                    { duration: 300, easing: 'ease-out' });
            }
        }
        return true;
    };
    const stayInQuiz = () => {
        if (!pendingTab) return;
        pendingTab = null;
        $('quiz-leave-dialog').close();
        resumeAnswerClock();
        requestedTab.focus({ preventScroll: true });
    };
    $('quiz-stay').addEventListener('click', stayInQuiz);
    $('quiz-leave-dialog').addEventListener('cancel', event => {
        event.preventDefault();
        stayInQuiz();
    });
    $('quiz-leave').addEventListener('click', () => {
        if (!pendingTab) return;
        const tab = pendingTab;
        pendingTab = null;
        $('quiz-leave-dialog').close();
        abandonQuiz();
        activateTab(tab, true);
    });
    groups.forEach(group => group.label.addEventListener('click', () => {
        if (group === groupOf(requestedTab)) return;
        activateTab(group.tabs[0], true);
    }));
    tabs.forEach(tab => {
        tab.addEventListener('click', () => activateTab(tab));
        tab.addEventListener('keydown', event => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const siblings = groupOf(tab).tabs;
            const index = siblings.indexOf(tab);
            const target = {
                ArrowRight: (index + 1) % siblings.length,
                ArrowLeft: (index + siblings.length - 1) % siblings.length,
                Home: 0,
                End: siblings.length - 1
            }[event.key];
            if (target === undefined) return;
            event.preventDefault();
            if (activateTab(siblings[target])) siblings[target].focus();
        });
    });
    const systemTheme = matchMedia('(prefers-color-scheme: dark)');
    const isDark = () => document.documentElement.dataset.theme === 'dark' ||
        (!document.documentElement.dataset.theme && systemTheme.matches);
    const syncTheme = () => $('theme').setAttribute('aria-checked', String(isDark()));
    syncTheme();
    systemTheme.addEventListener('change', syncTheme);
    $('theme').addEventListener('click', () => {
        document.documentElement.dataset.theme = isDark() ? 'light' : 'dark';
        syncTheme();
    });
}
