'use strict';

const biologyKnowledge = typeof module !== 'undefined' && module.exports ? require('./knowledge.js') :
    { selectKnowledgeQuestions, scoreAnswer, createKnowledgeSubject };

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { selectQuestions: biologyKnowledge.selectKnowledgeQuestions, scoreAnswer: biologyKnowledge.scoreAnswer };
}
if (typeof document !== 'undefined') {
    initializeTutor(JSON.parse(document.getElementById('lesson-data').textContent),
        biologyKnowledge.createKnowledgeSubject({
            storagePrefix: 'biology-tutor:v6', icon: '🌿', correctionTitle: 'Přírodovědné upřesnění',
            illustrationNote: 'Obrázky jsou ilustrace vytvořené pomocí AI. Pomáhají s učením, nejsou to fotografie.'
        }));
}
