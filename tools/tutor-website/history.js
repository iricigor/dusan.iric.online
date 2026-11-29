'use strict';

const historyKnowledge = typeof module !== 'undefined' && module.exports ? require('./knowledge.js') :
    { normalizeAnswer, shuffle, selectKnowledgeQuestions, scoreAnswer, grade, compareResults, createKnowledgeSubject };

function selectQuestions(questions, mode, random = Math.random) {
    return historyKnowledge.selectKnowledgeQuestions(questions, mode, random, true);
}

if (typeof module !== 'undefined' && module.exports) {
    const { normalizeAnswer, shuffle, scoreAnswer, grade, compareResults } = historyKnowledge;
    module.exports = { normalizeAnswer, shuffle, selectQuestions, scoreAnswer, grade, compareResults };
}
if (typeof document !== 'undefined') {
    initializeTutor(JSON.parse(document.getElementById('lesson-data').textContent),
        historyKnowledge.createKnowledgeSubject({ storagePrefix: 'history-tutor:v1', icon: '🏰', requireYear: true }));
}
