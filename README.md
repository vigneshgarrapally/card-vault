# Tijori

An offline, encrypted Android app that keeps a family's credit cards, debit cards, bank accounts and gift cards in one place, grouped by bank.

No server, no account, no cloud. Release builds don't even ask for the internet permission. Everything stays in an encrypted database on the phone, and the only way data leaves it is an encrypted backup file that you export yourself.

## What it does

- **Wallet by bank:** every card and account under its bank, with search, person chips (Self, Brother, Mother, …) and filters by bank, type and network.
- **Cards:** credit and debit, add-on cards linked to their primary, network detected from the number, NFC tap to fill the number and expiry from a contactless card.
- **Accounts:** account number, IFSC, UPI ID, branch, nominee, customer ID; "Copy all" for sharing details.
- **Gift cards:** grouped by brand, balance and expiry, built-in brand list.
- **Bills:** due-date reminders until you mark a bill paid, an Overview of this month's bills, a payment history grid per card.
- **Security:**
  - Master password plus a recovery key; optional fingerprint unlock.
  - Auto-lock when you leave the app.
  - Screenshots and the recents preview are blocked.
  - Revealed numbers hide after 25 s, and copied values are cleared after 45 s.
  - CVVs and other secrets need a fresh fingerprint or password check every time.
- **Backups:** encrypted local copies after every change (last 7 kept) and a manual export to any folder. Restore lets you Replace or Merge.

Built for Indian banks: 21 built-in banks, IFSC and UPI fields, amounts in rupees.

## Install

Download the APK from [Releases](../../releases) and check its SHA-256 against the one in the release notes:

```bash
shasum -a 256 Tijori-*.apk
```

Then open it on the phone and allow installing from that source. Android only. There is no Play Store listing.

**Before you trust it with real data:**

- Write down the recovery key when you create the vault. Without the master password or the recovery key, the data cannot be recovered by anyone.
- Export a backup to somewhere off the phone, and repeat after big changes.

This app has **not** had an independent security audit. See [SECURITY.md](SECURITY.md) for how the encryption works and how to report a problem.

## Documentation

- [docs/decisions.md](docs/decisions.md): every non-obvious design and security choice, and why.
- [CLAUDE.md](CLAUDE.md): the full spec (scope, stack, security design, data model, quality gates). The project is built with Claude Code, which reads it automatically.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to build, test and send changes.

## Set up a machine

- Node 22+ and npm.
- JDK 17 (e.g. `brew install --cask zulu@17`) and the Android SDK (Android Studio's default `~/Library/Android/sdk`). In `~/.zshrc`: `JAVA_HOME`, `ANDROID_HOME`, and `platform-tools` on `PATH`. Gradle fetches the NDK, CMake and build tools on the first build.
- An Android phone with USB debugging on (developed on a Samsung Galaxy S25 Ultra, Android 17).

```bash
npm install
```

## Everyday commands

```bash
npm run check
```

Type-check, lint (`--max-warnings=0`), Jest with coverage gates (80% overall, 95% for `src/crypto/` and `src/backup/`), and `knip`. Husky runs it before every commit; a task isn't done until it passes.

```bash
npm run android
```

Dev build on a connected phone (Expo Go doesn't work: SQLCipher, quick-crypto and NFC are native). It installs as a separate app, **Tijori Dev** (`com.vigneshg.cardvault.dev`), with its own empty vault, beside the real Tijori. Try new features there with fake cards; the real vault is never touched.

## Release build on the phone

### Signing key (once per machine)

Release builds are signed with your own key and refuse to build without it. Updates only install over the app if they're signed with the same key, so **keep the key file and its password safe** (e.g. in your password manager, plus a copy off this Mac). If the key is lost: export a backup, uninstall, install a build signed with a new key, restore.

```bash
mkdir -p ~/.android-keys && keytool -genkeypair -v -keystore ~/.android-keys/cardvault-release.jks -alias cardvault -keyalg RSA -keysize 4096 -validity 10000
```

Then add to `~/.gradle/gradle.properties` (outside the repo, never committed):

```properties
CARDVAULT_STORE_FILE=/Users/<you>/.android-keys/cardvault-release.jks
CARDVAULT_STORE_PASSWORD=<the password you chose>
CARDVAULT_KEY_ALIAS=cardvault
CARDVAULT_KEY_PASSWORD=<the same password>
```

### Build and install

`android/` is generated (git-ignored). After adding a native package, or on a fresh clone:

```bash
npx expo prebuild --platform android --no-install
```

(If it fails with ENOTEMPTY, run it again.) Then:

```bash
cd android && ./gradlew assembleRelease
```

```bash
adb install --user 0 -r android/app/build/outputs/apk/release/app-release.apk
```

- `--user 0` matters on Samsung: without it the app also lands in the Dual Messenger profile as a second, empty "Tijori".
- `-r` keeps the vault's data. Uninstalling deletes the vault; export a backup first.
- Before installing an update over real data: export a backup first.
- Check the release has no INTERNET permission: `aapt dump permissions android/app/build/outputs/apk/release/app-release.apk`.

## Testing on the device

Screenshots are blocked (FLAG_SECURE), so device checks read the screen through `adb shell uiautomator dump`. Use fake cards only (e.g. `4111 1111 1111 1111`). A test vault's password can live in `test-utils/device-test.env` (git-ignored; create your own, never commit it).

## Layout

```
src/app/        routes (Expo Router): setup, unlock, (vault)/…, restore
src/crypto/     scrypt, AES-256-GCM, key wrapping, recovery key
src/backup/     .tijori format, export/import of tables, local copies, auto-backup
src/db/         SQLCipher open + numbered migrations
src/data/       repositories, validation, wallet grouping, settings (prefs)
src/vault/      session (lock state, data key), unlock, fingerprint, auto-lock
src/reminders/  bill/expiry planning and local notifications
src/forms/ src/ui/ src/wallet/ src/settings/   components
__tests__/      Jest tests (never under src/app)
test-utils/     node:sqlite test DB, fixtures, file-system mock
plugins/        config plugin: strip INTERNET from release
```

## License

[GPL-3.0](LICENSE). Bank and brand logos in `assets/banks/` and `assets/brands/` are trademarks of their owners. They are used only to identify each bank or brand, and are not covered by the license.
