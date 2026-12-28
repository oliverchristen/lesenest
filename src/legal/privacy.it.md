# Informativa sulla protezione dei dati

Aggiornata al: 28 dicembre 2026

Lesenest è un’app web per cercare libri e gestire la propria biblioteca. Trattiamo il minor numero possibile di dati personali: niente pubblicità, niente tracciamento, nessuno strumento di analisi e nessun cookie a fini di marketing.

Questa informativa si basa sulla legge federale svizzera sulla protezione dei dati (LPD) e, ove applicabile, sul regolamento generale europeo sulla protezione dei dati (RGPD).

## 1. Titolare del trattamento

Oliver Christen, Svizzera
E-mail: [lesenest@proton.me](mailto:lesenest@proton.me)

Per domande sulla protezione dei dati o per esercitare i tuoi diritti, scrivi a questo indirizzo.

## 2. Uso senza account

Puoi usare Lesenest senza account. La tua biblioteca (libri, scaffali, stato di lettura) e le tue impostazioni (lingua dell’app, stile della stanza) vengono allora salvate solo nella memoria del tuo browser (localStorage) sul tuo dispositivo. Non ci vengono trasmesse. Se aggiungi una tua foto come copertina di un libro, anche questa viene salvata solo nella memoria del tuo browser (IndexedDB). Puoi cancellarle in qualsiasi momento eliminando i dati del sito nel browser.

## 3. Hosting del sito

Il sito viene distribuito tramite Cloudflare Pages (Cloudflare, Inc., USA). All’apertura, Cloudflare tratta dati tecnicamente necessari come il tuo indirizzo IP, data e ora, l’indirizzo richiesto e informazioni su browser e dispositivo, per distribuire la pagina e proteggerla da attacchi. Non abbiamo attivato statistiche sui visitatori (Web Analytics) presso Cloudflare.

Ulteriori informazioni: [informativa sulla privacy di Cloudflare](https://www.cloudflare.com/privacypolicy/)

## 4. Account e sincronizzazione

Se crei un account, la tua biblioteca viene sincronizzata su tutti i tuoi dispositivi. A tal fine usiamo Supabase (Supabase, Inc., USA). La banca dati si trova in un centro di calcolo a **Zurigo, Svizzera** (Amazon Web Services, regione eu-central-2).

Trattiamo:

- il tuo indirizzo e-mail e un ID account interno,
- la data della registrazione e degli accessi, nonché dati di log tecnici (ad es. indirizzo IP) per la sicurezza dell’accesso,
- il contenuto della tua biblioteca: dati dei libri, scaffali, stato di lettura, quando hai aggiunto un libro e le tue foto aggiunte come copertine (ridotte e senza il luogo dello scatto). Solo tu vedi queste foto. Se togli una foto o il suo libro, la foto viene cancellata.

**Accesso tramite link via e-mail:** per accedere ti inviamo un link al tuo indirizzo e-mail. L’invio è effettuato da Supabase o da un servizio e-mail da noi incaricato. Non viene salvata alcuna password.

**Dati di accesso nel browser:** per mantenerti connesso/a, l’app salva un token di accesso nel localStorage del browser, insieme a una copia locale della biblioteca affinché si carichi rapidamente.

**Protezione degli accessi:** ogni voce della banca dati è collegata al tuo account. La banca dati consente solo accessi effettuati con il tuo account.

**Cancellazione:** puoi eliminare il tuo account in qualsiasi momento (menu dell’account → «Elimina account»). Il tuo indirizzo e-mail, l’account e tutte le voci della tua biblioteca vengono allora cancellati subito e definitivamente. I log tecnici scompaiono al termine della loro durata di conservazione (punto 13). Puoi anche scriverci (vedi punto 1).

Ulteriori informazioni: [informativa sulla privacy di Supabase](https://supabase.com/privacy)

## 5. Ricerca di libri e copertine

Quando cerchi, il tuo browser invia i termini di ricerca direttamente a cataloghi pubblici di libri. Questi fornitori ricevono il tuo indirizzo IP, la richiesta e informazioni sul browser:

- Open Library e Internet Archive (Internet Archive, USA), anche per copertine e descrizioni: [privacy](https://archive.org/about/terms.php)
- Biblioteca nazionale tedesca (Germania): [privacy](https://www.dnb.de/datenschutz)
- Biblioteca nazionale svizzera (catalogo Helveticat, gestito da Ex Libris in Germania), solo per la ricerca di libri in romancio: [privacy](https://www.nb.admin.ch/en/data-protection)
- Project Gutenberg (Project Gutenberg Literary Archive Foundation, USA), anche per le copertine: [privacy](https://www.gutenberg.org/policy/privacy_policy.html)

Se a un libro della tua biblioteca manca il numero di pagine, il tuo browser lo chiede in background agli stessi cataloghi. Questi ricevono il numero di catalogo, l’ISBN oppure il titolo e l’autore del libro. L’app annota nel localStorage del tuo browser i libri per cui non è stato trovato alcun numero di pagine. Perché un libro si apra subito con il suo testo, il browser richiede in background a Open Library le descrizioni dei libri mostrati e di quelli della tua biblioteca, con il numero di catalogo o l’ISBN, e le conserva nel localStorage fino a 60 giorni. Se manca una descrizione, chiede alla nostra banca dati un breve testo già salvato (vedi sotto).

Se un libro tedesco non ha una descrizione in tedesco, quando apri i dettagli del libro il tuo browser cerca un testo tedesco presso la Biblioteca nazionale tedesca, con titolo e autore, e mostra un link. Se traduci una descrizione nell’app, ciò avviene sul tuo dispositivo con la funzione di traduzione del browser. La prima volta il browser scarica a tale scopo un pacchetto linguistico dal suo produttore.

Queste richieste non passano dai nostri server. Non vediamo i tuoi termini di ricerca.

**Brevi testi scritti da un’IA.** Se un libro non ha una descrizione nella sua lingua, l’app mostra un breve testo scritto da un’IA e indicato come tale. A tal fine, quando apri i dettagli del libro, il tuo browser chiede alla nostra banca dati (Supabase, punto 4) un testo salvato, con titolo, autore e lingua del libro. Se non esiste ancora e hai effettuato l’accesso, la nostra funzione Supabase invia titolo, autore e lingua di quel solo libro all’API di Anthropic (Anthropic PBC, USA), che scrive il testo. Il tuo nome, il tuo indirizzo e-mail e l’ID del tuo account non vengono trasmessi ad Anthropic. Salviamo il testo per tutti, senza alcun collegamento con te. Con il tuo account salviamo solo l’ora della richiesta, non il libro, per applicare un limite giornaliero (cancellata al più tardi con la prima richiesta dopo due giorni). Anthropic non usa i dati dell’API per l’addestramento e cancella input e output entro 30 giorni, salvo violazioni delle sue regole d’uso: [protezione dei dati presso Anthropic](https://privacy.claude.com).

## 6. Fotocamera (scanner ISBN e riconoscimento della copertina)

Se usi lo scanner di codici a barre, il browser chiede il permesso di usare la fotocamera. L’immagine viene analizzata solo sul tuo dispositivo. Nessuna immagine viene salvata o trasmessa. Solo l’ISBN riconosciuto viene inviato ai cataloghi, come una normale ricerca (punto 5).

Senza IA, anche il riconoscimento della copertina avviene interamente sul tuo dispositivo: una foto della copertina viene letta nel browser; Lesenest fornisce direttamente il riconoscimento del testo e i relativi dati linguistici, che il browser memorizza nella cache. La foto non viene né salvata né trasmessa. Solo il titolo o l’autore letti vengono inviati ai cataloghi come ricerca (punto 5).

Se hai effettuato l’accesso, puoi usare invece il riconoscimento con IA. Alla prima foto l’app chiede se d’ora in poi le copertine devono essere lette con l’IA; se accetti, vale su questo dispositivo finché non lo disattivi nello scanner («Disattiva il riconoscimento con IA»). Senza questo consenso puoi usare l’IA per una singola foto quando il riconoscimento sul dispositivo non trova alcun titolo. Solo in questi casi la foto (ridotta) viene inviata tramite la nostra funzione Supabase all’API di Anthropic (Anthropic PBC, USA), che restituisce titolo e autore. Non salviamo la foto, solo l’ora della richiesta per applicare un limite giornaliero (cancellata dopo due giorni). Anthropic non usa i dati dell’API per l’addestramento e cancella input e output entro 30 giorni: [privacy di Anthropic](https://privacy.claude.com).

## 7. Suggerimenti di libri

**Suggerimenti dal catalogo.** Nella pagina iniziale, Lesenest mostra sotto «Per te» libri adatti alla tua biblioteca. A tal fine l’app analizza la tua biblioteca nel browser e invia solo alcuni nomi di autori e temi, come normali ricerche, direttamente a Open Library (Internet Archive, USA), come per una ricerca (punto 5). Non vengono trasmessi né un account, né un identificativo, né dati sulla tua persona. Se hai meno di tre libri, la fila mostra classici amati, leggibili gratuitamente. Quando apri un libro per il quale non c’è una scelta di un’IA, l’app cerca allo stesso modo libri simili: con titolo, autore e temi di quel libro presso Open Library e, per i libri tedeschi, con titolo e autore dei risultati presso la Biblioteca nazionale tedesca. I suggerimenti vengono memorizzati temporaneamente nel localStorage del browser.

**Libri simili scelti da un’IA.** Quando apri un libro, un’IA sceglie libri simili; la fila è indicata come tale. A tal fine il tuo browser chiede alla nostra banca dati (Supabase, punto 4) una scelta salvata, con titolo, autore e lingua del libro. Se non esiste ancora e hai effettuato l’accesso, la nostra funzione Supabase invia titolo, autore e lingua di quel solo libro all’API di Anthropic (Anthropic PBC, USA), che indica libri simili. Il tuo nome, il tuo indirizzo e-mail e l’ID del tuo account non vengono trasmessi ad Anthropic. Salviamo la scelta per tutti, senza alcun collegamento con te. Con il tuo account salviamo solo l’ora della richiesta, non il libro, per applicare un limite giornaliero (cancellata al più tardi con la prima richiesta dopo due giorni). Il tuo browser cerca poi i libri indicati presso Open Library e la Biblioteca nazionale tedesca (punto 5). Per Anthropic vale lo stesso che per i brevi testi.

**Suggerimenti IA (facoltativi).** Con l’accesso puoi attivare suggerimenti più personali con una breve motivazione. Restano disattivati finché non dai il tuo consenso esplicito nella finestra informativa e confermi di avere almeno 18 anni. Allora l’app invia, al massimo una volta al giorno, i titoli e gli autori della tua biblioteca (i 150 libri più recenti) tramite la nostra funzione Supabase all’API di Anthropic (Anthropic PBC, USA), che restituisce suggerimenti con motivazione. Il tuo nome, il tuo indirizzo e-mail e l’ID del tuo account non vengono trasmessi ad Anthropic. Il browser cerca poi i titoli suggeriti su Open Library per mostrarne le copertine (punto 5). Non salviamo sul nostro server né i tuoi titoli né i suggerimenti, solo l’ora della richiesta per applicare un limite giornaliero (cancellata dopo due giorni) e il tuo consenso con data nel tuo account. I suggerimenti del giorno restano nel localStorage del browser. Anthropic non usa i dati dell’API per l’addestramento e cancella input e output entro 30 giorni, salvo violazioni delle sue regole d’uso: [protezione dei dati presso Anthropic](https://privacy.claude.com).

Una lista di lettura può rivelare opinioni personali, religione o salute. Per questo la usiamo per i suggerimenti IA solo con il tuo consenso esplicito. Puoi revocarlo in qualsiasi momento nel menu dell’account («Disattiva i suggerimenti IA»). In seguito non vengono più trasmessi titoli e i suggerimenti su questo dispositivo vengono cancellati.

**Suggerimenti scartati.** Se scarti un suggerimento (×), Lesenest non propone più quel libro. A tal fine salviamo titolo, autore e ora: senza account solo nel localStorage del browser, con un account nel tuo account, finché non lo elimini. Se hai attivato i suggerimenti IA, vengono inviati anche i titoli e gli autori scartati più di recente (al massimo 100), affinché l’IA non li proponga di nuovo.

**Protezione dei minori.** Lesenest non suggerisce mai libri i cui temi indicano contenuti erotici o sessualmente espliciti. Nei risultati di ricerca sono nascosti per impostazione predefinita; puoi mostrarli sul tuo dispositivo. I suggerimenti IA sono riservati alle persone dai 18 anni in su.

**Nuovi volumi delle tue serie.** Con l’accesso, Lesenest controlla ogni mattina sul nostro server se una serie di cui hai almeno due libri ha un nuovo volume uscito o annunciato. A tal fine la nostra funzione Supabase legge la tua biblioteca nella banca dati e interroga la Biblioteca nazionale tedesca e Open Library (punto 5) con titoli, autori e ISBN di singoli libri o il nome della serie, senza dati sulla tua persona. La serie a cui appartiene un libro viene memorizzata temporaneamente senza alcun legame con te. I nuovi volumi trovati vengono salvati nel tuo account finché non lo elimini; quelli nascosti restano salvati come nascosti per non ricomparire. L’avviso nell’app è attivo; puoi disattivarlo nel menu dell’account («Avviso nell’app»).

**Notifiche push (facoltative).** Solo se le attivi per un dispositivo nel menu dell’account e il browser ti ha chiesto il permesso, quel dispositivo riceve una notifica sui nuovi volumi, anche quando Lesenest è chiuso. Il browser crea a tal fine un indirizzo di ricezione presso il servizio push del suo produttore (Google per Chrome e Android, Apple per Safari e iPhone, Mozilla per Firefox, Microsoft per Edge), che salviamo con due chiavi nel tuo account. La notifica (nome della serie e titolo) viene recapitata cifrata tramite questo servizio, che non ne vede il contenuto ma solo che arriva una notifica. Cancelliamo l’indirizzo quando disattivi le notifiche, esci o elimini l’account. Puoi anche revocare il permesso nel browser.

## 8. Posizione (meteo attuale)

Nella stanza 3D puoi mostrare il meteo attuale del luogo in cui ti trovi. Solo quando lo scegli e acconsenti, il tuo browser chiede il permesso di usare la tua posizione. Lesenest arrotonda le coordinate a circa 10 km e invia solo questi valori arrotondati, direttamente dal tuo browser, al servizio meteo Open-Meteo (OpenMeteo GmbH, Svizzera). Open-Meteo riceve anche il tuo indirizzo IP; i suoi log del server vengono cancellati dopo 90 giorni: [condizioni e protezione dei dati](https://open-meteo.com/en/terms). Non salviamo la tua posizione, né sul tuo dispositivo né nel tuo account. Salviamo solo che hai scelto il meteo attuale. Puoi tornare in qualsiasi momento a un meteo fisso e revocare il permesso nel tuo browser.

## 9. Link a negozi e siti di lettura

L’app contiene link a Galaxus, Orell Füssli, Project Gutenberg e Internet Archive. La pagina del fornitore si apre solo quando clicchi un link, e si applica allora la sua informativa sulla privacy. Il titolo del libro o l’ISBN viene trasmesso al negozio come termine di ricerca.

## 10. Cookie e memoria locale

Lesenest non imposta cookie a fini di tracciamento o pubblicità. Nel localStorage del browser vengono salvati solo i dati necessari al funzionamento dell’app (biblioteca, impostazioni, accesso, suggerimenti di libri). Per questo non serve un banner dei cookie.

## 11. Comunicazione all’estero

Cloudflare, Supabase, Anthropic, Internet Archive e Project Gutenberg hanno sede negli USA. I dati della tua biblioteca si trovano a Zurigo. Per alcuni servizi non si può tuttavia escludere un accesso dagli USA o un trattamento in quel paese. Ove necessario, la comunicazione si basa sullo Swiss-U.S. o EU-U.S. Data Privacy Framework o sulle clausole contrattuali tipo della Commissione europea, riconosciute dall’IFPDT. Le richieste che avvii tu stesso/a (ricerca, link) vengono comunicate per eseguire la tua richiesta. Per Anthropic, la comunicazione si basa sulle clausole contrattuali tipo della Commissione europea con gli adeguamenti per la Svizzera, previste nell’accordo sul trattamento dei dati di Anthropic. Le notifiche push passano attraverso il servizio push del produttore del tuo browser (Google, Apple, Mozilla o Microsoft, USA); il loro contenuto è cifrato.

## 12. Basi giuridiche (RGPD)

Per gli utenti dell’UE il trattamento si basa su: il contratto di utilizzo dell’app per account e sincronizzazione (art. 6 par. 1 lett. b RGPD) e il nostro legittimo interesse a un servizio sicuro e funzionante per hosting, log di sicurezza e richieste ai cataloghi (art. 6 par. 1 lett. f RGPD). Per la fotocamera, la posizione e il riconoscimento con IA vale il tuo consenso nel browser (art. 6 par. 1 lett. a RGPD), revocabile in qualsiasi momento. Per i suggerimenti IA vale il tuo consenso esplicito nella finestra informativa (art. 6 par. 1 lett. a e art. 9 par. 2 lett. a RGPD), che puoi revocare in qualsiasi momento nel menu dell’account. I brevi testi scritti da un’IA si basano sul nostro legittimo interesse a offrire una descrizione di ogni libro (lett. f). L’avviso sui nuovi volumi si basa sul contratto d’uso dell’app (lett. b), le notifiche push sul tuo consenso (lett. a), che puoi revocare in qualsiasi momento nel menu dell’account o nel browser.

## 13. Durata di conservazione

Conserviamo i dati dell’account e la biblioteca finché il tuo account esiste. I log tecnici presso Cloudflare e Supabase vengono cancellati automaticamente dopo breve tempo, secondo le regole di questi fornitori. I dati nel localStorage restano sul tuo dispositivo finché non li cancelli.

## 14. I tuoi diritti

Hai il diritto di accedere ai tuoi dati, di farli rettificare o cancellare e di riceverli in un formato comune. Puoi opporti al trattamento e revocare un consenso in qualsiasi momento. Per farlo, scrivi all’indirizzo del punto 1.

Puoi inoltre presentare reclamo a un’autorità di controllo: in Svizzera all’[Incaricato federale della protezione dei dati e della trasparenza (IFPDT)](https://www.edoeb.admin.ch), nell’UE all’autorità del tuo paese di residenza.

## 15. Modifiche

Adattiamo questa informativa quando cambiano l’app o il diritto. Vale la versione pubblicata qui.
