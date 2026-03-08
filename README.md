# API Flow Runner

API Flow Runner is a single-page API testing automation app built with React + Vite.

It helps you build and execute **sequential API flows** (example: login -> get profile -> update data) with runtime context, per-step assertions, and no database required.

## Screenshots

### Light Mode

![API Flow Runner Light Mode](./light-mde.png)

### Dark Mode

![API Flow Runner Dark Mode](./dark-mode.png)

## Project Docs

- [Contributing Guide](./CONTRIBUTING.md)
- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [Security Policy](./SECURITY.md)
- [Support](./SUPPORT.md)
- [Changelog](./CHANGELOG.md)
- [License (MIT)](./LICENSE)

## Key Features

- Endpoint nav layout:
  - Left: endpoint navigation
  - Center: endpoint editor
  - Right: context and execution history
- Step-by-step API flow execution.
- Visual builders for:
  - Headers
  - Body
  - Assertions
  - Save Variables
- Runtime variable interpolation with `{{variableName}}`.
- Auto session capture from response (token/user fields).
- Auto Bearer injection for authenticated requests.
- Endpoint active/inactive toggle per step.
- Multi-select and multi drag-and-drop reordering (`Shift + click` + drag).
- Auto-scroll while dragging long endpoint lists.
- Global collapsible editor sections (shared across endpoints).
- Response tools:
  - Response field picker
  - Copy to clipboard (assertions, saved variables, headers, body)
- Project manager:
  - Create, rename, delete, switch project
  - Save per-project config in `localStorage`
  - Export/import project JSON
- Common endpoint templates:
  - Auth (login/register/refresh/profile/logout)
  - Health check
  - CRUD examples
- OpenAPI import:
  - `.json`, `.yaml`, `.yml`
  - Auto-generate steps from paths + methods
- Dev Proxy toggle for easier local CORS handling.
- Local base URL normalization for development:
  - `localhost:8000` -> `http://localhost:8000`
  - `127.0.0.1:9000` -> `http://127.0.0.1:9000`
  - `project-name.test` -> `https://project-name.test`
- Dark/Light mode switch.
- Basic automated tests for OpenAPI parser/importer.

## Installation

```bash
npm install
```

## Run

```bash
npm run dev
```

Open `http://localhost:5173`.

## Build

```bash
npm run build
npm run preview
```

## Test

```bash
npm test
```

## Quick Start

1. Set `Base URL`.
2. Set `Base Variables (JSON)`, for example:

```json
{
  "email": "user@mail.com",
  "password": "secret123"
}
```

3. Add a template endpoint from `Add Template Endpoint`, or create a custom step.
4. Run a step and check assertion result (`PASS` / `FAIL`).
5. Save response values into runtime context for next steps.
6. Reuse runtime values in headers/path/body (for example `{{token}}`, `{{userId}}`).

## Runtime Variables

Use variables in any input:

```text
{{token}}
{{userId}}
```

Save values from response into runtime context using source paths:

- `status`
- `body.token`
- `body.user.id`
- `headers.authorization`

## Auth Automation

When **Auto Bearer Auth** is enabled:

- App checks runtime vars: `authToken`, `token`, `accessToken`
- If request does not already define `Authorization`, app injects:

```text
Authorization: Bearer <token>
```

Manual `Authorization` header always takes priority.

## Assertions

Supported operators:

- `eq`, `neq`
- `exists`, `not_exists`
- `contains`
- `gt`, `gte`, `lt`, `lte`
- `match` (regex)

Common examples:

- `status eq 200`
- `body.user.id exists`
- `body.message contains success`

## OpenAPI Import

Use `Actions -> Import OpenAPI`.

Importer behavior:

- Reads OpenAPI/Swagger spec (`openapi` or `swagger` document).
- Uses server URL as default `Base URL`.
- Converts each path + method into one step.
- Creates default status assertion from the main response code.

## Data Storage

No backend is required for default usage.

Everything is stored in browser `localStorage`, including:

- Projects index and active project
- Base URL and variables
- Steps and runtime context
- Execution history
- UI toggles and theme

## Troubleshooting

### Response body contains Vite HTML (`/@vite/client`)

Request is hitting frontend dev server, not your API.

- Check `Base URL` host/port.
- Verify endpoint path.

### `Failed to fetch`

Usually related to CORS, HTTPS, DNS, certificate trust, or network policy.

- Enable `Use Dev Proxy` in development.
- Verify API is reachable from your browser environment.
- If using local HTTPS domains (`*.test`), ensure local certificates are trusted.
