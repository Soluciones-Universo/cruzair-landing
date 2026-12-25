# Cruzair landing

Public website prototype by Soluciones Universo. The interactive scenarios use demonstration data. Booking and analytics are disabled.

Use Node 24 and Chrome. Run `npm ci`, then `npm run dev` for local development. Run `npm run build && npm test` before publishing. The static output is `dist/`.

Only commit files suitable for public distribution. Vite copies everything in `public/` to the build. The summary download is disabled and missing portraits use silhouettes.

### Frontend architecture

[`src/main.jsx`](src/main.jsx) wires the browser entry point and dependencies. [`src/App.jsx`](src/App.jsx) composes the landing page and sets the chapter order. Each folder under [`src/features`](src/features) owns one part of the experience.

| Feature | Responsibility |
| --- | --- |
| `journey` | Navigation, history audio, team and page controls |
| `flight` | Route geometry, aircraft rendering and network explorer |
| `cargo` | Quotes, demo waybills and tracking |
| `operations` | Area explorer, document receipts and the independent daily report |
| `agroenergy` | Batch cost comparison and inventory example |

Use only the layers a feature needs. Keep dependencies pointing inward.

- **Domain** holds pure rules and scenario data. Keep React, Zustand, browser APIs and rendering libraries outside it.
- **Application** exposes actions through vanilla Zustand stores. Inject external dependencies as functions. For example, [the cargo store](src/features/cargo/application/cargo.js) accepts a `nextGuide` function. The entry point supplies a [demo generator](src/features/cargo/adapters/demoGuide.js) and tests supply a deterministic one.
- **Adapters** implement browser integrations such as Web Audio, smooth scrolling and WebGL. Keep expensive renderers lazy-loaded.
- **UI** uses React and Zustand's `useStore`. Keep transient interactions and DOM references local. Place feature-specific organisms and molecules beside their feature. [Shared UI](src/shared/ui) contains reusable atoms such as `Bar`, molecules such as `Tabs`, and the `Chapter` template. Pass chapter labels and content into the template.

### Styles

Keep component styles and responsive rules next to the JSX, for example `Hero.css` beside `Hero.jsx`. Put global typography, controls and panel defaults in [shared styles](src/shared/styles). Page layout belongs in [App.css](src/App.css). Map and scroll effects that span multiple chapters live in [flight UI](src/features/flight/ui).

Register each stylesheet once in [style.css](src/style.css). Selectors are global, so scope new rules to the component and preserve the import order. The chapter grid loads last to resolve layout rules shared with the animated flight.

### Tests

Run `npm run test:unit` for fast domain and store checks. Run `npm run build && npm test` for the full suite, including Playwright against the built page and server access checks.

The livery uses the [Cruzair wordmark](https://flycruzair.com/assets/cruzair-logo-520-Ck6CtySB.webp) and [tail emblem](https://flycruzair.com/assets/cruzair-logo-mark-BnnhSTK6.png) from the airline's site.
