import type { ShortVideoItem } from '../types/anki';

export interface ShortsFeedPage {
  items: ShortVideoItem[];
  nextPageToken: string | null;
}

export async function fetchYouTubeShortsFeed(
  apiKey: string,
  query: string,
  pageToken?: string | null,
): Promise<ShortsFeedPage> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Configure sua chave API do YouTube nas Configurações para carregar o feed automático.');
  }

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoDuration: 'short',
    relevanceLanguage: 'en',
    maxResults: '15',
    q: query,
    key: cleanKey,
  });

  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`);
  if (!res.ok) {
    if (res.status === 400 || res.status === 403) {
      throw new Error('Chave API do YouTube inválida ou YouTube Data API v3 não ativada no projeto.');
    }
    throw new Error(`Erro ao buscar Shorts (${res.status}).`);
  }

  const data = (await res.json()) as {
    nextPageToken?: string;
    items?: Array<{
      id?: { videoId?: string };
      snippet?: { title?: string; channelTitle?: string };
    }>;
  };

  const now = Date.now();
  const items: ShortVideoItem[] = (data.items ?? [])
    .filter((entry) => Boolean(entry.id?.videoId))
    .map((entry, idx) => ({
      id: `yt-${entry.id!.videoId}-${now}-${idx}`,
      youtubeId: entry.id!.videoId!,
      title: entry.snippet?.title ?? 'English Short',
      channel: entry.snippet?.channelTitle ?? 'YouTube Shorts',
      createdAt: now + idx,
    }));

  return {
    items,
    nextPageToken: data.nextPageToken ?? null,
  };
}
