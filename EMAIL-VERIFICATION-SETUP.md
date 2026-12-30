# Dedonni Alpha v33 — Gmail verification setup

## Install
Run `npm install` in the project directory. This installs Nodemailer.

## Gmail setup
1. Use the sender account `dedonnimaster@gmail.com` (or another Gmail account you control).
2. Enable 2-Step Verification on that Google account.
3. Create a Google App Password. Use the App Password only; never use your normal Gmail password.
4. Add `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and `EMAIL_CODE_SECRET` to your hosting provider's server environment variables. Generate the secret with `openssl rand -hex 32`.
5. Keep all secrets on the server. Never put them in `public/`, browser JavaScript, or a public repository.
6. Restart the server and test with an email address you control.

## Behaviour
- New signups require an email address and receive a random six-digit code.
- Codes expire after 10 minutes.
- Verification attempts are limited to five per code.
- Resend is limited to once every 60 seconds.
- Unverified accounts cannot use authenticated user/game APIs or log in.
- Existing accounts without a `verified: false` flag remain compatible.
- Codes are stored as HMAC digests, not readable codes.

## Important deployment notes
- This project stores user records in the existing `dd_store` table through the server-side Supabase key. No new SQL table is required.
- Use HTTPS in production.
- Set `EMAIL_CODE_SECRET` to a long random secret and keep it stable; changing it invalidates outstanding codes.
- This implementation uses the existing custom account system and does not migrate accounts to Supabase Auth.
- Do not share your Gmail App Password or Supabase server key.

## HTTPS relay (Render free blocks SMTP)
1. Sign in as the sender Gmail, open script.google.com, create a project, paste `mail-relay.gs`, set SECRET.
2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Authorize, then copy the /exec URL.
3. On Render set MAIL_SCRIPT_URL, MAIL_SCRIPT_SECRET and EMAIL_CODE_SECRET (32+ characters), then redeploy.
