# Sign-in email templates

Supabase has one template per email, so each file contains all five languages and picks one with
Go template syntax from the account's `locale` metadata. The app sets it when it sends a sign-in link
(new accounts) and whenever a signed-in user changes the UI language. Without `locale` the email is German.

| Supabase template (Authentication → Emails) | Subject | Body |
| --- | --- | --- |
| Confirm sign up (first sign-in with a new address) | `confirm-signup.subject.txt` | `confirm-signup.html` |
| Magic link or OTP (every later sign-in) | `magic-link.subject.txt` | `magic-link.html` |

Paste the subject and the body (in the *Source* view) and save. The other templates are not used by the app.

The footer text "powered by Supabase" and the Supabase sender address only go away with your own SMTP
server (Authentication → Emails → SMTP Settings), which needs a domain of your own.
