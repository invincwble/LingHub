export interface ApkReleaseInfo {
  tagName: string;
  apkUrl: string;
  releaseUrl: string;
}

export const CURRENT_APP_TAG: string = import.meta.env.VITE_APP_TAG || 'dev';

const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/invincwble/LingHub/releases/latest';
const GITHUB_RELEASES_FALLBACK = 'https://github.com/invincwble/LingHub/releases';

function parseTagNumbers(tag: string): number[] {
  return tag
    .replace(/^v/i, '')
    .split('.')
    .map((n) => Number.parseInt(n, 10))
    .filter((n) => !Number.isNaN(n));
}

export function isNewerRelease(latestTag: string, currentTag: string): boolean {
  if (!currentTag || currentTag === 'dev') return true;
  if (latestTag.trim() === currentTag.trim()) return false;

  const latestParts = parseTagNumbers(latestTag);
  const currentParts = parseTagNumbers(currentTag);
  const len = Math.max(latestParts.length, currentParts.length);

  for (let i = 0; i < len; i += 1) {
    const l = latestParts[i] ?? 0;
    const c = currentParts[i] ?? 0;
    if (l > c) return true;
    if (l < c) return false;
  }

  return false;
}

export async function checkLatestApkRelease(): Promise<ApkReleaseInfo> {
  const response = await fetch(GITHUB_LATEST_RELEASE_API, {
    headers: { Accept: 'application/vnd.github+json' },
  });

  if (!response.ok) {
    throw new Error('Não foi possível verificar atualizações agora.');
  }

  const data = (await response.json()) as {
    tag_name?: string;
    html_url?: string;
    assets?: Array<{ name?: string; browser_download_url?: string }>;
  };

  const apkAsset =
    data.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk')) ?? data.assets?.[0];

  return {
    tagName: data.tag_name ?? 'latest',
    apkUrl: apkAsset?.browser_download_url ?? data.html_url ?? GITHUB_RELEASES_FALLBACK,
    releaseUrl: data.html_url ?? GITHUB_RELEASES_FALLBACK,
  };
}
