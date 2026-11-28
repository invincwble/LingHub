export interface GeminiCardSuggestion {
  translation: string;
  phonetic: string;
}

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'] as const;

/**
 * Calls Google Gemini API (user-provided API key) to get translation and IPA phonetic transcription.
 */
export async function translateWithGemini(
  apiKey: string,
  text: string,
  sourceLang = 'en-US',
  targetLang = 'pt-BR',
): Promise<GeminiCardSuggestion> {
  const cleanKey = apiKey.trim();
  const cleanText = text.trim();

  if (!cleanKey) {
    throw new Error('Cole sua chave API do Gemini nas Configurações primeiro.');
  }
  if (!cleanText) {
    throw new Error('Digite a palavra ou frase na Frente primeiro.');
  }

  const prompt = `Traduza "${cleanText}" do idioma "${sourceLang}" para "${targetLang}" e escreva APENAS a pronúncia aproximada usando sílabas fáceis em português brasileiro (ex: "lúk fór-uard tu", "aguén"). NÃO inclua símbolos IPA, nem barras, nem parênteses. Responda apenas em JSON com as chaves "translation" (string curta e natural) e "phonetic" (apenas a pronúncia em português).`;

  let response: Response | null = null;
  let lastErrorBody = '';

  for (const model of GEMINI_MODELS) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20000);

    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              maxOutputTokens: 140,
              thinkingConfig: {
                thinkingLevel: model === 'gemini-3.8-flash' ? 'low' : 'minimal',
              },
            },
          }),
        },
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('A IA demorou muito para responder. Tente novamente.');
      }
      throw err;
    } finally {
      window.clearTimeout(timeoutId);
    }

    if (response.ok) {
      break;
    }

    lastErrorBody = await response.text().catch(() => '');
    if (response.status !== 404) {
      break;
    }
  }

  if (!response || !response.ok) {
    const status = response?.status ?? 0;
    if (status === 400 || status === 403) {
      throw new Error('Chave API do Gemini inválida ou sem permissão.');
    }
    throw new Error(`Erro na API do Gemini (${status}): ${lastErrorBody.slice(0, 140)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!rawText) {
    throw new Error('O Gemini não retornou conteúdo.');
  }

  const parsed = JSON.parse(rawText) as Partial<GeminiCardSuggestion>;
  return {
    translation: (parsed.translation ?? '').trim(),
    phonetic: (parsed.phonetic ?? '').trim(),
  };
}
