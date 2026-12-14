# Security

Tijori holds card numbers, CVVs and bank details, so security reports are very welcome.

**This app has not had an independent security audit.** It uses well-known libraries for every cryptographic step and writes no crypto of its own. Even so, read this page before you rely on it.

## Reporting a problem

Please report vulnerabilities privately through GitHub: the **Security** tab → **Report a vulnerability**. Don't open a public issue for them. Include the steps to reproduce, and say what an attacker would need (the unlocked phone, a backup file, physical access, and so on).

## How the data is protected

- **Database:** everything sits in one SQLCipher database (`expo-sqlite` with SQLCipher). The key is a random 256-bit **data key**, made when the vault is created.
- **Master password:** scrypt (N=2¹⁷, r=8, p=1) turns the password into a key that wraps the data key with AES-256-GCM. The wrapped key, salts and KDF parameters are in `vault.json` in app-private storage. That file holds no secrets.
- **Recovery key:** 24 characters (about 120 bits) from a CSPRNG, shown once when the vault is created. It wraps the data key the same way, so it opens the vault and backups if the password is forgotten. If you lose both the password and the recovery key, the data cannot be recovered.
- **Fingerprint:** optional. A copy of the data key is kept in the Android Keystore through `expo-secure-store` with `requireAuthentication`. Enrolling a new fingerprint on the phone invalidates it, and you fall back to the password.
- **Secrets inside the vault:** showing or copying a CVV, account number, customer ID, gift card PIN or a secret note asks for a fresh fingerprint or password check, even while unlocked.
- **Wrong passwords:** after five wrong tries there is a 30 s wait, doubling with each further failure.
- **Backups (`.tijori`):** each file has a fresh random backup key that encrypts a JSON export of all tables with AES-256-GCM. The header holds the vault's password and recovery-key wraps, and no plain secrets. A backup opens with the master password or the recovery key.
- **On the phone:**
  - Auto-lock after leaving the app (instantly, or after 30 s, 1 min or 5 min), and always when the app is killed.
  - Screenshots and the recents preview are blocked (FLAG_SECURE), on by default.
  - A revealed number hides again after 25 s.
  - A copied value is cleared after 45 s, if the clipboard still holds it.
- **No network:** release builds declare no `INTERNET` permission. Android's own cloud backup is turned off (`allowBackup` false).
- **Notifications:** they show only a card's name and its owner. Never numbers or amounts.

The full reasoning, including the trade-offs, is in [docs/decisions.md](docs/decisions.md).

## What it does not protect against

- An attacker who has the phone unlocked **and** Tijori unlocked can see what you can see.
- Malware with root or accessibility access on the phone.
- A weak master password on an exported backup file. Choose a long password.
