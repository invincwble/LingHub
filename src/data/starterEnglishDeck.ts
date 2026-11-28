import { createNewCard } from '../engine/srs';
import type { Card, Deck } from '../types/anki';

export function buildStarterData(now = Date.now()): { decks: Deck[]; cards: Card[] } {
  const deckEssentialsId = 'deck-en-essentials';
  const deckPhrasalId = 'deck-en-phrasals';

  const decks: Deck[] = [
    {
      id: deckEssentialsId,
      name: 'Inglês: Essencial do Dia a Dia',
      description: 'Frases e vocabulário fundamentais para conversação rápida. Você pode editar ou adicionar novos cards.',
      language: 'en-US',
      nativeLanguage: 'pt-BR',
      newCardsPerDay: 20,
      reviewsPerDay: 100,
      createdAt: now,
    },
    {
      id: deckPhrasalId,
      name: 'Inglês: Phrasal Verbs & Expressões',
      description: 'Expressões naturais usadas por nativos no trabalho e no cotidiano.',
      language: 'en-US',
      nativeLanguage: 'pt-BR',
      newCardsPerDay: 15,
      reviewsPerDay: 100,
      createdAt: now + 1,
    },
  ];

  const rawCards: Array<
    Omit<Card, 'state' | 'due' | 'interval' | 'easeFactor' | 'reps' | 'lapses' | 'stepIndex' | 'createdAt' | 'updatedAt'>
  > = [
    {
      id: 'starter-1',
      deckId: deckEssentialsId,
      front: 'How is it going?',
      back: 'Como vão as coisas? / Tudo bem?',
      phonetic: '/haʊ ɪz ɪt ˈɡoʊɪŋ/',
      example: 'Hey, how is it going? Long time no see!',
      exampleTranslation: 'Ei, como vão as coisas? Quanto tempo!',
      notes: 'Mais natural e informal que "How are you?".',
      tags: ['saudações', 'conversação'],
    },
    {
      id: 'starter-2',
      deckId: deckEssentialsId,
      front: 'Could you say that again, please?',
      back: 'Você poderia repetir isso, por favor?',
      phonetic: '/kʊd ju seɪ ðæt əˈɡɛn pliz/',
      example: 'Sorry, the audio cut out. Could you say that again, please?',
      exampleTranslation: 'Desculpe, o áudio cortou. Você poderia repetir isso, por favor?',
      tags: ['sobrevivência', 'educação'],
    },
    {
      id: 'starter-3',
      deckId: deckEssentialsId,
      front: 'I am looking forward to it',
      back: 'Estou ansioso por isso / Mal posso esperar',
      phonetic: '/aɪ æm ˈlʊkɪŋ ˈfɔrwərd tu ɪt/',
      example: 'Thanks for the invite! I am looking forward to it.',
      exampleTranslation: 'Obrigado pelo convite! Estou ansioso por isso.',
      notes: 'Use "to + verbo com -ing" depois de "look forward to".',
      tags: ['expressões'],
    },
    {
      id: 'starter-4',
      deckId: deckEssentialsId,
      front: 'It makes sense',
      back: 'Faz sentido',
      phonetic: '/ɪt meɪks sɛns/',
      example: 'Now that you explained it, it makes sense.',
      exampleTranslation: 'Agora que você explicou, faz sentido.',
      tags: ['conversação'],
    },
    {
      id: 'starter-5',
      deckId: deckEssentialsId,
      front: 'Never mind',
      back: 'Deixa pra lá / Não importa',
      phonetic: '/ˈnɛvər maɪnd/',
      example: 'Oh, I found my keys. Never mind!',
      exampleTranslation: 'Ah, achei minhas chaves. Deixa pra lá!',
      tags: ['conversação'],
    },
    {
      id: 'starter-6',
      deckId: deckEssentialsId,
      front: 'By the way',
      back: 'A propósito / Aliás',
      phonetic: '/baɪ ðə weɪ/',
      example: 'By the way, did you finish the report?',
      exampleTranslation: 'Aliás, você terminou o relatório?',
      tags: ['conectivos'],
    },
    {
      id: 'starter-7',
      deckId: deckEssentialsId,
      front: 'I have no idea',
      back: 'Não faço ideia',
      phonetic: '/aɪ hæv noʊ aɪˈdiə/',
      example: 'Where did he go? — I have no idea.',
      exampleTranslation: 'Para onde ele foi? — Não faço ideia.',
      tags: ['conversação'],
    },
    {
      id: 'starter-8',
      deckId: deckEssentialsId,
      front: 'Take your time',
      back: 'Sem pressa / Leve o tempo que precisar',
      phonetic: '/teɪk jʊr taɪm/',
      example: 'No rush at all, take your time.',
      exampleTranslation: 'Sem pressa alguma, leve o tempo que precisar.',
      tags: ['educação'],
    },
    {
      id: 'starter-9',
      deckId: deckPhrasalId,
      front: 'Figure out',
      back: 'Descobrir / Entender / Resolver',
      phonetic: '/ˈfɪɡjər aʊt/',
      example: 'I need to figure out how this bug happens.',
      exampleTranslation: 'Preciso descobrir como esse bug acontece.',
      tags: ['phrasal-verb', 'trabalho'],
    },
    {
      id: 'starter-10',
      deckId: deckPhrasalId,
      front: 'Give up',
      back: 'Desistir',
      phonetic: '/ɡɪv ʌp/',
      example: "Don't give up! You are making great progress.",
      exampleTranslation: 'Não desista! Você está fazendo um ótimo progresso.',
      tags: ['phrasal-verb'],
    },
    {
      id: 'starter-11',
      deckId: deckPhrasalId,
      front: 'Catch up',
      back: 'Colocar o papo em dia / Alcançar',
      phonetic: '/kætʃ ʌp/',
      example: "Let's grab coffee and catch up sometime.",
      exampleTranslation: 'Vamos tomar um café e colocar o papo em dia qualquer dia.',
      tags: ['phrasal-verb', 'social'],
    },
    {
      id: 'starter-12',
      deckId: deckPhrasalId,
      front: 'Run out of',
      back: 'Ficar sem / Acabar (estoque, tempo)',
      phonetic: '/rʌn aʊt ʌv/',
      example: 'We ran out of coffee this morning.',
      exampleTranslation: 'Ficamos sem café hoje de manhã.',
      tags: ['phrasal-verb'],
    },
  ];

  const cards = rawCards.map((item, idx) => createNewCard(item, now + idx));
  return { decks, cards };
}
