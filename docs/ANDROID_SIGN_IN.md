# Android app: sign-in setup (one time)

The Android app signs in with the same Firebase project as the website (e-mail + password, and Google).
The app code is finished; the build only needs a few **public identifiers** and, for Google sign-in, a
**fixed signing key**. Nothing secret is ever put in the repository or in a chat message.

Without these steps the app still installs and works for reading; the Account tab then says that
sign-in is not set up yet.

## 1. Register the Android app in Firebase

1. Firebase console → project `department-of-english-71620` → the gear icon → **Project settings** →
   **General** → **Your apps** → **Add app** → Android.
2. Android package name: `bd.mdrakib.englishhonours` (exactly). Any nickname.
3. Skip "Download google-services.json" (this app does not use that file) and finish.
4. Open the new Android app card and note its **App ID** (looks like `1:1234567890:android:abcdef...`).
5. On the same page note the **Web API Key**, and the **Project number** (this is the sender id).

## 2. Give the build the public identifiers

GitHub → the repository → **Settings → Secrets and variables → Actions → Variables** tab → **New
repository variable**, four times:

| Name                           | Value                         |
| ------------------------------ | ----------------------------- |
| `FIREBASE_API_KEY`             | the Web API Key               |
| `FIREBASE_APP_ID`              | the Android App ID            |
| `FIREBASE_PROJECT_ID`          | `department-of-english-71620` |
| `FIREBASE_MESSAGING_SENDER_ID` | the Project number            |

These are identifiers, not secrets (the website ships the same kind of values to every visitor), so
they are variables, not secrets.

## 3. A fixed signing key (needed for Google sign-in)

Google checks the app's signing fingerprint. GitHub's build machines would otherwise sign with a new
random key every time, so create one key once and keep it.

In the Codespace terminal (it asks you to choose passwords: type them yourself, never paste them into a
chat; if `keytool` is missing run `sudo apt-get update && sudo apt-get install -y default-jre-headless`):

```bash
keytool -genkeypair -v -keystore ~/ehp-upload.jks -alias ehp -keyalg RSA -keysize 2048 -validity 10000
keytool -list -v -keystore ~/ehp-upload.jks -alias ehp
```

The second command prints the **SHA-1** and **SHA-256** fingerprints. Add both in Firebase: Project
settings → your Android app → **Add fingerprint**.

Then store the key in GitHub: **Settings → Secrets and variables → Actions → Secrets** → **New
repository secret**:

| Name                        | Value                                                                 |
| --------------------------- | --------------------------------------------------------------------- |
| `ANDROID_KEYSTORE_BASE64`   | the output of `base64 -w0 ~/ehp-upload.jks` (one long line)           |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password you chose                                       |
| `ANDROID_KEY_ALIAS`         | `ehp`                                                                 |
| `ANDROID_KEY_PASSWORD`      | the key password you chose (the same one if you were not asked twice) |

**Back up `~/ehp-upload.jks` and both passwords in your password manager.** The file lives outside the
repository on purpose and Git ignores `*.jks` and `key.properties`. Lose the key and a published app
could no longer be updated under the same identity.

## 4. Sign-in methods

Firebase console → **Authentication → Sign-in method**: **Email/Password** and **Google** must both be
enabled (see `docs/GOOGLE_SIGN_IN.md` for the website side). The Android app does not need any
"authorised domain".

## 5. Build and try

GitHub → **Actions → Android APK → Run workflow**, download the APK, install it. On the Account tab:
create an account with e-mail and password, then try **Continue with Google**.

If a sign-in fails, note the exact message on the screen and send it; the app maps Firebase's error codes
to plain sentences, and an "unknown" message usually means a missing setup step above (App ID, fingerprint,
or the provider not enabled).
