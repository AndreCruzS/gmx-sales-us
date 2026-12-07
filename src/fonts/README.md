# The app's three typefaces, kept here

`src/app/layout.tsx` loads them with `next/font/local`. They used to be fetched
from Google Fonts at every build (`next/font/google`), and a build failed
whenever that fetch did; with the files here a build needs no network for them.

| File | Face | From |
|---|---|---|
| `anybody-latin-wdth-normal.woff2` | Anybody, variable: weight 100–900, width 50%–150% | `@fontsource-variable/anybody` 5.3.1 |
| `ibm-plex-sans-latin-{400,500,600,700}-normal.woff2` | IBM Plex Sans | `@fontsource/ibm-plex-sans` 5.3.1 |
| `ibm-plex-mono-latin-{400,500,600,700}-normal.woff2` | IBM Plex Mono | `@fontsource/ibm-plex-mono` 5.3.2 |

The Latin subset only, as the pages preloaded before. All three are under the
SIL Open Font License; each package's licence is beside the files.

To take a newer cut: `npm pack <package>@<version>`, copy the same file names
out of its `files/` folder, and change the versions above.
