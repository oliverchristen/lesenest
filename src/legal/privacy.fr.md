# Déclaration de protection des données

État : 12 décembre 2026

Lesenest est une application web qui te permet de chercher des livres et de gérer ta propre bibliothèque. Nous traitons aussi peu de données personnelles que possible : pas de publicité, pas de suivi, pas d’outils d’analyse et pas de cookies à des fins marketing.

Cette déclaration suit la loi fédérale suisse sur la protection des données (LPD) et, dans la mesure où il s’applique, le règlement général européen sur la protection des données (RGPD).

## 1. Responsable

Oliver Christen, Suisse
E-mail : [lesenest@proton.me](mailto:lesenest@proton.me)

Pour toute question sur la protection des données ou pour exercer tes droits, écris à cette adresse.

## 2. Utilisation sans compte

Tu peux utiliser Lesenest sans compte. Ta bibliothèque (livres, étagères, statut de lecture) et tes réglages (langue de l’application, style de la pièce) sont alors enregistrés uniquement dans la mémoire de ton navigateur (localStorage) sur ton appareil. Ils ne nous sont pas transmis. Tu peux les supprimer à tout moment en effaçant les données du site dans ton navigateur.

## 3. Hébergement du site

Le site est fourni via Cloudflare Pages (Cloudflare, Inc., États-Unis). Lors de l’accès, Cloudflare traite des données techniquement nécessaires comme ton adresse IP, la date et l’heure, l’adresse consultée ainsi que des informations sur le navigateur et l’appareil, afin de fournir la page et de la protéger contre les attaques. Nous n’avons pas activé de statistiques de visite (Web Analytics) chez Cloudflare.

Plus d’informations : [déclaration de protection des données de Cloudflare](https://www.cloudflare.com/privacypolicy/)

## 4. Compte et synchronisation

Si tu crées un compte, ta bibliothèque est synchronisée sur tous tes appareils. Nous utilisons pour cela Supabase (Supabase, Inc., États-Unis). La base de données se trouve dans un centre de données à **Zurich, Suisse** (Amazon Web Services, région eu-central-2).

Nous traitons :

- ton adresse e-mail et un identifiant de compte interne,
- la date de l’inscription et des connexions ainsi que des données de journal techniques (p. ex. adresse IP) pour la sécurité de la connexion,
- le contenu de ta bibliothèque : informations sur les livres, étagères, statut de lecture et date d’ajout d’un livre.

**Connexion par lien e-mail :** pour te connecter, nous t’envoyons un lien à ton adresse e-mail. L’envoi est assuré par Supabase ou par un service d’e-mail que nous avons mandaté. Aucun mot de passe n’est enregistré.

**Données de connexion dans le navigateur :** pour que tu restes connecté·e, l’application enregistre un jeton de connexion dans le localStorage de ton navigateur, ainsi qu’une copie locale de ta bibliothèque pour qu’elle se charge rapidement.

**Protection d’accès :** chaque entrée de la base de données est liée à ton compte. La base de données n’autorise que les accès connectés avec ton compte.

**Suppression :** tu peux supprimer ton compte toi-même à tout moment (menu du compte → « Supprimer le compte »). Ton adresse e-mail, ton compte et toutes les entrées de ta bibliothèque sont alors supprimés immédiatement et définitivement. Les journaux techniques disparaissent à la fin de leur durée de conservation (chiffre 12). Tu peux aussi nous écrire (voir chiffre 1).

Plus d’informations : [déclaration de protection des données de Supabase](https://supabase.com/privacy)

## 5. Recherche de livres et couvertures

Quand tu cherches, ton navigateur envoie les termes de recherche directement à des catalogues de livres publics. Ces fournisseurs reçoivent ton adresse IP, la requête et des informations sur le navigateur :

- Open Library et Internet Archive (Internet Archive, États-Unis), aussi pour les couvertures et descriptions : [protection des données](https://archive.org/about/terms.php)
- Bibliothèque nationale allemande (Allemagne) : [protection des données](https://www.dnb.de/datenschutz)
- Project Gutenberg (Project Gutenberg Literary Archive Foundation, États-Unis), aussi pour les couvertures : [protection des données](https://www.gutenberg.org/policy/privacy_policy.html)

Ces requêtes ne passent pas par nos serveurs. Nous ne voyons pas tes termes de recherche.

## 6. Caméra (scanner ISBN et reconnaissance de couverture)

Si tu utilises le scanner de code-barres, ton navigateur demande l’autorisation d’utiliser la caméra. L’image est analysée uniquement sur ton appareil. Aucune image n’est enregistrée ni transmise. Seul l’ISBN reconnu est envoyé aux catalogues, comme une recherche normale (chiffre 5).

La reconnaissance de couverture fonctionne elle aussi entièrement sur ton appareil : une photo de la couverture est lue dans ton navigateur ; Lesenest fournit lui-même la reconnaissance de texte et ses données linguistiques, que ton navigateur met en cache. La photo n’est ni enregistrée ni transmise. Seuls le titre ou l’auteur lus sont envoyés aux catalogues comme recherche (chiffre 5).

Si la reconnaissance sur l’appareil ne trouve aucun titre, tu peux, une fois connecté et après confirmation, utiliser la reconnaissance par IA. Seulement dans ce cas, la photo (réduite) est envoyée via notre fonction Supabase à l’API d’Anthropic (Anthropic PBC, États-Unis), qui renvoie le titre et l’auteur. Nous n’enregistrons pas la photo, seulement l’heure de la demande pour appliquer une limite quotidienne (supprimée après deux jours). Anthropic n’utilise pas les données de l’API pour l’entraînement et supprime les entrées et sorties dans les 30 jours : [protection des données chez Anthropic](https://privacy.claude.com).

## 7. Position (météo actuelle)

Dans la salle 3D, tu peux afficher la météo actuelle de l’endroit où tu te trouves. Ce n’est que lorsque tu le choisis et que tu acceptes que ton navigateur demande l’autorisation d’utiliser ta position. Lesenest arrondit les coordonnées à environ 10 km et envoie uniquement ces valeurs arrondies, directement depuis ton navigateur, au service météo Open-Meteo (OpenMeteo GmbH, Suisse). Open-Meteo reçoit aussi ton adresse IP ; ses journaux serveur sont supprimés après 90 jours : [conditions et protection des données](https://open-meteo.com/en/terms). Nous n’enregistrons pas ta position, ni sur ton appareil ni dans ton compte. Nous enregistrons seulement que tu as choisi la météo actuelle. Tu peux à tout moment revenir à une météo fixe et retirer l’autorisation dans ton navigateur.

## 8. Liens vers des boutiques et des sites de lecture

L’application contient des liens vers Galaxus, Orell Füssli, Project Gutenberg et l’Internet Archive. La page du fournisseur ne s’ouvre que lorsque tu cliques sur un lien, et sa déclaration de protection des données s’applique alors. Le titre du livre ou l’ISBN est transmis à la boutique comme terme de recherche.

## 9. Cookies et stockage local

Lesenest ne place pas de cookies à des fins de suivi ou de publicité. Seules les données nécessaires au fonctionnement de l’application sont enregistrées dans le localStorage de ton navigateur (bibliothèque, réglages, connexion). C’est pourquoi aucune bannière de cookies n’est nécessaire.

## 10. Communication à l’étranger

Cloudflare, Supabase, Anthropic, Internet Archive et Project Gutenberg ont leur siège aux États-Unis. Tes données de bibliothèque se trouvent à Zurich. Pour certains services, un accès depuis les États-Unis ou un traitement là-bas ne peut toutefois pas être exclu. Si nécessaire, la communication repose sur le Swiss-U.S. ou EU-U.S. Data Privacy Framework ou sur les clauses contractuelles types de la Commission européenne, reconnues par le PFPDT. Les requêtes que tu déclenches toi-même (recherche, liens) sont communiquées pour exécuter ta demande.

## 11. Bases légales (RGPD)

Pour les utilisateurs et utilisatrices de l’UE, le traitement repose sur : le contrat d’utilisation de l’application pour le compte et la synchronisation (art. 6, par. 1, let. b RGPD), ainsi que notre intérêt légitime à une offre sûre et fonctionnelle pour l’hébergement, les journaux de sécurité et les requêtes aux catalogues (art. 6, par. 1, let. f RGPD). Pour la caméra, la position et la reconnaissance par IA, ton consentement dans le navigateur s’applique (art. 6, par. 1, let. a RGPD), que tu peux révoquer à tout moment.

## 12. Durée de conservation

Nous conservons les données du compte et la bibliothèque tant que ton compte existe. Les journaux techniques chez Cloudflare et Supabase sont supprimés automatiquement après une courte période, selon les règles de ces fournisseurs. Les données du localStorage restent sur ton appareil jusqu’à ce que tu les supprimes.

## 13. Tes droits

Tu as le droit d’accéder à tes données, de les faire rectifier ou supprimer et de les recevoir dans un format courant. Tu peux t’opposer au traitement et révoquer un consentement à tout moment. Pour cela, écris à l’adresse du chiffre 1.

Tu peux aussi déposer une plainte auprès d’une autorité de surveillance : en Suisse auprès du [Préposé fédéral à la protection des données et à la transparence (PFPDT)](https://www.edoeb.admin.ch), dans l’UE auprès de l’autorité de ton pays de résidence.

## 14. Modifications

Nous adaptons cette déclaration lorsque l’application ou le droit change. La version publiée ici fait foi.
