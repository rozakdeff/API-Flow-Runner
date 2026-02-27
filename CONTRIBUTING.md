# Contributing Guide

Thanks for contributing to API Flow Runner.

## Development Setup

1. Fork and clone the repository.
2. Install dependencies:

```bash
npm install
```

3. Start dev server:

```bash
npm run dev
```

4. Run tests:

```bash
npm test
```

5. Build before opening PR:

```bash
npm run build
```

## Branch & Commit

- Create a focused branch per change.
- Keep PR scope small and reviewable.
- Use clear commit messages. Recommended style:
  - `feat: ...`
  - `fix: ...`
  - `docs: ...`
  - `refactor: ...`
  - `test: ...`

## Pull Request Checklist

- [ ] Change is scoped and intentional.
- [ ] Tests updated/added if needed.
- [ ] `npm test` passes.
- [ ] `npm run build` passes.
- [ ] README/docs updated when behavior changes.

## Coding Notes

- Keep UI labels and messaging consistent.
- Prefer small, reusable utility functions for parser/import logic.
- Preserve backward compatibility for saved localStorage data when possible.

## Reporting Issues

Please include:

- Steps to reproduce
- Expected vs actual behavior
- Browser + OS
- Screenshots / sample OpenAPI spec if relevant
