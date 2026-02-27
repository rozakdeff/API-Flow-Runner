# API Flow Runner

API Flow Runner is a single-page API testing automation app built with React + Vite.

It helps you build and execute **sequential API flows** (example: login -> get profile -> update data) with runtime context, per-step assertions, and no database required.

![API Flow Runner Screenshot](./screenshot.png)

## Project Docs

- [Contributing Guide](./CONTRIBUTING.md)
- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [Security Policy](./SECURITY.md)
- [Support](./SUPPORT.md)
- [Changelog](./CHANGELOG.md)
- [License (MIT)](./LICENSE)

## Key Features

- Step-by-step API flow execution.
- Visual builders for:
  - Headers
  - Body
  - Assertions
  - Save Variables
- Runtime variable interpolation with `{{variableName}}`.
- Auto session capture from response (for token/user fields).
- Auto Bearer injection for authenticated requests.
- Drag-and-drop step reordering.
- Collapse/expand per step and side panels.
- Project manager:
  - Create, rename, delete, switch project
  - Save per-project config in `localStorage`
  - Export/import project JSON
- OpenAPI import:
  - `.json`, `.yaml`, `.yml`
  - Auto-generate steps from paths + methods
- Dev Proxy toggle for easier local CORS handling.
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

3. Create/login step (`POST /auth/login`) using `{{email}}` and `{{password}}`.
4. Run the step until `PASS`.
5. Add the next step (`Add New Step`).
6. Reuse runtime values in next requests (for example `{{token}}`).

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
- Creates default status assertion from main response code.

## Data Storage

No backend is required for default usage.

Everything is stored in browser `localStorage`, including:

- Projects index and active project
- Base URL and variables
- Steps and runtime context
- Execution history
- UI toggles

## Troubleshooting

### Response body contains Vite HTML (`/@vite/client`)

Request is hitting frontend dev server, not your API.

- Check `Base URL` host/port.
- Verify endpoint path.

### `Failed to fetch`

Usually related to CORS, HTTPS, DNS, or network policy.

- Enable `Use Dev Proxy` in development.
- Verify API is reachable from your browser environment.
