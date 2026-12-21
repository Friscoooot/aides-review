# Business Aides de l'État

Application web installable (téléphone et ordinateur) qui recense les aides publiques aux entreprises, explique comment chacune fonctionne et comment en faire une activité, avec un suivi personnel et des notifications push.

- Front-end statique, sans framework ni build : `index.html`, `style.css`, `app.js`, `sync.js`, `sw.js`, `config.js`.
- Données : `data/aides.json` (mise à jour chaque matin par la veille automatique) et `data/playbooks.md` (guide pour démarrer).
- Coût pour l'entreprise aidée : chaque aide a un champ `cout_entreprise` = `{ "categorie": "aucun" | "partiel", "detail": "…" }`. `aucun` : l'entreprise touche l'aide sans rien débourser (prise en charge à 100 %, exonération, aide sur une dépense déjà faite). `partiel` : elle paie une part, avance la dépense, embauche ou rembourse un prêt. La veille doit remplir ce champ pour chaque nouvelle aide ; sans lui, l'aide n'a pas de badge et sort du filtre « Coût pour l'entreprise ».
- Comptes et suivi : Supabase (formule gratuite), inscriptions fermées, accès sur invitation, règles RLS (chacun ne voit que ses lignes).
- Notifications : Web Push (VAPID). GitHub Actions envoie les alertes à chaque mise à jour de la base, et les rappels de dates limites chaque matin.
- Hébergement : GitHub Pages (dépôt public, branche `main`).

## Mise en route

1. **Supabase** : créer un projet, ouvrir SQL Editor et exécuter `supabase/schema.sql`.
2. **Supabase > Authentication** :
   - Sign In / Providers > Email : désactiver « Allow new users to sign up ».
   - URL Configuration : Site URL = l'URL GitHub Pages exacte, avec le `/` final.
3. **`config.js`** : renseigner `SUPABASE_URL` et `SUPABASE_KEY` (clé publishable/anon, publique par conception).
4. **GitHub > Settings > Secrets and variables > Actions** : `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (clé secrète, à coller uniquement ici), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `APP_URL`.
5. **GitHub > Settings > Pages** : déployer depuis la branche `main`, dossier racine.

## Inviter quelqu'un

Supabase > Authentication > Users > « Invite user ». La personne reçoit un email, clique, choisit son mot de passe (10 caractères minimum) dans l'application.

## Mot de passe oublié

Sur l'écran de connexion, « Mot de passe oublié ? » envoie un lien de réinitialisation.

## Notifications sur téléphone

- Android : ouvrir l'application dans Chrome, page Alertes, « Activer les notifications ».
- iPhone (iOS 16.4 ou plus) : ouvrir dans Safari, Partager > « Sur l'écran d'accueil », ouvrir l'application depuis l'écran d'accueil, puis page Alertes.

## Tests

- `node tests/notify.test.mjs` : logique des notifications (détection des nouveautés, filtres, message).
- `tests/e2e.mjs` (Playwright) : chaque vue, recherche, suivi, filtre, guide, absence d'erreur JavaScript et de défilement horizontal, sur ordinateur (1440 px, thème sombre) et mobile (375 px, thème clair).

## Différences avec le prompt de référence « Compta »

- Pas de chiffrement de bout en bout des données : la base d'aides est publique, et le suivi personnel est protégé par les règles RLS.
- Pas de déconnexion automatique après 15 minutes : une notification doit pouvoir ouvrir l'application directement.
- Bibliothèques servies depuis `vendor/` plutôt que par CDN, pour fonctionner hors ligne.

## Supabase gratuit

Un projet gratuit se met en pause après 7 jours sans activité. Le workflow quotidien de rappels interroge la base chaque matin, ce qui le maintient actif.
