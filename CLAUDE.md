# Tijori (repo: card-vault) — build spec (MVP)

**Picking this up?** Read `docs/todo.md` first if you have it (the maintainer's local status notes, not in the repo), then [docs/decisions.md](docs/decisions.md). Setup and build steps are in [README.md](README.md).

An offline, encrypted Android app that keeps every family card and bank account in one place, grouped by bank. Built with Expo (React Native) and TypeScript. One user per phone. No server, no account, no network.

**Design source of truth:** the "MVP · build this" page of the design canvas "Tijori – App Design" (claude.ai, owner only). **That page sets the scope** (decided 12 Dec 2026): match its layout, copy and flows. Build a screen only once its design is final (see "Needs design first" below). The "Full design (roadmap)" page is **not** in scope — do not build anything from it.

---

## 1. Scope

### In the MVP
- Create vault: master password (+ confirm), optional fingerprint, recovery key shown once.
- Unlock: master password, fingerprint, or recovery key (via Restore).
- Wallet: one list grouped by bank; search (bank, card name, nickname, last 4); person filter chips; bill-due banner for the nearest credit card due in ≤ 7 days.
- Banks: name, customer ID (secret), helpline (tap to call). Picked from a built-in list of 20 Indian banks (names only, no helplines) or created inline from the card/account forms.
- Cards (credit and debit, one form; the type is picked in the wallet's Add sheet): number, bank, card name, network and variant (network picked from the number, changeable), expiry, name on card, nickname, owner, optional CVV, notes. Credit only: statement day, due day, credit limit, reminder days; primary or add-on (an add-on links to a primary credit card at the same bank and uses its bill, limit and reminder; the primary card page lists its add-ons). Debit only: linked account. Archive, and restore from Settings → Archived.
- NFC tap to fill (Add card): reads number, expiry and name (if the card gives it) from a contactless card. Read-only.
- Accounts: bank, type, account number (secret), IFSC, UPI ID, branch, nominee, owner, notes (secret). Archive, and restore from Settings → Archived.
- People: Self (fixed) + user-added relations, edited in Settings.
- Card detail: reveal number for 25 s, copy number / expiry / name, "Copy all" (includes a saved CVV, after a fresh check; owner decided 13 Dec), CVV behind fingerprint, copied values cleared after 45 s. Account detail: "Copy all" after a fresh check.
- Reminders (local notifications): credit card bill due, card expiry (30 days before).
- Security settings: fingerprint on/off, lock after leaving (instant / 30 s / 1 min / 5 min, default 1 min), hide from screenshots and recents (default on), change master password, show recovery key.
- Backups: automatic encrypted copy on the phone after every change (keep last 7); manual "Export encrypted backup" to any folder; Restore with preview and replace/merge.
- Loans (design 7b, 8b): sit under their bank like cards and accounts. Lender, type, account number (secret), amount, rate, EMI and EMI day, tenure, which account pays it, owner, notes. Reminder 2 days before each EMI. Archive. No balance-owed ledger.
- Gift cards (design 12, 12b, 12c): own list, not tied to a bank; typed in by hand. Brand, number, optional PIN (secret, fingerprint to show), balance, original value, expiry, owner, notes. Update balance; "Mark used up" moves it to Archived. Total balance on top; banner for anything expiring within 30 days. Reminders 30 and 7 days before expiry.
- Bill paid (design 5, 6): per-card "Track bill payments" switch on the credit card form; when on, the card shows a Paid button and marking it stops that month's bill reminders.
- Add menu (4b): Credit card, Debit card, Bank account, Gift card (Loan when loans come off hold).

### Needs design first (in scope, do not build until the design is final)
- **To do tab** (4c, 4k): on hold (12 Dec): the owner is deciding whether it belongs in the app. Don't build it or link to it.
- **Loans** (7b, 8b): on hold (12 Dec), not in the current batch.
- **Profile** (9, replaces Settings): grouped by feature (see docs/todo.md "Decided 12 Dec"), with Appearance Dark / Light / System. **Light theme is in scope** (palette: design row "Light theme").
- **Bottom tab bar**: Banks · Gift cards · + · Profile for now (To do on hold).
- The open design gaps listed in [docs/todo.md](docs/todo.md).

### Not in the MVP (do not build, do not stub, do not add placeholders)
Everything on the design's "Full design (roadmap)" page, including: This month, rules/caps, "Which card?", spend logging, gift card scan/barcode and spend tracking, loan balance owed (ledger), camera scan, keep-or-close, requests, reward points, Drive auto-backup, Gmail, widgets, iOS.

If something seems necessary but is out of scope, stop and ask.

---

## 2. Stack

| Concern | Choice |
|---|---|
| App | **Expo SDK 58** (React Native 0.88), TypeScript `strict`, Expo Router, **dev builds only** (not Expo Go). Pin the SDK and native package versions once M1 works. |
| Database | `expo-sqlite` with **SQLCipher** enabled (`useSQLCipher` in its config plugin) |
| KDF | **scrypt** (N=2¹⁷, r=8, p=1, 32-byte output) via `react-native-quick-crypto` |
| Backup encryption | AES-256-GCM via `react-native-quick-crypto` |
| Keys in Keystore | `expo-secure-store` (`requireAuthentication` for the fingerprint copy of the data key) |
| Biometrics | `expo-secure-store` fingerprint-bound key (see `docs/decisions.md`) |
| NFC | `react-native-nfc-manager` (IsoDep, EMV read only) |
| Screenshots | `expo-screen-capture` (FLAG_SECURE) |
| Clipboard | `expo-clipboard` |
| Notifications | `expo-notifications` (local only) |
| Files | `expo-document-picker`, `expo-file-system` (Storage Access Framework for export) |
| Validation | `zod` |
| State | React state + a small store (Zustand) for session/lock state |
| Tests | Jest + `jest-expo`, React Native Testing Library; Maestro for device flows |

No other dependencies without stating why and checking the package is maintained.

---

## 3. Security design

### Keys
- **DEK** (data key): random 256-bit, generated at vault creation. Used as the SQLCipher key. Never stored in plain form.
- **Password wrap:** `KEK_pw = scrypt(master password, salt_pw)`; store `wrap(DEK, KEK_pw)` with AES-256-GCM.
- **Recovery wrap:** recovery key = 6 groups of 4 chars from a 32-char alphabet (≈120 bits) from a CSPRNG; `KEK_rk = scrypt(recovery key, salt_rk)`; store `wrap(DEK, KEK_rk)`.
- Wrapped keys, salts and KDF params live in a small unencrypted `vault.json` in app-private storage (no secrets in it).
- **Fingerprint unlock:** a copy of the DEK in `expo-secure-store` with `requireAuthentication: true`. Turning fingerprint off deletes it. New fingerprints enrolled on the phone invalidate it; fall back to password.
- **Secret fields** (CVV, card notes, account number, customer ID, account notes) live in the encrypted database like everything else. Showing or copying one requires a **fresh** check every time, even while unlocked: the system fingerprint prompt (`expo-local-authentication`), or the master password if fingerprint is off. No separate per-field key in the MVP (planned for v1.1).
- Change master password = re-wrap the DEK only. Data is not re-encrypted.

### Behaviour rules
- Lock on leaving the app after the chosen delay; always lock on app kill. Locking clears the DEK and any revealed values from memory/state.
- FLAG_SECURE on by default (blocks screenshots and blanks the recents preview).
- Revealed number auto-hides after 25 s; copied values cleared after 45 s (only if the clipboard still holds our value).
- Notifications show card nickname/name and owner only — never numbers or amounts. Tapping one opens Unlock.
- **Never log** card numbers, CVVs, account numbers, passwords, keys or note contents — not in console, crash output or test snapshots.
- Release builds declare no `INTERNET` permission (`android.blockedPermissions`).
- Five wrong passwords → 30 s delay, doubling each further failure (stored in `vault.json`).

---

## 4. Data model (SQLCipher)

All tables: `id TEXT PRIMARY KEY` (UUID v4), `created_at`, `updated_at` (ISO), `archived_at` (nullable) where it applies. Schema versioned in `meta(schema_version)` with numbered migrations; take a local backup before every migration.

- **people**: `name`, `is_self` (exactly one), `sort_order`
- **banks**: `name`, `short_code`, `color`, `customer_id` (secret), `helpline`
- **accounts**: `bank_id`, `person_id`, `type` (savings|salary|current|joint), `number` (secret), `last4`, `ifsc`, `upi_id`, `branch`, `nominee`, `notes` (secret)
- **cards**: `bank_id`, `person_id`, `kind` (credit|debit), `name`, `nickname`, `number`, `last4`, `network` (picked; defaults to the one derived from the IIN), `variant` (nullable, e.g. Signature), `expiry_month`, `expiry_year`, `name_on_card`, `cvv` (secret; null = not saved), `notes` (secret); credit: `statement_day`, `due_day`, `credit_limit_paise`, `remind_days_before`, `primary_card_id` (null = primary; set = add-on of that card); debit: `linked_account_id`
- **loans**: `bank_id`, `person_id`, `lender`, `type`, `number` (secret), `last4`, `amount_paise`, `rate_bp` (basis points), `emi_paise`, `emi_day`, `tenure_months`, `start_date`, `paying_account_id`, `notes` (secret)
- **gift_cards**: `person_id`, `brand`, `number`, `pin` (secret; null = not saved), `balance_paise`, `value_paise`, `expiry_date`, `notes`, `used_up_at`
- cards (credit) add `track_bill_paid` and `bill_paid_for` (the due date last marked paid)
- **settings**: key/value (lock delay, fingerprint, screenshot block, reminder toggles, last export date)

Validation (zod): Luhn check on card numbers; expiry MM/YY not in the past on create; days 1–31; IFSC pattern `^[A-Z]{4}0[A-Z0-9]{6}$`. Money stored as integer paise.

Deleting a person or bank that is still in use is blocked with a clear message.

---

## 5. Backups

**File format `.tijori`:** a JSON header (`format`, `version`, `created_at`, scrypt params, salts, `wrap(BK, KEK_pw)`, `wrap(BK, KEK_rk)`) followed by AES-256-GCM ciphertext of a JSON export of all tables, encrypted under a fresh random backup key **BK**. The header carries no secrets. Opening needs the master password **or** the recovery key.

- **Local copies:** written after each change (debounced 10 s) to app-private storage; keep the last 7.
- **Export:** user picks a folder via SAF; file name `Tijori_YYYY-MM-DD.tijori`. Store the date; Settings warns when the last export is older than 30 days.
- **Restore:** pick file (or a local copy) → enter password or recovery key → decrypt and validate → show counts (banks, cards, accounts) → Replace or Merge (merge by `id`, newer `updated_at` wins) → take a local backup of the current state first → apply in one transaction.
- **Round-trip must be exact:** export → wipe → restore reproduces every row and field.

---

## 6. Screens and routes

| # | Screen (canvas) | Route |
|---|---|---|
| 1 | Create vault | `/setup` |
| 2 | Recovery key | `/setup/recovery` |
| 3 | Unlock | `/unlock` |
| 4 | Wallet (home) | `/` |
| 5 | Card | `/card/[id]` |
| 6 | Add / edit card | `/card/edit?id=` |
| 7 | Account | `/account/[id]` |
| 8 | Add / edit account | `/account/edit?id=` |
| 9 | Settings | `/settings` |
| 10 | Restore | `/restore` |
| 7b / 8b | Loan / add-edit loan | `/loan/[id]`, `/loan/edit?id=` |
| 12 / 12b / 12c | Gift cards / gift card / add-edit | `/gifts`, `/gift/[id]`, `/gift/edit?id=` |

Look: dark graphite (`#0E1012` background, `#181B1E` surfaces), one lime accent `#D4F27A`, Inter for text, Space Grotesk for headings, JetBrains Mono for numbers. Touch targets ≥ 44 px. Every interactive element has an accessibility label.

---

## 7. Quality gates

- `tsconfig`: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`.
- ESLint (`typescript-eslint` strict, `react-hooks`), Prettier, `knip` for dead code.
- `npm run check` = `tsc --noEmit && eslint . && jest --coverage && knip`. Must pass before any task is called done.
- Coverage thresholds: 80% overall, **95% for `src/crypto/` and `src/backup/`**.
- Husky pre-commit runs `npm run check`; GitHub Actions runs it on every push.

### Rules for Claude Code
1. Write the failing test first for crypto, backup, validation and data code; then the implementation.
2. Never finish a task without running `npm run check` and showing the result.
3. No `any`, no `@ts-ignore`, no disabled lint rules, no skipped tests.
4. Never write your own crypto primitives.
5. Never log or snapshot secret values; use fake test data (e.g. `4111 1111 1111 1111`).
6. Keep files small, one responsibility each. Business logic lives outside components.
7. Stay inside section 1's scope. Ask before adding a dependency or a feature.
8. Record non-obvious decisions in `docs/decisions.md`.
9. **Design and code change together.** A screen is designed in the canvas ("Tijori – App Design", MVP page) before it is built. If building changes a screen's layout, copy or flow, update its artboard in the same task; a task that changes UI isn't done until the canvas matches. Before each milestone, compare the canvas with the code and fix any drift. Never edit an artboard the user is reworking without asking.

### Required tests (minimum)
- Encrypt → decrypt returns the original; wrong password fails cleanly; tampered ciphertext is rejected.
- Recovery key opens the vault and a backup when the password is not used.
- Changing the master password keeps all data readable.
- Backup export → wipe → restore round-trips every field; merge keeps the newer record.
- Luhn, expiry, IFSC validation.
- Migration from schema N-1 keeps data.
- Reminder scheduling: correct date for due day minus N, month-end edge cases (31st in a 30-day month, February).

---

## 8. Milestones

Each milestone ends with a release APK installed on a real phone (`npx expo run:android --variant release`).

**M1 — Vault core (weekend 1)**
First hour: confirm `react-native-quick-crypto` AES-256-GCM and scrypt work in a **release** build (SDK 58 turns on R8 by default, which can strip native bindings; add keep rules if needed), and that `expo-sqlite` opens a SQLCipher database. Record findings in `docs/decisions.md`. Then: key wrapping; Create vault, Recovery key, Unlock (password + fingerprint); auto-lock; FLAG_SECURE; failed-attempt delay.
*Done when:* kill the app → reopen asks to unlock; wrong password fails; recovery key unlocks; screenshots are black; the release APK behaves the same as the dev build.

**M2 — Wallet (weekend 2)**
People, banks, accounts, cards CRUD; Wallet grouped by bank with search and person filter; card and account detail; reveal/copy/clear; CVV and secret fields behind a fresh fingerprint (or password) check; archive.
*Done when:* add 3 banks, 5 cards, 2 accounts on device; every copy clears after 45 s; CVV always prompts.

**M3 — Safety net (weekend 3)**
Local backups; export; restore (replace/merge, preview, pre-restore snapshot); reminders; Settings complete; change master password.
*Done when:* export on phone A, install on phone B, restore with the recovery key, every field matches. Only then put real data in.

**M4 — Design scope (after the design is final)**
Loans, gift cards, bill paid, 5-choice Add menu; then To do, Profile and the tab bar once designed. Every new table and field in backups (round-trip test), migrations from the M3 schema, reminders for EMIs and gift-card expiry.
*Done when:* the M3 "done when" passes again with loans and gift cards in the backup.

### Device test checklist (before family use)
- Airplane mode: everything works.
- Kill the app mid-save: no corruption; data intact on reopen.
- Low storage: export fails with a clear message, no partial file.
- New fingerprint enrolled on the phone: fingerprint unlock falls back to password.
- Reinstall the app: restore from an exported file works.
- Notifications show no numbers.
