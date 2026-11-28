export interface ApkReleaseInfo {
  tagName: string;
  apkUrl: string;
  releaseUrl: string;
}

const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/invincwble/LingHub/releases/latest';
const GITHUB_RELEASES_FALLBACK = 'https://github.com/invincwble/LingHub/releases';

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
