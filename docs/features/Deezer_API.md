# Deezer API Documentation

This document describes the public Deezer API that can be integrated into the music‑lab project for AI‑driven features (e.g., recommendation, search, playlist generation, etc.).

## Overview
The Deezer API provides access to music metadata (tracks, albums, artists, playlists, users, etc.) and limited user‑specific data. It is a RESTful JSON API that works without requiring OAuth2 for most public endpoints; a simple API token (access token) obtained after login is required for all requests.

**Base URL**: `https://api.deezer.com/`

## Authentication
The Deezer API uses a **simple API token** (access token) that must be sent as a query parameter `access_token=YOUR_TOKEN` on every request.

1. **Login** – The user logs in via the Deezer website (or via the `/login` endpoint). After successful login the client receives an `access_token` (often stored in a cookie or returned as JSON).  
2. **Token usage** – Append the token to the URL, e.g.:

```
https://api.deezer.com/user/me?access_token=abc123def456
```

> **Note** – The token has a limited lifetime (usually 24 h) and may be refreshed by re‑authenticating. The API does not support token refresh without re‑login.

## Rate Limits
- **Simple API**: 10 requests per second, 1000 requests per day per token (subject to change).  
- Exceeding limits returns HTTP 429 (Too Many Requests). Implement exponential back‑off and respect the `Retry-After` header when present.

## Data Formats
All responses are JSON objects. The typical structure contains:

```json
{
  "data": [ ... ],   // array of resources (track, artist, album, etc.)
  "total": 123,      // total number of items matching the request
  "page": 1,
  "page_size": 25,
  "next": "https://api.deezer.com/...", // pagination link (if more pages)
  "previous": "https://api.deezer.com/...", // pagination link (if previous page)
  "error": null      // error object if request failed
}
```

### Common response fields (track example)

| Field | Description |
|-------|-------------|
| `id` | Unique Deezer identifier |
| `title` | Track title |
| `track_version` | Version of the track (e.g., radio edit) |
| `duration` | Length in seconds |
| `preview`: `link` | 30‑second MP3 preview URL (public) |
| `rank` | Current Deezer rank (popularity) |
| `artist`: `{ "id", "name", "picture", "picture_small", "picture_medium", "picture_big" }` |
| `album`: `{ "id", "title", "release_date", "duration", "track_count", "picture", ... }` |
| `genre`: `{ "id", "name" }` |
| `country`: `{ "code", "name" }` |
| `link` | Direct URL to the track page on Deezer.com |

## Main Endpoints

| HTTP Method | Endpoint | Description | Example |
|-------------|----------|-------------|---------|
| `GET` | `/user/me` | Get the currently authenticated user profile. | `https://api.deezer.com/user/me?access_token=TOKEN` |
| `GET` | `/user/{id}` | Get a user by Deezer ID. | `/user/12345` |
| `GET` | `/track/{id}` | Get detailed info for a track. | `/track/67890` |
| `GET` | `/album/{id}` | Get album information. | `/album/54321` |
| `GET` | `/artist/{id}` | Get artist information. | `/artist/1122` |
| `GET` | `/playlist/{id}` | Get playlist details (songs, description, etc.). | `/playlist/9876` |
| `GET` | `/playlist/search?q=...` | Search playlists by query string. | `/playlist/search?q=rock` |
| `GET` | `/search?q=...` | General search (tracks, albums, artists, playlists). | `/search?q=beatles` |
| `GET` | `/genre` | List all music genres. | `/genre` |
| `GET` | `/country` | List all countries (for regional charts). | `/country` |
| `GET` | `/radio` | Get radio stations (based on genre, country, etc.). | `/radio?country=FR&genre=rock` |
| `GET` | `/list/genre/{id}` | Get tracks grouped by a genre. | `/list/genre/5` |
| `GET` | `/list/artist/{id}` | Get tracks grouped by an artist. | `/list/artist/1122` |
| `GET` | `/list/album/{id}` | Get tracks grouped by an album. | `/list/album/54321` |
| `GET` | `/list/track` | Get a paginated list of tracks (filterable). | `/list/track?index=0&limit=25` |
| `GET` | `/list/artist/{id}/top` | Get the top tracks of an artist. | `/list/artist/1122/top` |
| `GET` | `/list/artist/{id}/similar` | Get artists similar to the given artist. | `/list/artist/1122/similar` |
| `GET` | `/list/artist/{id}/fans` | Get fans of the artist. | `/list/artist/1122/fans` |
| `GET` | `/list/artist/{id}/listeners` | Get listener count / recent listeners. | `/list/artist/1122/listeners` |
| `GET` | `/list/artist/{id}/albums` | Get albums released by the artist. | `/list/artist/1122/albums` |
| `GET` | `/list/artist/{id}/tracks` | Get tracks released by the artist. | `/list/artist/1122/tracks` |

### Search Endpoint Details
- **Query parameter**: `q` (required) – free‑text search term.  
- **Optional filters**: `type` (`track`, `album`, `artist`, `playlist`), `country`, `genre`, `year`, `duration`, `rank`.  
- **Pagination**: `index` (page offset) and `limit` (page size, max 25).  

**Example**:

```
GET https://api.deezer.com/search?q=pop%202024&type=track&country=US&index=0&limit=10&access_token=TOKEN
```

### Playlist Endpoint Details
- **Create** – Not publicly exposed in the simple API; only read‑only operations are available without a paid developer account.  
- **Subscribe** – Users can subscribe to a playlist to receive updates via webhooks (not part of the simple API).

## Error Handling
| HTTP Status | Meaning | Typical JSON error body |
|-------------|---------|------------------------|
| `401` | Unauthorized – missing or invalid `access_token`. | `{ "error": { "message": "Invalid token", "code": 401 } }` |
| `404` | Resource not found (e.g., unknown track ID). | `{ "error": { "message": "Track not found", "code": 404 } }` |
| `429` | Too many requests – rate limit exceeded. | `{ "error": { "message": "Rate limit exceeded", "code": 429 } }` |
| `500` | Internal server error – retry after back‑off. | `{ "error": { "message": "Internal error", "code": 500 } }` |

All responses are JSON; always parse `error` object before using `data`.

## Example Integration (Vue 3 + TypeScript)

```ts
import axios from 'axios';

// Store token (e.g., from login store)
const token = localStorage.getItem('deezer_token');

const api = axios.create({
  baseURL: 'https://api.deezer.com',
  params: { access_token: token },
});

/**
 * Fetch current user profile
 */
export const fetchCurrentUser = async () => {
  const { data } = await api.get('/user/me');
  return data.data; // user object
};

/**
 * Search tracks by keyword
 */
export const searchTracks = async (query: string, page = 0, limit = 10) => {
  const { data } = await api.get('/search', {
    params: { q: query, index: page, limit, type: 'track' },
  });
  return data.data; // array of tracks
};

/**
 * Get track details (including preview URL)
 */
export const getTrack = async (trackId: number) => {
  const { data } = await api.get(`/track/${trackId}`);
  return data.data;
};

/**
 * Get artist top tracks
 */
export const getArtistTop = async (artistId: number) => {
  const { data } = await api.get(`/list/artist/${artistId}/top`);
  return data.data;
};
```

**Usage in a Vue component**:

```vue
<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { searchTracks, getTrack } from '@/services/deezer';

const tracks = ref<Array<any>>([]);
const loading = ref(false);
const query = ref('');

const loadResults = async () => {
  loading.value = true;
  try {
    const result = await searchTracks(query.value, 0, 10);
    tracks.value = result;
  } catch (e) {
    console.error('Deezer search error', e);
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  loadResults();
});
</script>

<template>
  <div>
    <input v-model="query" placeholder="Search tracks…" @keyup="loadResults" />
    <loading v-if="loading"></loading>
    <ul v-if="tracks.length">
      <li v-for="t in tracks" :key="t.id">
        {{ t.title }} – {{ t.artist.name }}
        <audio :src="t.preview" controls></audio>
      </li>
    </ul>
  </div>
</template>
```

## Example Integration (NestJS)

```ts
import { HttpService } from '@nestjs/axios';
import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class DeezerService {
  constructor(private readonly http: HttpService) {}

  private getBaseUrl() {
    return 'https://api.deezer.com';
  }

  private getHeaders() {
    const token = process.env.DEEZER_TOKEN; // set in .env
    return { 'access_token': token };
  }

  async getCurrentUser() {
    const url = `${this.getBaseUrl()}/user/me`;
    const response = await firstValueFrom(
      this.http.get(url, { headers: this.getHeaders() })
    );
    if (response.status >= 400) {
      throw new HttpException(
        `Deezer error ${response.status}: ${JSON.stringify(response.data)}`,
        HttpStatus.BAD_GATEWAY,
      );
    }
    return response.data.data; // user object
  }

  async searchTracks(query: string, index = 0, limit = 10) {
    const url = `${this.getBaseUrl()}/search`;
    const response = await firstValueFrom(
      this.http.get(url, {
        params: { q: query, index, limit, type: 'track' },
        headers: this.getHeaders(),
      })
    );
    if (response.status >= 400) {
      throw new HttpException(
        `Deezer error ${response.status}: ${JSON.stringify(response.data)}`,
        HttpStatus.BAD_GATEWAY,
      );
    }
    return response.data.data; // array of tracks
  }

  async getTrack(trackId: number) {
    const url = `${this.getBaseUrl()}/track/${trackId}`;
    const response = await firstValueFrom(
      this.http.get(url, { headers: this.getHeaders() })
    );
    if (response.status >= 400) {
      throw new HttpException(
        `Deezer error ${response.status}: ${JSON.stringify(response.data)}`,
        HttpStatus.BAD_GATEWAY,
      );
    }
    return response.data.data;
  }

  // Add more methods as needed...
}
```

**Controller example**:

```ts
@Get('user')
async getMe() {
  const user = await this.deezerService.getCurrentUser();
  return user;
}

@Get('search')
async search(@Query('q') query: string, @Query('limit') limit = 10) {
  const tracks = await this.deezerService.searchTracks(query, 0, limit);
  return tracks;
}
```

## Known Limitations (Simple API)

| Limitation | Impact |
|------------|--------|
| No write‑access (create, modify, delete playlists, tracks, etc.) | Only read‑only features can be implemented. |
| No real‑time updates (no webhooks) | Changes must be polled or triggered manually. |
| Rate limits are modest (1000 requests/day) | Heavy usage may require a paid Deezer developer account. |
| No support for explicit user‑generated content (e.g., uploading tracks) | Only public data is accessible. |

## Migration Path (if needed)

If the project later requires full CRUD capabilities, consider moving to the **Deezer Pro API** (OAuth2, scopes, higher rate limits) – the integration pattern (Axios/HttpService) stays the same; only authentication changes.

---

*Document version*: 1.0 (2026‑12‑22)  
*Maintainer*: Open‑Code team (frontend‑AI integration).  

--- 

*End of documentation.*