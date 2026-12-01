# Refonte visuelle CampMenu — design

Date : 2026-12-01. Validé par le user (« ok pour tout, vas-y »). Branche `dev`, recette sur `campmenu-dev`.

## Intention

Rendre CampMenu évident à utiliser, moderne et agréable **sans changer le fonctionnement** :
mêmes routes, mêmes appels API, mêmes données. Points de friction remontés par le user :
gestion des listes, création, remplissage des formulaires.

Hypothèse d'usage : l'organisateur prépare sur ordinateur, les participants consultent / votent
sur téléphone. Les deux sont de première classe.

## Non-objectifs

- Aucun changement backend, aucun nouvel endpoint, aucun changement de schéma.
- Ne pas toucher à l'écriture automatique `PUT …/consumption` de l'onglet courses, ni à l'onglet
  « list1_tmp » (hors périmètre, en attente d'avis du user).
- Ne pas retirer de fonction : 13 palettes, thème clair/sombre/auto, mode daltonien, i18n fr/en, PWA.

## Comportements ajoutés (validés)

- Ajout de recette par toucher (« + » dans une case de la grille des menus → recherche) en plus du
  glisser-déposer. Même API que le drop.
- Toast après action ; « Annuler » sur suppression quand on peut recréer l'élément côté front.
- Fenêtres natives `prompt/confirm/alert` remplacées par `useDialog()` (composant maison).
- Champs numériques des listes : enregistrement au `blur` / Entrée, plus à chaque frappe.

## Identité

Sujet : séjours entre amis (montagne, pistes, apéro, chalet). Le carnet pratique d'une bande
d'amis, pas une brochure de station.

- **Élément signature unique** : l'en-tête d'événement façon *forfait* (ticket) — nom en
  Bricolage, dates en gros chiffres, nombre de personnes, encoche découpée sur le bord. Tout le
  reste est calme.
- Couleurs de marque toujours via `--brand` / `--accent` (palettes utilisateur). Défaut :
  bleu piste `#1D5FD1` + accent balise `#E5484D`.
- Neutres froids légèrement verdis (neige / ardoise), pas de crème, pas de noir teinté décoratif.

| Token | Clair | Sombre |
|---|---|---|
| `--surface` | `#F1F4F3` | `#0F1513` |
| `--card` | `#FFFFFF` | `#171F1C` |
| `--sunken` | `#E8EDEB` | `#0B100E` |
| `--border` | `#D9E0DD` | `#29332F` |
| `--muted` | `#56635D` | `#97A49E` |
| `--fg` | `#16201C` | `#E7EDEA` |

Typo : `font-display` = Bricolage Grotesque Variable (titres, chiffres clés) ;
`font-sans` = Atkinson Hyperlegible Next Variable (tout le reste). Chiffres : `tabular-nums`.
Échelle : 13 / 15 (base) / 17 / 20 / 26 / 34 px.

Rayons hiérarchisés : champ/bouton 10 px, carte 16 px, feuille (modal) 22 px.
Ombre seulement sur ce qui flotte (modal, menu, toast, barre du bas).

## Composants partagés (src/components/ui/)

- Classes CSS (`index.css`) : `.btn`, `.btn-primary`, `.btn-ghost`, `.btn-quiet`, `.btn-danger`,
  `.btn-icon`, `.card`, `.input`, `.label`, `.hint`, `.field-error`, `.chip`, `.section-title`,
  `.page-title`, `.tnum`.
- `Field` (libellé au-dessus, aide en une ligne, erreur sous le champ).
- `Modal` : feuille plein écran sur mobile (< 640 px), centrée sur desktop ; prop `footer`
  pour les boutons d'action (bouton principal à droite, libellé = action exacte).
- `useDialog()` : `confirm({title, message, confirmLabel, danger})`, `prompt({title, label, initial})`
  → Promises.
- `useToast()` : `toast(message, {undo?})`.
- `Menu` (⋯) : menu déroulant accessible.
- `EmptyState` : icône, phrase, action.

## Règles de rédaction

Sentence case, verbes d'action précis (« Créer l'événement », pas « Valider »), même mot de
l'action au toast (« Produit ajouté »). Pas de libellés en MAJUSCULES, pas d'eyebrow décoratif.
Toute nouvelle chaîne passe par i18n (fr + en) dans `src/i18n-extra/<zone>.ts`.

## Navigation

- Desktop : barre du haut (logo, liens texte avec indicateur souligné, cloche, menu compte).
- Mobile : barre du haut fine (logo, cloche, compte) + barre d'onglets en bas
  (Événements, Recettes, Listes, Profil, Plus → Cocktails, Admin, Déconnexion).
- Événement actif : rappel compact avec bouton retour.

## Captures

`scratchpad/shots/tool/shoot.mjs` (lecture seule, mutations bloquées) : `before/` vs `after/`.
