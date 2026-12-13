# Sign-in email templates

Supabase has one template per email, so each file contains all five languages and picks one with
Go template syntax from the account's `locale` metadata. The app sets it when it sends a sign-in link
(new accounts) and whenever a signed-in user changes the UI language. Without `locale` the email is German.

| Supabase template (Authentication → Emails) | Subject | Body |
| --- | --- | --- |
| Confirm sign up (first sign-in with a new address) | `confirm-signup.subject.txt` | `confirm-signup.html` |
| Magic link or OTP (every later sign-in) | `magic-link.subject.txt` | `magic-link.html` |

Both emails carry a sign-in link and a 6-digit code (`{{ .Token }}`). The code is for the app on the iOS home
screen: links from Mail always open in Safari, which has its own storage, so only a code typed into the app signs
the app in. Keep **Authentication → Sign In / Providers → Email → Email OTP length** at 6.

The CI job *Update database and Supabase functions* sends both templates and the code length to Supabase on each
push to `main` (the access token in the GitHub secret `SUPABASE_ACCESS_TOKEN` needs the permission `auth_config_write`;
without it the job shows a warning and leaves the emails as they are). To do it by hand, paste the subject
and the body (in the *Source* view) and save. The other templates are not used by the app.

The footer text "powered by Supabase" and the Supabase sender address only go away with your own SMTP
server (Authentication → Emails → SMTP Settings), which needs a domain of your own.
