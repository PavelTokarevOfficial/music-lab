# Application shell and navigation

## Purpose

Provide the shared page layout and navigation between the main application pages.

## Current behavior

- The application mounts one shared root component.
- A persistent header links to Home and Music.
- Vue Router changes the page displayed below the header.
- Routes are lazy-loaded.

## Routes

| URL | Page | UI behavior |
| --- | --- | --- |
| `/` | Home | Uploads audio and runs MTG-Jamendo Genre analysis |
| `/music` | Music | Searches Deezer and manages artist/track favorites |
| `/music/artists` | Favorite artists | Lists favorite artists |
| `/music/tracks` | Favorite tracks | Lists favorite tracks |
| `/music/artists/:id` | Artist detail | Shows an artist and saved tracks from the media library |

Unknown routes use Vue Router's default behavior unless routing fallback logic
is added later.

## Frontend implementation

- App entry: `front/src/main.ts`
- App factory: `front/src/app/app.ts`
- Root component: `front/src/app/ui/App.vue`
- Router: `front/src/app/providers/router/index.ts`
- Header widget: `front/src/widgets/header/ui/Header.vue`
- Home page: `front/src/pages/home/ui/Home.vue`
- Music page: `front/src/pages/music/ui/Music.vue`
- About page: `front/src/pages/about/ui/About.vue`

The project follows Feature-Sliced-style directories (`app`, `pages`,
`widgets`) and public barrel exports where those exports already exist.

## Backend implementation

Not applicable. Navigation and page rendering are entirely frontend concerns.

## Validation

- Run `npm run build` in `front/`.
- Verify navigation to `/` in the browser.
- Verify that page navigation does not require a full reload.

## Out of scope

- Authentication and protected routes.
- 404 page.
- Browser history state beyond Vue Router's default behavior.
