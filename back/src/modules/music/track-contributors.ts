export interface TrackArtist {
  deezerId: string | null;
  name: string;
  picture: string | null;
}

export interface TrackArtistSource {
  artistName?: string | null;
  artistDeezerId?: string | null;
  artistPicture?: string | null;
  metadata?: unknown;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function deezerIdValue(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string' && /^\d+$/.test(value)) return value;
  return null;
}

function pictureValue(record: Record<string, unknown>): string | null {
  return (
    stringValue(record.picture_medium) ??
    stringValue(record.pictureMedium) ??
    stringValue(record.picture_big) ??
    stringValue(record.pictureBig) ??
    stringValue(record.picture) ??
    stringValue(record.picture_small) ??
    stringValue(record.pictureSmall) ??
    stringValue(record.picture_xl) ??
    stringValue(record.pictureXl)
  );
}

export function normalizeContributors(value: unknown): TrackArtist[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const artists: TrackArtist[] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (!record) continue;
    const deezerId = deezerIdValue(record.id) ?? deezerIdValue(record.deezerId);
    const name = stringValue(record.name);
    if (!deezerId || !name || seen.has(deezerId)) continue;
    seen.add(deezerId);
    artists.push({ deezerId, name, picture: pictureValue(record) });
  }
  return artists;
}

export function storedContributors(metadata: unknown): TrackArtist[] | null {
  const record = asRecord(metadata);
  if (!record) return null;
  return normalizeContributors(record.contributors);
}

export function hasResolvedContributors(metadata: unknown): boolean {
  const record = asRecord(metadata);
  return Boolean(record && Array.isArray(record.contributors));
}

export async function fetchTrackContributors(deezerId: string): Promise<TrackArtist[] | null> {
  try {
    const response = await fetch(
      `https://api.deezer.com/track/${encodeURIComponent(deezerId)}`,
    );
    if (!response.ok) return null;
    const payload = asRecord(await response.json());
    if (!payload || payload.error) return null;
    return normalizeContributors(payload.contributors) ?? [];
  } catch {
    return null;
  }
}

export function trackArtists(track: TrackArtistSource): TrackArtist[] {
  const metadata = asRecord(track.metadata);
  const metadataArtist = asRecord(metadata?.artist);
  const artists = storedContributors(track.metadata) ?? [];
  const primaryId =
    deezerIdValue(track.artistDeezerId) ?? deezerIdValue(metadataArtist?.id);
  const primaryName =
    stringValue(track.artistName) ?? stringValue(metadataArtist?.name);
  const primaryPicture =
    stringValue(track.artistPicture) ??
    (metadataArtist ? pictureValue(metadataArtist) : null);

  if (!primaryName) return artists;
  const existing = primaryId
    ? artists.find((artist) => artist.deezerId === primaryId)
    : artists.find((artist) => artist.name === primaryName);
  if (existing) {
    if (!existing.picture && primaryPicture) existing.picture = primaryPicture;
    return artists;
  }
  return [{ deezerId: primaryId, name: primaryName, picture: primaryPicture }, ...artists];
}
