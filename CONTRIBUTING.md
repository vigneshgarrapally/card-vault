# Contributing

Issues and pull requests are welcome. For a new feature, please open an issue first. The app deliberately stays small and offline (see the scope in [CLAUDE.md](CLAUDE.md)).

## Build and test

Setup, dev and release builds are in the [README](README.md).

```bash
npm install
npm run check
```

`npm run check` runs the type check, lint, Jest with coverage, and `knip`. It must pass before a pull request is merged. CI runs it on every push and pull request.

## Rules

- **Tests first** for crypto, backup, validation and data code. Coverage gates: 80% overall, 95% for `src/crypto/` and `src/backup/`.
- **No own crypto primitives.** Use `react-native-quick-crypto` and SQLCipher.
- **Never log or snapshot secret values.** Use fake test data only, e.g. `4111 1111 1111 1111`. Never paste real card or account details into issues, tests or screenshots.
- **No network.** Release builds must keep having no `INTERNET` permission.
- **New dependencies:** say why in the pull request, and check the package is maintained.
- **Schema changes:**
  - Add a numbered migration in `src/db/migrate.ts`; never edit an old one.
  - Include new tables in backups, with a round-trip test.
- No `any`, no `@ts-ignore`, no disabled lint rules, no skipped tests.
- Record any non-obvious choice in [docs/decisions.md](docs/decisions.md).

By contributing you agree that your work is licensed under [GPL-3.0](LICENSE).
