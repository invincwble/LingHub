function toGoogleLangCode(lang: string): string {
  const normalized = lang.trim().toLowerCase();
  if (normalized.startsWith('pt')) return 'pt';
  if (normalized.startsWith('en')) return 'en';
  if (normalized.startsWith('es')) return 'es';
  if (normalized.startsWith('fr')) return 'fr';
  if (normalized.startsWith('de')) return 'de';
  if (normalized.startsWith('it')) return 'it';
  if (normalized.startsWith('ja')) return 'ja';
  return normalized.split('-')[0] || 'en';
}

export function getGoogleTranslateUrl(text: string, sourceLang = 'en-US', targetLang = 'pt-BR'): string {
  const sl = toGoogleLangCode(sourceLang);
  const tl = toGoogleLangCode(targetLang);
  const params = new URLSearchParams({
    sl,
    tl,
    text: text.trim(),
    op: 'translate',
  });
  return `https://translate.google.com/?${params.toString()}`;
}

/**
 * Translates text using Google Translate's public web endpoint.
 */
export async function translateWithGoogle(
  text: string,
  sourceLang = 'en-US',
  targetLang = 'pt-BR',
): Promise<string> {
  const clean = text.trim();
  if (!clean) {
    throw new Error('Digite uma palavra ou frase para traduzir.');
  }

  const sl = toGoogleLangCode(sourceLang);
  const tl = toGoogleLangCode(targetLang);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(clean)}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Não foi possível conectar ao Google Tradutor.');
  }

  const data = (await response.json()) as unknown;
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('Resposta inesperada do Google Tradutor.');
  }

  const translated = (data[0] as Array<unknown>)
    .map((segment) => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
    .join('')
    .trim();

  if (!translated) {
    throw new Error('Nenhuma tradução retornada.');
  }

  return translated;
}
