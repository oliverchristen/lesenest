# Privacy policy

Last updated: 28 December 2026

Lesenest is a web app for finding books and keeping your own library. We process as little personal data as possible: there is no advertising, no tracking, no analytics and no marketing cookies.

This policy follows the Swiss Federal Act on Data Protection (FADP) and, where applicable, the EU General Data Protection Regulation (GDPR).

## 1. Controller

Oliver Christen, Switzerland
Email: [lesenest@proton.me](mailto:lesenest@proton.me)

Write to this address with questions about data protection or to exercise your rights.

## 2. Using the app without an account

You can use Lesenest without an account. Your library (books, shelves, reading status) and your settings (app language, room style) are then stored only in your browser's storage (localStorage) on your device. They are not sent to us. If you add a photo of your own as a book’s cover, it is also stored only in your browser’s storage (IndexedDB). You can delete them at any time by clearing the site data in your browser.

## 3. Website hosting

The website is delivered through Cloudflare Pages (Cloudflare, Inc., USA). When you open it, Cloudflare processes technically necessary data such as your IP address, date and time, the requested address and browser and device information, in order to deliver the page and protect it against attacks. We have not enabled visitor statistics (Web Analytics) at Cloudflare.

More information: [Cloudflare privacy policy](https://www.cloudflare.com/privacypolicy/)

## 4. Account and sync

If you create an account, your library is synced across all your devices. We use Supabase (Supabase, Inc., USA) for this. The database is located in a data centre in **Zurich, Switzerland** (Amazon Web Services, region eu-central-2).

We process:

- your email address and an internal account ID,
- the time of registration and sign-ins as well as technical log data (e.g. IP address) to keep sign-in secure,
- the content of your library: book details, shelves, reading status, when you added a book and photos of your own that you add as covers (reduced in size and without the location where they were taken). Only you see these photos. If you remove a photo or its book, the photo is deleted.

**Sign-in by email link:** To sign in, we send a link to your email address. The email is sent by Supabase or by an email service we have engaged. No password is stored.

**Sign-in data in the browser:** To keep you signed in, the app stores a sign-in token in your browser's localStorage, together with a local copy of your library so it loads quickly.

**Access protection:** Every entry in the database is linked to your account. The database only allows access when signed in with your account.

**Deletion:** You can delete your account yourself at any time (account menu → “Delete account”). Your email address, your account and all entries in your library are then deleted immediately and for good. Technical logs disappear when their retention period ends (section 13). You can also write to us (see section 1).

More information: [Supabase privacy policy](https://supabase.com/privacy)

## 5. Book search and covers

When you search, your browser sends the search terms directly to public book catalogues. These providers receive your IP address, the search query and browser information:

- Open Library and Internet Archive (Internet Archive, USA), also for covers and descriptions: [privacy](https://archive.org/about/terms.php)
- German National Library (Germany): [privacy](https://www.dnb.de/datenschutz)
- Swiss National Library (Helveticat catalogue, hosted by Ex Libris in Germany), only when searching for Romansh books: [privacy](https://www.nb.admin.ch/en/data-protection)
- Project Gutenberg (Project Gutenberg Literary Archive Foundation, USA), also for covers: [privacy](https://www.gutenberg.org/policy/privacy_policy.html)

If a book in your library has no page count, your browser asks the same catalogues for it in the background. They receive the book's catalogue number, its ISBN or its title and author. The app remembers in your browser's localStorage which books no page count was found for. So that a book opens with its text straight away, your browser requests the descriptions of the books shown and of the books in your library from Open Library in the background, using their catalogue number or ISBN, and keeps them in localStorage for up to 60 days. If there is no description, it asks our database for a short text already stored there (see below).

If a German book has no German description, your browser looks for a German text at the German National Library by title and author when you open the book's details, and shows a link to it. If you translate a description in the app, this happens on your device with your browser's translation feature. The first time, the browser downloads a language pack from its manufacturer for this.

These requests do not pass through our servers. We do not see your search terms.

**Short texts written by an AI.** If a book has no description in its own language, the app shows a short text written by an AI, marked as such. For this, when you open the book's details, your browser asks our database (Supabase, section 4) for a stored text by title, author and language of the book. If there is none yet and you are signed in, our Supabase function sends the title, author and language of this one book to the API of Anthropic (Anthropic PBC, USA), which writes the text. Your name, your email address and your account ID are not transmitted to Anthropic. We store the text for everyone, without any link to you. With your account we store only the time of the request, not the book, to enforce a daily limit (deleted at the latest with the next request after two days). Anthropic does not use API data for training and deletes inputs and outputs within 30 days, except where its usage policy has been violated: [Privacy at Anthropic](https://privacy.claude.com).

## 6. Camera (ISBN scanner and cover recognition)

When you use the barcode scanner, your browser asks for permission to use the camera. The camera image is analysed only on your device. No images are stored or transmitted. Only the recognised ISBN is sent to the catalogues, like a normal search (section 5).

Without AI, cover recognition also runs entirely on your device: a photo of the front cover is read in your browser; Lesenest itself serves the text recognition and its language data, which your browser caches. The photo is neither stored nor transmitted. Only the title or author that was read is sent to the catalogues as a search (section 5).

When signed in, you can use AI recognition instead. With the first photo, the app asks whether covers should be read by AI from now on; if you agree, this applies on this device until you switch it off in the scanner (“Switch off AI recognition”). Without that consent, you can use the AI for a single photo when on-device recognition finds no title. Only in these cases is the (downscaled) photo sent through our Supabase function to the API of Anthropic (Anthropic PBC, USA), which returns title and author. We do not store the photo, only the time of the request to enforce a daily limit (deleted after two days). Anthropic does not use API data for training and deletes inputs and outputs within 30 days: [Anthropic privacy](https://privacy.claude.com).

## 7. Book suggestions

**Suggestions from the catalogue.** On the start page, Lesenest shows books that match your library under “For you”. To do so, the app analyses your library in your browser and sends only a few author names and subjects as ordinary search requests directly to Open Library (Internet Archive, USA), as with a search (section 5). No account, no identifier and no details about you are transmitted. If you have fewer than three books, the row shows popular classics that are free to read. When you open a book for which there are no picks by an AI, the app looks for similar books in the same way: with the title, author and subjects of that book at Open Library, and for German books with the title and author of the matches at the German National Library. The suggestions are cached in your browser's localStorage.

**Similar books picked by an AI.** When you open a book, an AI picks similar books; the row is marked as such. For this, your browser asks our database (Supabase, section 4) for stored picks by title, author and language of the book. If there are none yet and you are signed in, our Supabase function sends the title, author and language of this one book to the API of Anthropic (Anthropic PBC, USA), which names similar books. Your name, your email address and your account ID are not transmitted to Anthropic. We store the picks for everyone, without any link to you. With your account we store only the time of the request, not the book, to enforce a daily limit (deleted at the latest with the next request after two days). Your browser then looks up the named books at Open Library and the German National Library (section 5). For Anthropic, the same applies as for the short texts.

**AI suggestions (optional).** When signed in, you can switch on more personal suggestions with a short reason. They stay off until you expressly agree in the notice window and confirm that you are at least 18 years old. The app then sends the titles and authors of your library (the 150 newest books), at most once a day, through our Supabase function to the API of Anthropic (Anthropic PBC, USA), which returns suggestions with reasons. Your name, your email address and your account ID are not transmitted to Anthropic. Your browser then looks up the suggested titles at Open Library to show their covers (section 5). We store neither your titles nor the suggestions on our server, only the time of the request to enforce a daily limit (deleted after two days), and your consent with its date in your account. The day's suggestions are kept in your browser's localStorage. Anthropic does not use API data for training and deletes inputs and outputs within 30 days, except where its usage policy has been violated: [Privacy at Anthropic](https://privacy.claude.com).

A reading list can reveal personal views, religion or health. That is why we use it for AI suggestions only with your express consent. You can withdraw it at any time in the account menu (“Switch off AI suggestions”). After that, no more titles are transmitted, and the suggestions on this device are deleted.

**Dismissed suggestions.** If you dismiss a suggestion (×), Lesenest will not suggest that book again. For this we store its title, author and the time: without an account only in your browser's localStorage, with an account in your account until you delete it. If you have switched on AI suggestions, the most recently dismissed titles and authors (at most 100) are sent along, so the AI does not suggest them again.

**Youth protection.** Lesenest never suggests books whose subjects point to erotic or sexually explicit content. In search results they are hidden by default; you can show them on your device. AI suggestions are only for people aged 18 or over.

**New books in your series.** When you are signed in, Lesenest checks every morning on our server whether a series you own at least two books of has a new book out or announced. For this, our Supabase function reads your library in the database and looks up the titles, authors and ISBNs of individual books, or the name of the series, at the German National Library and at Open Library (section 5), without any details about you. Which series a book belongs to is cached without any link to you. New books found are stored in your account until you delete it; hidden ones stay stored as hidden so they do not come back. The hint in the app is switched on; you can switch it off in the account menu ("Hint in the app").

**Push messages (optional).** Only if you switch them on for a device in the account menu and your browser has asked for permission does that device get a message about new books, even when Lesenest is closed. Your browser creates a receiving address for this at the push service of its maker (Google for Chrome and Android, Apple for Safari and iPhone, Mozilla for Firefox, Microsoft for Edge), which we store with two keys in your account. The message (name of the series and title) is delivered encrypted through that service; it does not see the content, only that a message is coming. We delete the address when you switch push off, sign out or delete your account. You can also withdraw the permission in your browser.

## 8. Location (current weather)

In the 3D room you can show the current weather where you are. Only when you choose this and agree does your browser ask for permission to use your location. Lesenest rounds the coordinates to about 10 km and sends only these rounded values directly from your browser to the weather service Open-Meteo (OpenMeteo GmbH, Switzerland). Open-Meteo also receives your IP address; its server logs are deleted after 90 days: [terms and privacy](https://open-meteo.com/en/terms). We do not store your location, neither on your device nor in your account. We only store that you chose the current weather. You can switch back to a fixed weather at any time and withdraw the permission in your browser.

## 9. Links to shops and reading sites

The app contains links to Galaxus, Orell Füssli, Project Gutenberg and the Internet Archive. The provider's page only opens when you click a link, and its privacy policy then applies. The book title or ISBN is passed to the shop as a search term.

## 10. Cookies and local storage

Lesenest does not set cookies for tracking or advertising. Only data needed for the app to work is kept in your browser's localStorage (library, settings, sign-in, book suggestions). A cookie banner is therefore not needed.

## 11. Disclosure abroad

Cloudflare, Supabase, Anthropic, Internet Archive and Project Gutenberg are based in the USA. Your library data is stored in Zurich. For some services, however, access from or processing in the USA cannot be ruled out. Where necessary, the disclosure relies on the Swiss-U.S. or EU-U.S. Data Privacy Framework or on the European Commission's standard contractual clauses, which are recognised by the FDPIC. Requests you trigger yourself (search, links) are disclosed to fulfil your request. For Anthropic, the disclosure relies on the European Commission's standard contractual clauses with the adaptations for Switzerland, as provided in Anthropic's data processing addendum. Push messages go through the push service of your browser's maker (Google, Apple, Mozilla or Microsoft, USA); their content is encrypted.

## 12. Legal bases (GDPR)

For users in the EU, we base processing on: the contract for using the app for accounts and sync (Art. 6(1)(b) GDPR), and our legitimate interest in a secure and working service for hosting, security logs and catalogue requests (Art. 6(1)(f) GDPR). For the camera, your location and AI recognition, your consent in the browser applies (Art. 6(1)(a) GDPR), which you can withdraw at any time. For AI suggestions, your express consent in the notice window applies (Art. 6(1)(a) and Art. 9(2)(a) GDPR), which you can withdraw at any time in the account menu. The short texts written by an AI are based on our legitimate interest in offering a description of every book (lit. f). The hint about new books in your series is based on the contract for using the app (lit. b), push messages on your consent (lit. a), which you can withdraw at any time in the account menu or in your browser.

## 13. Retention

We keep account data and your library as long as your account exists. Technical logs at Cloudflare and Supabase are deleted automatically after a short period, according to these providers' rules. Data in localStorage stays on your device until you delete it.

## 14. Your rights

You have the right to access your data, to have it corrected or deleted, and to receive it in a common format. You can object to processing and withdraw consent at any time. To do so, write to the address in section 1.

You can also lodge a complaint with a supervisory authority: in Switzerland the [Federal Data Protection and Information Commissioner (FDPIC)](https://www.edoeb.admin.ch), in the EU the authority of your country of residence.

## 15. Changes

We update this policy when the app or the law changes. The version published here applies.
