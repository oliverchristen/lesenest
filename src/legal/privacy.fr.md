# Déclaration de protection des données

État : 28 décembre 2026

Lesenest est une application web qui te permet de chercher des livres et de gérer ta propre bibliothèque. Nous traitons aussi peu de données personnelles que possible : pas de publicité, pas de suivi, pas d’outils d’analyse et pas de cookies à des fins marketing.

Cette déclaration suit la loi fédérale suisse sur la protection des données (LPD) et, dans la mesure où il s’applique, le règlement général européen sur la protection des données (RGPD).

## 1. Responsable

Oliver Christen, Suisse
E-mail : [lesenest@proton.me](mailto:lesenest@proton.me)

Pour toute question sur la protection des données ou pour exercer tes droits, écris à cette adresse.

## 2. Utilisation sans compte

Tu peux utiliser Lesenest sans compte. Ta bibliothèque (livres, étagères, statut de lecture) et tes réglages (langue de l’application, style de la pièce) sont alors enregistrés uniquement dans la mémoire de ton navigateur (localStorage) sur ton appareil. Ils ne nous sont pas transmis. Si tu ajoutes ta propre photo comme couverture d’un livre, elle est elle aussi enregistrée uniquement dans la mémoire de ton navigateur (IndexedDB). Tu peux les supprimer à tout moment en effaçant les données du site dans ton navigateur.

## 3. Hébergement du site

Le site est fourni via Cloudflare Pages (Cloudflare, Inc., États-Unis). Lors de l’accès, Cloudflare traite des données techniquement nécessaires comme ton adresse IP, la date et l’heure, l’adresse consultée ainsi que des informations sur le navigateur et l’appareil, afin de fournir la page et de la protéger contre les attaques. Nous n’avons pas activé de statistiques de visite (Web Analytics) chez Cloudflare.

Plus d’informations : [déclaration de protection des données de Cloudflare](https://www.cloudflare.com/privacypolicy/)

## 4. Compte et synchronisation

Si tu crées un compte, ta bibliothèque est synchronisée sur tous tes appareils. Nous utilisons pour cela Supabase (Supabase, Inc., États-Unis). La base de données se trouve dans un centre de données à **Zurich, Suisse** (Amazon Web Services, région eu-central-2).

Nous traitons :

- ton adresse e-mail et un identifiant de compte interne,
- la date de l’inscription et des connexions ainsi que des données de journal techniques (p. ex. adresse IP) pour la sécurité de la connexion,
- le contenu de ta bibliothèque : informations sur les livres, étagères, statut de lecture, date d’ajout d’un livre et tes propres photos ajoutées comme couvertures (réduites et sans le lieu de prise de vue). Toi seul·e vois ces photos. Si tu retires une photo ou son livre, la photo est supprimée.

**Connexion par lien e-mail :** pour te connecter, nous t’envoyons un lien à ton adresse e-mail. L’envoi est assuré par Supabase ou par un service d’e-mail que nous avons mandaté. Aucun mot de passe n’est enregistré.

**Données de connexion dans le navigateur :** pour que tu restes connecté·e, l’application enregistre un jeton de connexion dans le localStorage de ton navigateur, ainsi qu’une copie locale de ta bibliothèque pour qu’elle se charge rapidement.

**Protection d’accès :** chaque entrée de la base de données est liée à ton compte. La base de données n’autorise que les accès connectés avec ton compte.

**Suppression :** tu peux supprimer ton compte toi-même à tout moment (menu du compte → « Supprimer le compte »). Ton adresse e-mail, ton compte et toutes les entrées de ta bibliothèque sont alors supprimés immédiatement et définitivement. Les journaux techniques disparaissent à la fin de leur durée de conservation (chiffre 13). Tu peux aussi nous écrire (voir chiffre 1).

Plus d’informations : [déclaration de protection des données de Supabase](https://supabase.com/privacy)

## 5. Recherche de livres et couvertures

Quand tu cherches, ton navigateur envoie les termes de recherche directement à des catalogues de livres publics. Ces fournisseurs reçoivent ton adresse IP, la requête et des informations sur le navigateur :

- Open Library et Internet Archive (Internet Archive, États-Unis), aussi pour les couvertures et descriptions : [protection des données](https://archive.org/about/terms.php)
- Bibliothèque nationale allemande (Allemagne) : [protection des données](https://www.dnb.de/datenschutz)
- Bibliothèque nationale suisse (catalogue Helveticat, hébergé par Ex Libris en Allemagne), uniquement pour la recherche de livres en romanche : [protection des données](https://www.nb.admin.ch/en/data-protection)
- Project Gutenberg (Project Gutenberg Literary Archive Foundation, États-Unis), aussi pour les couvertures : [protection des données](https://www.gutenberg.org/policy/privacy_policy.html)

S’il manque le nombre de pages d’un livre de ta bibliothèque, ton navigateur le demande en arrière-plan aux mêmes catalogues. Ils reçoivent le numéro de catalogue, l’ISBN ou le titre et l’auteur du livre. L’application note dans le localStorage de ton navigateur les livres pour lesquels aucun nombre de pages n’a été trouvé. Pour qu’un livre s’ouvre tout de suite avec son texte, ton navigateur demande en arrière-plan à Open Library les descriptions des livres affichés et de ceux de ta bibliothèque, avec leur numéro de catalogue ou leur ISBN, et les conserve jusqu’à 60 jours dans le localStorage. S’il n’y a pas de description, il demande à notre base de données un court texte déjà enregistré (voir ci-dessous).

Si un livre allemand n’a pas de description en allemand, ton navigateur cherche un texte allemand auprès de la Bibliothèque nationale allemande, avec le titre et l’auteur, quand tu ouvres les détails du livre, et affiche un lien vers ce texte. Si tu traduis une description dans l’app, cela se fait sur ton appareil avec la fonction de traduction de ton navigateur. La première fois, le navigateur télécharge pour cela un module linguistique auprès de son éditeur.

Ces requêtes ne passent pas par nos serveurs. Nous ne voyons pas tes termes de recherche.

**Courts textes rédigés par une IA.** Si un livre n’a pas de description dans sa langue, l’app affiche un court texte rédigé par une IA et signalé comme tel. Pour cela, quand tu ouvres les détails du livre, ton navigateur demande à notre base de données (Supabase, chiffre 4) un texte enregistré, avec le titre, l’auteur et la langue du livre. S’il n’y en a pas encore et que tu es connecté, notre fonction Supabase envoie le titre, l’auteur et la langue de ce seul livre à l’API d’Anthropic (Anthropic PBC, États-Unis), qui rédige le texte. Ton nom, ton adresse e-mail et ton identifiant de compte ne sont pas transmis à Anthropic. Nous enregistrons le texte pour tout le monde, sans lien avec toi. Avec ton compte, nous n’enregistrons que l’heure de la demande, pas le livre, pour appliquer une limite quotidienne (supprimée au plus tard lors de la première demande après deux jours). Anthropic n’utilise pas les données de l’API pour l’entraînement et supprime les entrées et sorties dans les 30 jours, sauf en cas de violation de ses règles d’utilisation : [protection des données chez Anthropic](https://privacy.claude.com).

## 6. Caméra (scanner ISBN et reconnaissance de couverture)

Si tu utilises le scanner de code-barres, ton navigateur demande l’autorisation d’utiliser la caméra. L’image est analysée uniquement sur ton appareil. Aucune image n’est enregistrée ni transmise. Seul l’ISBN reconnu est envoyé aux catalogues, comme une recherche normale (chiffre 5).

Sans IA, la reconnaissance de couverture fonctionne elle aussi entièrement sur ton appareil : une photo de la couverture est lue dans ton navigateur ; Lesenest fournit lui-même la reconnaissance de texte et ses données linguistiques, que ton navigateur met en cache. La photo n’est ni enregistrée ni transmise. Seuls le titre ou l’auteur lus sont envoyés aux catalogues comme recherche (chiffre 5).

Une fois connecté, tu peux utiliser à la place la reconnaissance par IA. À la première photo, l’app demande si les couvertures doivent désormais être lues par IA ; si tu acceptes, cela vaut sur cet appareil jusqu’à ce que tu le désactives dans le scanner (« Désactiver la reconnaissance par IA »). Sans cet accord, tu peux utiliser l’IA pour une seule photo quand la reconnaissance sur l’appareil ne trouve aucun titre. Seulement dans ces cas, la photo (réduite) est envoyée via notre fonction Supabase à l’API d’Anthropic (Anthropic PBC, États-Unis), qui renvoie le titre et l’auteur. Nous n’enregistrons pas la photo, seulement l’heure de la demande pour appliquer une limite quotidienne (supprimée après deux jours). Anthropic n’utilise pas les données de l’API pour l’entraînement et supprime les entrées et sorties dans les 30 jours : [protection des données chez Anthropic](https://privacy.claude.com).

## 7. Suggestions de livres

**Suggestions du catalogue.** Sur la page d’accueil, Lesenest affiche sous « Pour toi » des livres qui correspondent à ta bibliothèque. Pour cela, l’app analyse ta bibliothèque dans ton navigateur et n’envoie que quelques noms d’auteurs et thèmes, sous forme de recherches ordinaires, directement à Open Library (Internet Archive, États-Unis), comme lors d’une recherche (chiffre 5). Aucun compte, aucun identifiant et aucune information sur ta personne ne sont transmis. Si tu as moins de trois livres, la rangée montre des classiques appréciés, à lire gratuitement. Quand tu ouvres un livre pour lequel il n’y a pas de choix d’une IA, l’app cherche de la même manière des livres similaires : avec le titre, l’auteur et les thèmes de ce livre auprès d’Open Library et, pour les livres allemands, avec le titre et l’auteur des résultats auprès de la Bibliothèque nationale allemande. Les suggestions sont mises en cache dans le localStorage de ton navigateur.

**Livres similaires choisis par une IA.** Quand tu ouvres un livre, une IA choisit des livres similaires ; la rangée est signalée comme telle. Pour cela, ton navigateur demande à notre base de données (Supabase, chiffre 4) un choix enregistré, avec le titre, l’auteur et la langue du livre. S’il n’y en a pas encore et que tu es connecté, notre fonction Supabase envoie le titre, l’auteur et la langue de ce seul livre à l’API d’Anthropic (Anthropic PBC, États-Unis), qui indique des livres similaires. Ton nom, ton adresse e-mail et ton identifiant de compte ne sont pas transmis à Anthropic. Nous enregistrons le choix pour tout le monde, sans lien avec toi. Avec ton compte, nous n’enregistrons que l’heure de la demande, pas le livre, pour appliquer une limite quotidienne (supprimée au plus tard lors de la première demande après deux jours). Ton navigateur recherche ensuite les livres indiqués auprès d’Open Library et de la Bibliothèque nationale allemande (chiffre 5). Pour Anthropic, les mêmes règles valent que pour les courts textes.

**Suggestions IA (facultatives).** Une fois connecté, tu peux activer des suggestions plus personnelles avec une courte explication. Elles restent désactivées tant que tu n’as pas donné ton accord exprès dans la fenêtre d’information et confirmé avoir au moins 18 ans. L’app envoie alors, au maximum une fois par jour, les titres et auteurs de ta bibliothèque (les 150 livres les plus récents) via notre fonction Supabase à l’API d’Anthropic (Anthropic PBC, États-Unis), qui renvoie des suggestions avec explication. Ton nom, ton adresse e-mail et ton identifiant de compte ne sont pas transmis à Anthropic. Ton navigateur recherche ensuite les titres suggérés sur Open Library pour afficher les couvertures (chiffre 5). Nous n’enregistrons ni tes titres ni les suggestions sur notre serveur, seulement l’heure de la demande pour appliquer une limite quotidienne (supprimée après deux jours), ainsi que ton consentement daté dans ton compte. Les suggestions du jour sont conservées dans le localStorage de ton navigateur. Anthropic n’utilise pas les données de l’API pour l’entraînement et supprime les entrées et sorties dans les 30 jours, sauf en cas de violation de ses règles d’utilisation : [protection des données chez Anthropic](https://privacy.claude.com).

Une liste de lecture peut révéler des opinions personnelles, la religion ou la santé. C’est pourquoi nous ne l’utilisons pour les suggestions IA qu’avec ton consentement exprès. Tu peux le retirer à tout moment dans le menu du compte (« Désactiver les suggestions IA »). Ensuite, plus aucun titre n’est transmis et les suggestions sur cet appareil sont supprimées.

**Suggestions écartées.** Si tu écartes une suggestion (×), Lesenest ne propose plus ce livre. Pour cela, nous enregistrons le titre, l’auteur et l’heure : sans compte uniquement dans le localStorage de ton navigateur, avec un compte dans ton compte, jusqu’à ce que tu le supprimes. Si tu as activé les suggestions IA, les titres et auteurs écartés le plus récemment (100 au maximum) sont aussi envoyés, pour que l’IA ne les propose plus.

**Protection de la jeunesse.** Lesenest ne suggère jamais de livres dont les thèmes indiquent un contenu érotique ou sexuellement explicite. Dans les résultats de recherche, ils sont masqués par défaut ; tu peux les afficher sur ton appareil. Les suggestions IA sont réservées aux personnes de 18 ans ou plus.

**Nouveaux tomes de tes séries.** Une fois connecté·e, Lesenest vérifie chaque matin sur notre serveur si une série dont tu possèdes au moins deux livres a un nouveau tome paru ou annoncé. Pour cela, notre fonction Supabase lit ta bibliothèque dans la base de données et interroge la Bibliothèque nationale allemande et Open Library (chiffre 5) avec les titres, auteurs et ISBN de certains livres ou le nom de la série, sans aucune information sur ta personne. La série à laquelle appartient un livre est mise en cache sans lien avec toi. Les nouveaux tomes trouvés sont enregistrés dans ton compte jusqu’à sa suppression ; ceux que tu masques restent enregistrés comme masqués pour ne pas revenir. L’avis dans l’app est activé ; tu peux le désactiver dans le menu du compte (« Avis dans l’app »).

**Notifications push (facultatives).** Ce n’est que si tu les actives pour un appareil dans le menu du compte et que ton navigateur t’a demandé l’autorisation que cet appareil reçoit une notification sur les nouveaux tomes, même lorsque Lesenest est fermé. Ton navigateur crée pour cela une adresse de réception auprès du service push de son fabricant (Google pour Chrome et Android, Apple pour Safari et iPhone, Mozilla pour Firefox, Microsoft pour Edge), que nous enregistrons avec deux clés dans ton compte. La notification (nom de la série et titre) est remise chiffrée par ce service ; il n’en voit pas le contenu, seulement qu’une notification arrive. Nous supprimons l’adresse quand tu désactives les notifications, te déconnectes ou supprimes ton compte. Tu peux aussi retirer l’autorisation dans ton navigateur.

## 8. Position (météo actuelle)

Dans la salle 3D, tu peux afficher la météo actuelle de l’endroit où tu te trouves. Ce n’est que lorsque tu le choisis et que tu acceptes que ton navigateur demande l’autorisation d’utiliser ta position. Lesenest arrondit les coordonnées à environ 10 km et envoie uniquement ces valeurs arrondies, directement depuis ton navigateur, au service météo Open-Meteo (OpenMeteo GmbH, Suisse). Open-Meteo reçoit aussi ton adresse IP ; ses journaux serveur sont supprimés après 90 jours : [conditions et protection des données](https://open-meteo.com/en/terms). Nous n’enregistrons pas ta position, ni sur ton appareil ni dans ton compte. Nous enregistrons seulement que tu as choisi la météo actuelle. Tu peux à tout moment revenir à une météo fixe et retirer l’autorisation dans ton navigateur.

## 9. Liens vers des boutiques et des sites de lecture

L’application contient des liens vers Galaxus, Orell Füssli, Project Gutenberg et l’Internet Archive. La page du fournisseur ne s’ouvre que lorsque tu cliques sur un lien, et sa déclaration de protection des données s’applique alors. Le titre du livre ou l’ISBN est transmis à la boutique comme terme de recherche.

## 10. Cookies et stockage local

Lesenest ne place pas de cookies à des fins de suivi ou de publicité. Seules les données nécessaires au fonctionnement de l’application sont enregistrées dans le localStorage de ton navigateur (bibliothèque, réglages, connexion, suggestions de livres). C’est pourquoi aucune bannière de cookies n’est nécessaire.

## 11. Communication à l’étranger

Cloudflare, Supabase, Anthropic, Internet Archive et Project Gutenberg ont leur siège aux États-Unis. Tes données de bibliothèque se trouvent à Zurich. Pour certains services, un accès depuis les États-Unis ou un traitement là-bas ne peut toutefois pas être exclu. Si nécessaire, la communication repose sur le Swiss-U.S. ou EU-U.S. Data Privacy Framework ou sur les clauses contractuelles types de la Commission européenne, reconnues par le PFPDT. Les requêtes que tu déclenches toi-même (recherche, liens) sont communiquées pour exécuter ta demande. Pour Anthropic, la communication repose sur les clauses contractuelles types de la Commission européenne avec les adaptations pour la Suisse, prévues dans l’accord de traitement des données d’Anthropic. Les notifications push passent par le service push du fabricant de ton navigateur (Google, Apple, Mozilla ou Microsoft, États-Unis) ; leur contenu est chiffré.

## 12. Bases légales (RGPD)

Pour les utilisateurs et utilisatrices de l’UE, le traitement repose sur : le contrat d’utilisation de l’application pour le compte et la synchronisation (art. 6, par. 1, let. b RGPD), ainsi que notre intérêt légitime à une offre sûre et fonctionnelle pour l’hébergement, les journaux de sécurité et les requêtes aux catalogues (art. 6, par. 1, let. f RGPD). Pour la caméra, la position et la reconnaissance par IA, ton consentement dans le navigateur s’applique (art. 6, par. 1, let. a RGPD), que tu peux révoquer à tout moment. Pour les suggestions IA, ton consentement exprès dans la fenêtre d’information s’applique (art. 6, par. 1, let. a et art. 9, par. 2, let. a RGPD) ; tu peux le retirer à tout moment dans le menu du compte. Les courts textes rédigés par une IA reposent sur notre intérêt légitime à proposer une description de chaque livre (let. f). L’avis sur les nouveaux tomes repose sur le contrat d’utilisation de l’app (let. b), les notifications push sur ton consentement (let. a), que tu peux retirer à tout moment dans le menu du compte ou dans ton navigateur.

## 13. Durée de conservation

Nous conservons les données du compte et la bibliothèque tant que ton compte existe. Les journaux techniques chez Cloudflare et Supabase sont supprimés automatiquement après une courte période, selon les règles de ces fournisseurs. Les données du localStorage restent sur ton appareil jusqu’à ce que tu les supprimes.

## 14. Tes droits

Tu as le droit d’accéder à tes données, de les faire rectifier ou supprimer et de les recevoir dans un format courant. Tu peux t’opposer au traitement et révoquer un consentement à tout moment. Pour cela, écris à l’adresse du chiffre 1.

Tu peux aussi déposer une plainte auprès d’une autorité de surveillance : en Suisse auprès du [Préposé fédéral à la protection des données et à la transparence (PFPDT)](https://www.edoeb.admin.ch), dans l’UE auprès de l’autorité de ton pays de résidence.

## 15. Modifications

Nous adaptons cette déclaration lorsque l’application ou le droit change. La version publiée ici fait foi.
