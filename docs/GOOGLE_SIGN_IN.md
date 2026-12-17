# Google sign-in

Students and staff can sign in or register with a Google account ("Continue with Google" on the sign-in and
register pages), in addition to e-mail and password. Google confirms the e-mail address, so such accounts count
as **verified**: a staff invitation sent to that address is accepted on first sign-in (ADR 0008, Phase 6).

No server change, no database change and no new setting on Render are needed. The API only checks the Firebase
sign-in token, whichever method produced it.

## One-time setup (owner, in the Firebase console, about 5 minutes)

Project: `department-of-english-71620`.

1. **Authentication -> Sign-in method -> Add new provider -> Google -> Enable.**
   Choose a "public-facing name" (for example "English Honours") and a support e-mail address, then **Save**.
2. **Authentication -> Settings -> Authorized domains -> Add domain:** `ehp-web-hmdi.onrender.com`
   (the live website address, no `https://`). `localhost` is already listed for development. Add the same for
   any future website address (for example a custom domain).
3. Deploy this change (apply the patch, `git pull`, Render redeploys the website).

## Test it

1. Open the website on a phone and on a computer -> **Sign in** -> **Continue with Google** -> choose an account.
2. A Google account that has never been used here lands on the profile page (choose university and level).
   A returning one lands on the home page.
3. Try an e-mail that already has a password account: you should see "already has an account that uses a
   password. Please sign in with your password." (Firebase protects the existing account.)
4. Close the Google window without choosing: a "cancelled" message, and you can try again.

## Things to know

- **Facebook/Messenger and other in-app browsers:** Google refuses sign-in inside them. The page tells people to
  open it in Chrome or Safari; this matters because many students open links from Facebook.
- **Pop-ups:** the Google window is a pop-up opened by the button; if a browser blocks it, a message says so.
- **One person, one account:** Firebase keeps one account per e-mail address. If someone first registered with
  e-mail and password (not yet confirmed) and later uses Google with the same address, Google takes over that
  account's sign-in method; this is Firebase's protection against someone pre-registering another person's address.
- **Staff:** an invited professor can simply use "Continue with Google" with the invited address.
- Nothing about Google accounts is stored except what e-mail/password accounts already have: Firebase user id,
  e-mail address and display name.
