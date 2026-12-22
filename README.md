# Crowd Management System

A responsive web application for monitoring crowd occupancy, footfall, visitor activity, and demographic trends across multiple sites. The dashboard displays crowd activity over time, while the Crowd Entries page allows users to review visitor entry and exit records.

## Live Demo

[Open the live demo](https://crowd-management-system-zeta.vercel.app). Sign in using valid account credentials.

## Features

- JWT sign-in, protected routes, and site selection.
- Footfall, average dwell time, and hourly occupancy and demographics charts.
- Date filters based on the selected site’s time zone and server-side pagination for visitor records.
- Live site occupancy and recent entry and exit alerts, with a connection status indicator and an unread count.
- Responsive layouts with loading, empty, and error states, plus Retry buttons for failed analytics panels.

## Tech Stack

- React, JavaScript, Vite, and Tailwind CSS for the frontend.
- React Router for navigation, Axios for API requests, and TanStack Query for fetching and caching data.
- Recharts for charts, Socket.IO Client for live updates, and Lucide React for icons.
- Vitest and React Testing Library for tests, ESLint for linting, and Vercel for hosting.

## Project Structure

| Path | Contents |
| --- | --- |
| `src/pages/` | Login, Overview, Crowd Entries, and the not-found page |
| `src/features/` | Dashboard analytics, visitor records, live updates, and development performance monitoring |
| `src/api/` | Shared Axios client and the sign-in and site-list requests |
| `src/context/` and `src/services/` | Session and site state, plus browser storage |
| `src/test/` | Automated tests |

## Getting Started

Use Node.js 20.19 or later in the 20.x series, or Node.js 22.12 or later in the 22.x series. Vercel uses Node.js 22.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

On macOS or Linux, use `cp .env.example .env.local` in place of `Copy-Item`.

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | HTTPS REST API origin without the `/api` suffix |
| `VITE_SOCKET_URL` | HTTPS Socket.IO server origin |
| `VITE_SOCKET_PATH` | Socket.IO path, normally `/socket.io/` |

Vite includes these settings in the browser bundle. Enter credentials in the sign-in form.

## Application Workflow

After sign-in, the app stores the JWT in the current tab’s `sessionStorage`. Axios sends it as a bearer token on protected requests. TanStack Query scopes cached data to the session, selected site, and filters. Logout clears the session, saved site, and private cache and closes the socket.

Overview loads its panels independently. Analytics requests have a 30-second timeout, and other API requests have a 12-second timeout. After five seconds, a panel shows that loading is taking longer. Retry keeps the selected site and date range.

Preview and production checks confirmed that staging events update the live occupancy card, alert list, and unread badge. The occupancy card uses the site-wide count returned by the backend.

## Testing

```sh
npm run lint
npm run test
```

All 82 automated tests passed. They cover authentication, site selection, analytics, pagination, loading states, and live event handling.

## Production Build

```sh
npm run build
npx vite preview
```

Vite writes the build to `dist/`. Lazy-loading the protected routes reduced the initial sign-in JavaScript bundle by approximately 19.5%.

## Deployment

Use Vercel’s Vite preset and set the three environment variables. Use `npm ci` to install dependencies, `npm run build` to build, and `dist/` as the output directory. The rewrite in `vercel.json` supports direct links and refreshes.


## High-Level Architecture

```mermaid
flowchart TD
    U[User] --> R[React dashboard]
    R --> S[Session and site context]
    R --> Q[TanStack Query cache]
    Q --> A[Axios REST client]
    S --> A
    A --> API[External analytics API]
    SOCKET[External Socket.IO server] --> L[Live event handler]
    L --> R
    Q --> R
    R --> C[Recharts visualizations and visitor table]
```

REST requests carry the session JWT, selected site and date filters. The dashboard caches analytics and visitor records, while the socket handles live occupancy and alerts independently. The backend and socket service are external dependencies, rather than services included in this frontend repository.


## Credential-free demonstration

For reviewers without an authorized staging account, [download the standalone synthetic preview](docs/index.html), then open the HTML file in a browser. Choose a fictional site and sample day to explore occupancy, footfall, dwell time, example alerts and visitor records. This separate preview uses generated sample data only, makes no API requests and does not bypass the protected application.

## Continuous integration

[![Frontend CI](https://github.com/dhanushpojjalu/crowd-management-system/actions/workflows/ci.yml/badge.svg)](https://github.com/dhanushpojjalu/crowd-management-system/actions/workflows/ci.yml)

The GitHub Actions workflow installs the locked dependencies, checks lint, runs Vitest and builds the frontend using non-production configuration. It does not require access to the staging API.


### Live synthetic preview

[Open the credential-free interactive preview](https://dhanushpojjalu.github.io/crowd-management-system/). The screenshot below shows the separate synthetic demo, not the protected production dashboard.

![Synthetic crowd dashboard showing fictional occupancy, footfall, sample alerts and entries](docs/crowd-preview-1797923530151.jpg)
