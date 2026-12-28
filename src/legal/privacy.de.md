# Datenschutzerklärung

Stand: 28. Dezember 2026

Lesenest ist eine Web-App, mit der du Bücher suchst und deine eigene Bibliothek führst. Wir bearbeiten so wenige Personendaten wie möglich: Es gibt keine Werbung, kein Tracking, keine Analyse-Tools und keine Cookies zu Marketingzwecken.

Diese Erklärung richtet sich nach dem Schweizer Datenschutzgesetz (DSG) und, soweit anwendbar, nach der EU-Datenschutz-Grundverordnung (DSGVO).

## 1. Verantwortlicher

Oliver Christen, Schweiz
E-Mail: [lesenest@proton.me](mailto:lesenest@proton.me)

Bei Fragen zum Datenschutz oder um deine Rechte auszuüben, schreib bitte an diese Adresse.

## 2. Nutzung ohne Konto

Du kannst Lesenest ohne Konto nutzen. Deine Bibliothek (Bücher, Regale, Lesestatus) sowie deine Einstellungen (Sprache der App, Raum-Stil) werden dann nur im Speicher deines Browsers (localStorage) auf deinem Gerät abgelegt. Sie werden nicht an uns übertragen. Fügst du einem Buch ein eigenes Foto als Cover hinzu, liegt es ebenfalls nur im Speicher deines Browsers (IndexedDB). Du kannst sie jederzeit löschen, indem du die Website-Daten in deinem Browser löschst.

## 3. Hosting der Website

Die Website wird über Cloudflare Pages ausgeliefert (Cloudflare, Inc., USA). Beim Aufruf verarbeitet Cloudflare technisch notwendige Daten wie deine IP-Adresse, Datum und Uhrzeit, die aufgerufene Adresse sowie Browser- und Geräteinformationen, um die Seite auszuliefern und vor Angriffen zu schützen. Wir haben bei Cloudflare keine Besucherstatistik (Web Analytics) aktiviert.

Weitere Informationen: [Datenschutzerklärung von Cloudflare](https://www.cloudflare.com/privacypolicy/)

## 4. Konto und Synchronisation

Wenn du ein Konto anlegst, wird deine Bibliothek auf allen deinen Geräten synchronisiert. Dafür nutzen wir Supabase (Supabase, Inc., USA). Die Datenbank liegt in einem Rechenzentrum in **Zürich, Schweiz** (Amazon Web Services, Region eu-central-2).

Wir bearbeiten dabei:

- deine E-Mail-Adresse und eine interne Konto-ID,
- Zeitpunkt von Registrierung und Anmeldungen sowie technische Protokolldaten (z. B. IP-Adresse) zur Sicherheit des Logins,
- den Inhalt deiner Bibliothek: Buchangaben, Regale, Lesestatus, wann du ein Buch hinzugefügt hast und eigene Fotos, die du als Cover hinzufügst (verkleinert und ohne Aufnahmeort). Nur du siehst diese Fotos. Entfernst du ein Foto oder sein Buch, wird es gelöscht.

**Anmeldung per E-Mail-Link:** Für die Anmeldung schicken wir dir einen Link an deine E-Mail-Adresse. Den Versand übernimmt Supabase bzw. ein von uns beauftragter E-Mail-Dienst. Ein Passwort wird nicht gespeichert.

**Anmeldedaten im Browser:** Damit du angemeldet bleibst, legt die App ein Anmelde-Token im localStorage deines Browsers ab. Dazu kommt eine lokale Kopie deiner Bibliothek, damit sie schnell lädt.

**Zugriffsschutz:** Jeder Eintrag in der Datenbank ist mit deinem Konto verknüpft. Die Datenbank lässt nur Zugriffe zu, die mit deinem Konto angemeldet sind.

**Löschung:** Du kannst dein Konto jederzeit selbst löschen (Konto-Menü → «Konto löschen»). Dabei werden deine E-Mail-Adresse, dein Konto und alle Einträge deiner Bibliothek sofort und endgültig gelöscht. Technische Protokolle verschwinden nach Ablauf ihrer Speicherdauer (Ziffer 13). Du kannst uns auch schreiben (siehe Ziffer 1).

Weitere Informationen: [Datenschutzerklärung von Supabase](https://supabase.com/privacy)

## 5. Buchsuche und Buchcover

Wenn du suchst, fragt dein Browser die Suchbegriffe direkt bei öffentlichen Buchkatalogen ab. Dabei erhalten diese Anbieter deine IP-Adresse, die Suchanfrage und Browserinformationen:

- Open Library und Internet Archive (Internet Archive, USA), auch für Buchcover und Beschreibungen: [Datenschutz](https://archive.org/about/terms.php)
- Deutsche Nationalbibliothek (Deutschland): [Datenschutz](https://www.dnb.de/datenschutz)
- Schweizerische Nationalbibliothek (Katalog Helveticat, betrieben von Ex Libris in Deutschland), nur bei der Suche nach rätoromanischen Büchern: [Datenschutz](https://www.nb.admin.ch/en/data-protection)
- Project Gutenberg (Project Gutenberg Literary Archive Foundation, USA), auch für Cover: [Datenschutz](https://www.gutenberg.org/policy/privacy_policy.html)

Fehlt bei einem Buch in deiner Bibliothek die Seitenzahl, fragt dein Browser sie im Hintergrund bei denselben Katalogen ab. Dabei erhalten sie die Katalognummer, die ISBN oder Titel und Autor des Buchs. Für welche Bücher keine Seitenzahl gefunden wurde, merkt sich die App im localStorage deines Browsers. Damit sich ein Buch gleich mit seinem Text öffnet, fragt dein Browser die Beschreibungen der angezeigten Bücher und der Bücher deiner Bibliothek im Hintergrund bei Open Library ab, mit deren Katalognummer oder ISBN, und bewahrt sie bis zu 60 Tage im localStorage auf. Fehlt eine Beschreibung, fragt er in unserer Datenbank nach einem schon gespeicherten Kurztext (siehe unten).

Hat ein deutsches Buch keine deutsche Beschreibung, sucht dein Browser beim Öffnen der Buchdetails mit Titel und Autor bei der Deutschen Nationalbibliothek nach einem deutschen Text und zeigt einen Link dazu an. Übersetzt du eine Beschreibung in der App, geschieht das auf deinem Gerät mit der Übersetzungsfunktion deines Browsers. Der Browser lädt dafür beim ersten Mal ein Sprachpaket von seinem Hersteller herunter.

Diese Anfragen laufen nicht über unsere Server. Wir sehen deine Suchbegriffe nicht.

**Kurztexte von einer KI.** Hat ein Buch keine Beschreibung in seiner Sprache, zeigt die App einen kurzen Text, den eine KI geschrieben hat; er ist so gekennzeichnet. Dafür fragt dein Browser beim Öffnen der Buchdetails mit Titel, Autor und Sprache des Buchs unsere Datenbank (Supabase, Ziffer 4) nach einem gespeicherten Text. Gibt es noch keinen und bist du angemeldet, schickt unsere Supabase-Funktion Titel, Autor und Sprache dieses einen Buchs an die API von Anthropic (Anthropic PBC, USA), die den Text schreibt. Dein Name, deine E-Mail-Adresse und deine Konto-ID werden nicht an Anthropic übermittelt. Den Text speichern wir für alle, ohne Bezug zu dir. Zu deinem Konto speichern wir nur den Zeitpunkt der Anfrage, nicht das Buch, um ein Tageslimit durchzusetzen (gelöscht spätestens bei der nächsten Anfrage nach zwei Tagen). Anthropic verwendet API-Daten nicht zum Training und löscht Ein- und Ausgaben innerhalb von 30 Tagen, ausser bei Verstössen gegen seine Nutzungsrichtlinien: [Datenschutz bei Anthropic](https://privacy.claude.com).

## 6. Kamera (ISBN-Scanner und Cover-Erkennung)

Wenn du den Strichcode-Scanner nutzt, fragt dein Browser um Erlaubnis für die Kamera. Das Kamerabild wird ausschliesslich auf deinem Gerät ausgewertet. Es werden keine Bilder gespeichert oder übertragen. Nur die erkannte ISBN wird wie eine normale Suche an die Kataloge geschickt (Ziffer 5).

Ohne KI läuft auch die Cover-Erkennung vollständig auf deinem Gerät: Ein Foto der Vorderseite wird im Browser gelesen, die Texterkennung und ihre Sprachdaten liefert Lesenest selbst aus, und der Browser speichert sie zwischen. Das Foto wird weder gespeichert noch übertragen. Nur der gelesene Titel bzw. Autor geht als Suche an die Kataloge (Ziffer 5).

Angemeldet kannst du stattdessen die KI-Erkennung nutzen. Beim ersten Foto fragt die App, ob Umschläge künftig mit KI gelesen werden sollen; stimmst du zu, gilt das auf diesem Gerät, bis du es im Scanner ausschaltest («KI-Erkennung ausschalten»). Ohne diese Zustimmung kannst du die KI für ein einzelnes Foto nutzen, wenn die Erkennung auf dem Gerät keinen Titel findet. Nur in diesen Fällen wird das Foto (verkleinert) über unsere Supabase-Funktion an die API von Anthropic (Anthropic PBC, USA) geschickt, die Titel und Autor zurückgibt. Wir speichern das Foto nicht, nur den Zeitpunkt der Anfrage, um ein Tageslimit durchzusetzen (gelöscht nach zwei Tagen). Anthropic verwendet API-Daten nicht zum Training und löscht Ein- und Ausgaben innerhalb von 30 Tagen: [Datenschutz bei Anthropic](https://privacy.claude.com).

## 7. Buchvorschläge

**Vorschläge aus dem Katalog.** Auf der Startseite zeigt Lesenest unter «Für dich» Bücher, die zu deiner Bibliothek passen. Dafür wertet die App deine Bibliothek in deinem Browser aus und schickt nur einige Autorennamen und Themen als gewöhnliche Suchanfragen direkt an Open Library (Internet Archive, USA), wie bei einer Suche (Ziffer 5). Dabei werden kein Konto, keine Kennung und keine Angaben zu deiner Person übermittelt. Hast du noch weniger als drei Bücher, zeigt die Reihe beliebte, frei lesbare Klassiker. Öffnest du ein Buch, für das es keine Auswahl einer KI gibt, sucht die App auf dieselbe Weise ähnliche Bücher: mit Titel, Autor und Themen dieses Buchs bei Open Library, und bei deutschen Büchern mit Titel und Autor der Treffer bei der Deutschen Nationalbibliothek. Die Vorschläge werden im localStorage deines Browsers zwischengespeichert.

**Ähnliche Bücher von einer KI.** Öffnest du ein Buch, wählt eine KI ähnliche Bücher aus; die Reihe ist so gekennzeichnet. Dafür fragt dein Browser mit Titel, Autor und Sprache des Buchs unsere Datenbank (Supabase, Ziffer 4) nach einer gespeicherten Auswahl. Gibt es noch keine und bist du angemeldet, schickt unsere Supabase-Funktion Titel, Autor und Sprache dieses einen Buchs an die API von Anthropic (Anthropic PBC, USA), die ähnliche Bücher nennt. Dein Name, deine E-Mail-Adresse und deine Konto-ID werden nicht an Anthropic übermittelt. Die Auswahl speichern wir für alle, ohne Bezug zu dir. Zu deinem Konto speichern wir nur den Zeitpunkt der Anfrage, nicht das Buch, um ein Tageslimit durchzusetzen (gelöscht spätestens bei der nächsten Anfrage nach zwei Tagen). Die genannten Bücher sucht dein Browser danach bei Open Library und der Deutschen Nationalbibliothek (Ziffer 5). Für Anthropic gilt dasselbe wie bei den Kurztexten.

**KI-Vorschläge (optional).** Angemeldet kannst du persönlichere Vorschläge mit einer kurzen Begründung einschalten. Sie bleiben aus, bis du im Hinweisfenster ausdrücklich zustimmst und bestätigst, dass du mindestens 18 Jahre alt bist. Dann schickt die App höchstens einmal am Tag die Titel und Autoren deiner Bibliothek (die 150 neusten Bücher) über unsere Supabase-Funktion an die API von Anthropic (Anthropic PBC, USA), die Vorschläge mit Begründung zurückgibt. Dein Name, deine E-Mail-Adresse und deine Konto-ID werden nicht an Anthropic übermittelt. Die vorgeschlagenen Titel sucht dein Browser danach bei Open Library, um die Umschläge anzuzeigen (Ziffer 5). Wir speichern weder deine Titel noch die Vorschläge auf unserem Server, nur den Zeitpunkt der Anfrage, um ein Tageslimit durchzusetzen (gelöscht nach zwei Tagen), und deine Zustimmung mit Datum in deinem Konto. Die Vorschläge des Tages liegen im localStorage deines Browsers. Anthropic verwendet API-Daten nicht zum Training und löscht Ein- und Ausgaben innerhalb von 30 Tagen, ausser bei Verstössen gegen seine Nutzungsrichtlinien: [Datenschutz bei Anthropic](https://privacy.claude.com).

Eine Leseliste kann Rückschlüsse auf persönliche Ansichten, die Religion oder die Gesundheit zulassen. Darum nutzen wir sie für KI-Vorschläge nur mit deiner ausdrücklichen Einwilligung. Du kannst sie jederzeit im Konto-Menü widerrufen («KI-Vorschläge ausschalten»). Danach werden keine Titel mehr übermittelt, und die Vorschläge auf diesem Gerät werden gelöscht.

**Verworfene Vorschläge.** Verwirfst du einen Vorschlag (×), schlägt Lesenest dieses Buch nicht mehr vor. Dafür speichern wir Titel, Autor und Zeitpunkt: ohne Konto nur im localStorage deines Browsers, mit Konto in deinem Konto, bis du das Konto löschst. Hast du die KI-Vorschläge eingeschaltet, gehen die zuletzt verworfenen Titel und Autoren (höchstens 100) mit, damit die KI sie nicht wieder vorschlägt.

**Jugendschutz.** Bücher, deren Themen auf erotische oder sexuell explizite Inhalte hinweisen, schlägt Lesenest nie vor. In den Suchergebnissen sind sie standardmässig ausgeblendet; du kannst sie auf deinem Gerät einblenden. Die KI-Vorschläge sind nur für Personen ab 18 Jahren.

**Neue Bände deiner Serien.** Angemeldet schaut Lesenest jeden Morgen auf unserem Server nach, ob bei einer Serie, von der du mindestens zwei Bücher hast, ein neuer Band erschienen oder angekündigt ist. Dafür liest unsere Supabase-Funktion deine Bibliothek in der Datenbank und fragt die Titel, Autoren und ISBN einzelner Bücher bzw. den Namen der Serie bei der Deutschen Nationalbibliothek und bei Open Library ab (Ziffer 5), ohne Angaben zu deiner Person. Welche Serie zu einem Buch gehört, speichern wir ohne Bezug zu dir zwischen. Gefundene neue Bände speichern wir in deinem Konto, bis du dein Konto löschst; ausgeblendete bleiben als ausgeblendet gespeichert, damit sie nicht wiederkommen. Der Hinweis in der App ist eingeschaltet; du kannst ihn im Konto-Menü ausschalten («Hinweis in der App»).

**Push-Mitteilungen (optional).** Nur wenn du sie im Konto-Menü auf einem Gerät einschaltest und dein Browser um Erlaubnis gefragt hat, erhält dieses Gerät eine Mitteilung über neue Bände, auch wenn Lesenest geschlossen ist. Dein Browser erzeugt dafür eine Empfangsadresse beim Push-Dienst seines Herstellers (bei Chrome und Android Google, bei Safari und iPhone Apple, bei Firefox Mozilla, bei Edge Microsoft), die wir mit zwei Schlüsseln in deinem Konto speichern. Die Mitteilung (Name der Serie und Titel) wird verschlüsselt über diesen Dienst zugestellt; er sieht ihren Inhalt nicht, nur dass eine Mitteilung kommt. Beim Ausschalten, beim Abmelden und beim Löschen des Kontos löschen wir die Adresse. Du kannst die Erlaubnis auch in deinem Browser entziehen.

## 8. Standort (aktuelles Wetter)

Im 3D-Raum kannst du das aktuelle Wetter an deinem Ort anzeigen lassen. Erst wenn du dies wählst und zustimmst, fragt dein Browser um Erlaubnis für deinen Standort. Lesenest rundet die Koordinaten auf etwa 10 km und schickt nur diese gerundeten Werte direkt aus deinem Browser an den Wetterdienst Open-Meteo (OpenMeteo GmbH, Schweiz). Dabei erhält Open-Meteo auch deine IP-Adresse; seine Server-Protokolle werden nach 90 Tagen gelöscht: [Nutzungsbedingungen und Datenschutz](https://open-meteo.com/en/terms). Wir speichern deinen Standort nicht, weder auf deinem Gerät noch in deinem Konto. Gespeichert wird nur, dass du das aktuelle Wetter gewählt hast. Du kannst jederzeit wieder ein festes Wetter wählen und die Erlaubnis in deinem Browser entziehen.

## 9. Links zu Shops und Lesestellen

Die App enthält Links zu Galaxus, Orell Füssli, Project Gutenberg und dem Internet Archive. Erst wenn du einen Link anklickst, wird die Seite des Anbieters geöffnet, und dessen Datenschutzerklärung gilt. Dem Shop wird dabei der Buchtitel bzw. die ISBN als Suchbegriff übergeben.

## 10. Cookies und lokaler Speicher

Lesenest setzt keine Cookies zu Tracking- oder Werbezwecken. Im localStorage deines Browsers werden nur Daten abgelegt, die für die Funktion der App nötig sind (Bibliothek, Einstellungen, Anmeldung, Buchvorschläge). Deshalb braucht es keinen Cookie-Banner.

## 11. Bekanntgabe ins Ausland

Cloudflare, Supabase, Anthropic, Internet Archive und Project Gutenberg haben ihren Sitz in den USA. Deine Bibliotheksdaten liegen in Zürich. Bei einzelnen Diensten kann aber ein Zugriff aus den USA oder eine Bearbeitung dort nicht ausgeschlossen werden. Soweit nötig stützt sich die Bekanntgabe auf das Swiss-U.S. bzw. EU-U.S. Data Privacy Framework oder auf die Standardvertragsklauseln der EU-Kommission, die vom EDÖB anerkannt sind. Bei Abfragen, die du selbst auslöst (Suche, Links), erfolgt die Bekanntgabe zur Erfüllung deiner Anfrage. Bei Anthropic stützt sich die Bekanntgabe auf die Standardvertragsklauseln der EU-Kommission mit den Anpassungen für die Schweiz, die Anthropic in seiner Datenbearbeitungsvereinbarung vorsieht. Push-Mitteilungen gehen über den Push-Dienst des Herstellers deines Browsers (Google, Apple, Mozilla oder Microsoft, USA); ihr Inhalt ist verschlüsselt.

## 12. Rechtsgrundlagen (DSGVO)

Für Nutzende aus der EU stützen wir die Bearbeitung auf folgende Grundlagen: den Vertrag über die Nutzung der App bei Konto und Synchronisation (Art. 6 Abs. 1 lit. b DSGVO) sowie unser berechtigtes Interesse an einem sicheren und funktionierenden Angebot bei Hosting, Sicherheitsprotokollen und Katalogabfragen (Art. 6 Abs. 1 lit. f DSGVO). Für die Kamera, den Standort und die KI-Erkennung gilt deine Einwilligung im Browser (Art. 6 Abs. 1 lit. a DSGVO), die du jederzeit widerrufen kannst. Für die KI-Vorschläge gilt deine ausdrückliche Einwilligung im Hinweisfenster (Art. 6 Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO), die du im Konto-Menü jederzeit widerrufen kannst. Die Kurztexte von einer KI stützen sich auf unser berechtigtes Interesse, zu jedem Buch eine Beschreibung anzubieten (lit. f). Für den Hinweis auf neue Bände gilt der Vertrag über die Nutzung der App (lit. b), für Push-Mitteilungen deine Einwilligung (lit. a), die du jederzeit im Konto-Menü oder im Browser widerrufen kannst.

## 13. Speicherdauer

Kontodaten und Bibliothek speichern wir, solange dein Konto besteht. Technische Protokolle bei Cloudflare und Supabase werden nach kurzer Zeit automatisch gelöscht, gemäss den Vorgaben dieser Anbieter. Daten im localStorage bleiben auf deinem Gerät, bis du sie löschst.

## 14. Deine Rechte

Du hast das Recht auf Auskunft über deine Daten, auf Berichtigung, auf Löschung und auf Herausgabe deiner Daten in einem gängigen Format. Du kannst der Bearbeitung widersprechen und eine Einwilligung jederzeit widerrufen. Schreib uns dafür an die Adresse in Ziffer 1.

Du kannst dich ausserdem bei einer Aufsichtsbehörde beschweren: in der Schweiz beim [Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB)](https://www.edoeb.admin.ch), in der EU bei der Aufsichtsbehörde deines Wohnsitzlandes.

## 15. Änderungen

Wir passen diese Erklärung an, wenn sich die App oder die Rechtslage ändert. Es gilt die jeweils hier veröffentlichte Fassung.
