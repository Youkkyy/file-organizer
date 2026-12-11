---
name: Organiseur de Fichiers
description: Application de bureau Windows qui range les fichiers d'un dossier dans des boîtes de rangement, en un clic et de façon réversible.
colors:
  paper-bg: "light-dark(#f7f4ee, #181613)"
  surface: "light-dark(#ffffff, #22201c)"
  surface-sunken: "light-dark(#fbf9f5, #1d1b18)"
  surface-hover: "light-dark(#f1ede5, #2e2b26)"
  border: "light-dark(#e4dfd5, #3b3731)"
  border-strong: "light-dark(#8c8477, #857d71)"
  ink: "light-dark(#27231d, #f2eee7)"
  ink-soft: "light-dark(#504a40, #c9c2b7)"
  ink-muted: "light-dark(#665f53, #aca497)"
  ink-on-strong: "light-dark(#ffffff, #17142e)"
  primary: "light-dark(#4c43d4, #b3b0ff)"
  primary-hover: "light-dark(#3a32b0, #cdcbff)"
  accent-ink: "light-dark(#4239c0, #c1bfff)"
  accent-tint: "light-dark(#ecebfc, #2c2952)"
  focus: "light-dark(#4c43d4, #b3b0ff)"
  danger: "light-dark(#b42a1f, #ff9f93)"
  danger-hover: "light-dark(#8e2018, #ffbcb3)"
  danger-tint: "light-dark(#fbe9e6, #45221d)"
  success: "light-dark(#1f6b3a, #8fd7a1)"
  success-tint: "light-dark(#e2f2e6, #1c3625)"
  selection: "light-dark(#d9d6fa, #423d86)"
  box-mustard-tint: "light-dark(#fbefc9, #3d3317)"
  box-mustard-ink: "light-dark(#6b4e00, #f0d488)"
  box-blue-tint: "light-dark(#e0edfb, #1c2f45)"
  box-blue-ink: "light-dark(#1c4f86, #a9cdf5)"
  box-green-tint: "light-dark(#def3e3, #1c3526)"
  box-green-ink: "light-dark(#1f6238, #a5dfb3)"
  box-brick-tint: "light-dark(#fde5de, #42261f)"
  box-brick-ink: "light-dark(#8a3320, #f5b9a9)"
  box-violet-tint: "light-dark(#efe6fa, #312745)"
  box-violet-ink: "light-dark(#5a3a8c, #d1baf5)"
  box-teal-tint: "light-dark(#daf2ef, #193634)"
  box-teal-ink: "light-dark(#17605b, #9cdfd9)"
  box-orange-tint: "light-dark(#fde8d3, #402b17)"
  box-orange-ink: "light-dark(#8a4708, #f5c18c)"
  box-rose-tint: "light-dark(#fbe3ec, #40222f)"
  box-rose-ink: "light-dark(#8a2c55, #f5b3cd)"
typography:
  display:
    fontFamily: "Segoe UI Variable Display, Segoe UI Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Segoe UI Variable Display, Segoe UI Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 650
    lineHeight: 1.3
  title:
    fontFamily: "Segoe UI Variable Text, Segoe UI Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 650
    lineHeight: 1.3
  card-title:
    fontFamily: "Segoe UI Variable Text, Segoe UI Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 650
    lineHeight: 1.3
  body:
    fontFamily: "Segoe UI Variable Text, Segoe UI Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Segoe UI Variable Text, Segoe UI Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.2
  small:
    fontFamily: "Segoe UI Variable Text, Segoe UI Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    fontFeature: "tnum"
  micro:
    fontFamily: "Segoe UI Variable Text, Segoe UI Variable, Segoe UI, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 650
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.ink-on-strong}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 14px"
    height: "34px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 14px"
    height: "34px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-hover}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 14px"
  button-ghost-hover:
    backgroundColor: "{colors.surface-hover}"
  button-ghost-danger:
    backgroundColor: "transparent"
    textColor: "{colors.danger}"
    rounded: "{rounded.sm}"
  button-ghost-danger-hover:
    backgroundColor: "{colors.danger-tint}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.ink-on-strong}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 14px"
    height: "34px"
  button-danger-hover:
    backgroundColor: "{colors.danger-hover}"
  button-disabled:
    backgroundColor: "{colors.surface-hover}"
    textColor: "{colors.ink-muted}"
  extension-checkbox-checked:
    backgroundColor: "{colors.accent-tint}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.pill}"
  button-icon:
    backgroundColor: "transparent"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.sm}"
    size: "34px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "7px 12px"
    height: "36px"
  folder-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "{spacing.3}"
  instance-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "{spacing.4}"
  box-swatch:
    backgroundColor: "{colors.box-blue-tint}"
    textColor: "{colors.box-blue-ink}"
    rounded: "{rounded.sm}"
    size: "36px"
  extension-tag:
    backgroundColor: "{colors.box-blue-tint}"
    textColor: "{colors.box-blue-ink}"
    typography: "{typography.small}"
    rounded: "{rounded.pill}"
    padding: "1px 8px"
  status-active:
    backgroundColor: "{colors.success-tint}"
    textColor: "{colors.success}"
    typography: "{typography.micro}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  status-progress:
    backgroundColor: "{colors.accent-tint}"
    textColor: "{colors.accent-ink}"
    typography: "{typography.micro}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  status-error:
    backgroundColor: "{colors.danger-tint}"
    textColor: "{colors.danger}"
    typography: "{typography.micro}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  modal:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    width: "min(640px, calc(100vw - 48px))"
  modal-narrow:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    width: "min(440px, calc(100vw - 48px))"
  modal-actions:
    backgroundColor: "{colors.surface-sunken}"
    padding: "12px 24px"
  notification:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "12px 12px 12px 16px"
    width: "min(400px, calc(100vw - 48px))"
  dialog-message-error:
    backgroundColor: "{colors.danger-tint}"
    textColor: "{colors.danger}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
---

# Design System: Organiseur de Fichiers

## Overview

**Creative North Star: "L'établi de tri"**

Un plan de travail chaleureux, posé sur un papier crème le jour et un brun nuit le soir. Chaque boîte de rangement est un bac reconnaissable à sa teinte pastel ; un indigo de marque désigne l'action à faire, la sélection et le focus ; tout le reste est en encre brun-noir sur neutres chauds. Une seule action pleine par zone dit quoi faire : Ranger.

Surface de type Operate : outil quotidien pour grand public Windows, peu technique. La densité est moyenne, la police est celle du système (Segoe UI Variable), les contrôles ressemblent à ce que Windows 11 fait déjà. L'expression passe par la palette de bacs, les icônes au trait et la hiérarchie, jamais par des effets. L'app range, elle ne réclame pas l'attention.

Le thème suit Windows par défaut. Chaque couleur est une paire `light-dark()` ; le mode sombre n'est pas une variante dérivée mais une seconde moitié de chaque token, contrôlée au même endroit.

**Key Characteristics:**
- Trois colonnes tenues dans la fenêtre : boîtes, emplacements, actions rapides.
- Huit teintes de bacs (`.hue-0` à `.hue-7`), attribuées par identifiant de boîte, portées uniquement par la pastille et les étiquettes d'extension.
- Bouton plein indigo réservé à l'action principale ; rouge confiné aux actions destructives.
- Icônes SVG au trait 1.75 depuis un sprite unique, jamais d'emoji.
- Tutoiement, phrases courtes, casse de phrase partout.

## Colors

Neutres chauds (papier crème le jour, brun nuit le soir), un indigo de marque assumé pour l'action, la sélection et le focus, et huit teintes pastel réservées aux boîtes. Chaleureux sans être criard : la couleur vive reste rare, donc lisible.

### Primary
- **Indigo de tri** (`light-dark(#4c43d4, #b3b0ff)`) : fond du bouton Ranger, du bouton de création, de l'interrupteur activé et du logo carré de l'en-tête. Texte `ink-on-strong` (`light-dark(#ffffff, #17142e)`). En sombre l'indigo s'éclaircit et porte un texte indigo très sombre.
- **Indigo survolé** (`light-dark(#3a32b0, #cdcbff)`) : survol du bouton primaire.
- **Encre indigo** (`light-dark(#4239c0, #c1bfff)`) sur **voile indigo** (`light-dark(#ecebfc, #2c2952)`) : puce d'extension cochée, statuts Rangement en cours et Restauration en cours, notification d'info, survol de la carte Nouvelle boîte, zone de dépôt active.

### Secondary
- **Indigo de focus** (`light-dark(#4c43d4, #b3b0ff)`) : anneau de focus 2px, curseur de saisie, bordure de la zone de dépôt active. Même teinte que le primaire : un seul accent dans toute l'interface.

### Tertiary (états)
- **Rouge d'alerte** (`light-dark(#b42a1f, #ff9f93)`) sur **voile rouge** (`light-dark(#fbe9e6, #45221d)`) : actions destructives, statut Erreur, messages d'erreur. Survol du bouton plein : `light-dark(#8e2018, #ffbcb3)`.
- **Vert prêt** (`light-dark(#1f6b3a, #8fd7a1)`) sur `light-dark(#e2f2e6, #1c3625)` : statut Prêt, notification de succès.

### Teintes de bacs
Chaque `.hue-N` définit `--box-tint` (fond) et `--box-ink` (texte et icône). Attribution : `hue-${slot % 8}` dans `uiController.js`.
- **Moutarde** (hue-0), **Bleu** (hue-1), **Vert** (hue-2), **Brique** (hue-3), **Violet** (hue-4), **Sarcelle** (hue-5), **Orange** (hue-6), **Rose** (hue-7). Valeurs exactes dans le frontmatter (`box-*-tint`, `box-*-ink`).

### Neutral
- **Papier crème / brun nuit** (`light-dark(#f7f4ee, #181613)`) : fond de fenêtre (token `--bg`, repris par `backgroundColor` de la fenêtre Electron).
- **Surface** (`light-dark(#ffffff, #22201c)`) : cartes, modales, notifications, champs.
- **Surface creusée** (`light-dark(#fbf9f5, #1d1b18)`) : pied de modale (`.modal-actions`).
- **Surface survolée** (`light-dark(#f1ede5, #2e2b26)`) : survol des boutons fantômes, compteurs, fond des boutons désactivés.
- **Filet** (`light-dark(#e4dfd5, #3b3731)`) : bordures décoratives de cartes et séparateurs.
- **Filet fort** (`light-dark(#8c8477, #857d71)`) : bordures de champs, bouton secondaire, interrupteur, zones pointillées, barre de défilement. C'est la bordure qui identifie un contrôle.
- **Encre** (`light-dark(#27231d, #f2eee7)`), **encre douce** (`light-dark(#504a40, #c9c2b7)`) et **encre discrète** (`light-dark(#665f53, #aca497)`) : texte courant, textes secondaires, aides, placeholders, icônes inactives.

### Contrastes vérifiés (WCAG 2.x AA)

Calculés par script node sur les tokens réels, pour chaque paire et chaque état, dans les deux thèmes (110 mesures, aucune sous le seuil).

| Paire | Clair | Sombre | Seuil |
|---|---|---|---|
| ink / bg | 14.23 | 15.61 | 4.5 |
| ink / surface | 15.62 | 14.06 | 4.5 |
| ink-soft / surface-hover (compteur) | 7.51 | 7.98 | 4.5 |
| ink-muted / bg | 5.75 | 7.32 | 4.5 |
| ink-muted / surface (placeholder, puce désactivée) | 6.31 | 6.59 | 4.5 |
| ink-muted / surface-hover (bouton désactivé) | 5.41 | 5.71 | 4.5 |
| ink-on-strong / primary (bouton primaire) | 6.86 | 8.99 | 4.5 |
| ink-on-strong / primary-hover | 9.28 | 11.55 | 4.5 |
| accent-ink / accent-tint (puce cochée, statut en cours) | 6.93 | 7.87 | 4.5 |
| accent-ink / surface (notification d'info) | 8.15 | 9.42 | 4.5 |
| danger / bg (Zone sensible) | 5.81 | 9.14 | 4.5 |
| danger / surface | 6.38 | 8.23 | 4.5 |
| danger / danger-tint | 5.44 | 7.09 | 4.5 |
| ink-on-strong / danger (bouton danger) | 6.38 | 9.04 | 4.5 |
| ink-on-strong / danger-hover | 8.86 | 11.14 | 4.5 |
| success / success-tint | 5.61 | 7.73 | 4.5 |
| box-ink / box-tint (8 teintes, minimum) | 5.92 | 8.00 | 4.5 |
| border-strong / surface (bord de contrôle) | 3.70 | 4.00 | 3.0 |
| border-strong / bg (bord de contrôle, barre de défilement) | 3.37 | 4.44 | 3.0 |
| primary / surface (puce cochée, interrupteur allumé) | 6.86 | 8.19 | 3.0 |
| focus / bg | 6.25 | 9.09 | 3.0 |
| focus / surface | 6.86 | 8.19 | 3.0 |
| focus / surface-hover (pire cas) | 5.88 | 7.10 | 3.0 |
| accent-ink / accent-tint (bandeau de pause) | 6.93 | 7.87 | 4.5 |
| accent-ink / surface (rappel d'aperçu sur carte d'emplacement) | 8.15 | 9.42 | 4.5 |
| ink-muted / surface (règles actives, aides du journal et de l'aperçu) | 6.31 | 6.59 | 4.5 |
| ink-soft / surface (texte de progression) | 8.77 | 9.20 | 4.5 |
| primary / surface (remplissage de la barre de progression) | 6.86 | 8.19 | 3.0 |

`border` (1.33:1 en clair, 1.38:1 en sombre) ne sert qu'aux contours décoratifs : jamais comme seule limite d'un contrôle.

Mode couleurs forcées (`forced-colors: active`) : les couleurs système remplacent la palette ; pastilles, étiquettes et compteurs reçoivent un contour `CanvasText`, les puces cochées et l'interrupteur allumé passent en `Highlight`, les contrôles désactivés en `GrayText`.

### Named Rules
**La règle de l'accent unique.** L'indigo est la seule couleur vive hors états. Une seule action pleine par carte ou par modale (Ranger, Créer, Ajouter, confirmer). Tout le reste est secondaire bordé ou fantôme.

**La règle des bacs.** Les huit teintes appartiennent aux boîtes. Elles colorent `.box-swatch` et `.extension-tag` à l'intérieur d'un élément `.hue-N`, jamais un bouton, un statut ou un titre.

**La règle du rouge confiné.** `--danger` n'apparaît que sur une action destructive, la Zone sensible, le statut Erreur et les messages d'erreur. Le bouton plein `.btn-danger` n'existe que dans une confirmation destructive.

**La règle de la paire.** Toute couleur est déclarée en `light-dark(clair, sombre)` dans `:root` ou dans une classe `.hue-N`. Pas de `@media (prefers-color-scheme)` pour les couleurs, pas de hex en dur dans un composant.

**La règle sans opacité.** Un état désactivé change de couleurs, il ne baisse pas l'opacité : son texte reste à 4.5:1.

## Typography

**Display Font:** Segoe UI Variable Display (repli Segoe UI Variable, Segoe UI, system-ui)
**Body Font:** Segoe UI Variable Text (même repli)

**Character:** La police du système, choisie pour que l'app se lise comme un outil Windows natif. La coupe Display ne sert qu'au titre de l'app et aux titres de modale ; la hiérarchie vient des graisses 600-650, pas des tailles.

### Hierarchy
- **Display** (650, 1.375rem, 1.2, -0.01em) : titre de l'app dans l'en-tête.
- **Headline** (650, 1.125rem, 1.3, coupe Display) : titres de modale.
- **Title** (650, 1.0625rem, 1.3) : titres de colonne, suivis d'un compteur pilule.
- **Card title** (650, 0.9375rem, 1.3) : nom de boîte, nom de dossier dans une modale.
- **Body** (400, 15px, 1.5) : texte courant ; descriptions limitées à 60ch, états vides à 44ch.
- **Label** (600, 0.875rem) : boutons, libellés de champ, descriptions de section en encre discrète.
- **Small** (600, 0.8125rem, chiffres tabulaires) : étiquettes d'extension, compteurs, aides de champ, titres de groupe d'actions rapides.
- **Micro** (650, 0.75rem) : statuts d'emplacement, badges Par date / Mots-clés.

### Named Rules
**La règle sans capitales.** Aucun `text-transform`, aucun interlettrage élargi. Les titres de groupe (« Tous les emplacements », « Réglages », « Zone sensible ») sont en casse de phrase et en encre discrète.

**La règle des chemins.** Les chemins de fichiers portent `.path-text` : coupure `overflow-wrap: anywhere` et chiffres tabulaires, jamais tronqués par des points de suspension.

## Layout

Grille de page `.main-content` : `minmax(0,1fr) minmax(0,1fr) 272px`, gouttière 24px, largeur max 1480px, hauteur verrouillée à `100vh` avec défilement interne par colonne. Fenêtre de référence 1400x850.

- Sous 1200px : deux colonnes, les Actions rapides passent en rangée pleine largeur sous les colonnes (groupes côte à côte avec retour à la ligne, titre masqué, Zone sensible séparée par un filet à gauche). Jamais masquées.
- Sous 768px : une colonne, `.main-content` défile ; les listes de boîtes et d'emplacements prennent leur hauteur naturelle (plus de défilement interne).
- Réserve de notification : `.container` reçoit `padding-bottom: var(--toast-reserve)`, tenu à jour par un `ResizeObserver` sur la pile. La mise en page se resserre, une notification ne recouvre jamais une action.
- Grille de boîtes : `repeat(auto-fill, minmax(200px, 1fr))`, gouttière 12px.
- Emplacements : pile verticale, gouttière 12px, zone de dépôt en pied de colonne.

Rythme d'espacement sur six pas (4, 8, 12, 16, 24, 32px). 12px sépare les éléments d'une carte, 24px sépare les groupes et les colonnes, 2px sépare les boutons d'une liste d'actions.

## Elevation & Depth

Hybride discret : le relief vient d'abord du contraste fond crème / surface blanche (ou brun nuit / surface), puis de deux ombres seulement. En sombre, les ombres se renforcent mais la séparation repose surtout sur l'écart de luminance des surfaces.

### Shadow Vocabulary
- **Posé** (`box-shadow: 0 1px 2px light-dark(rgb(74 58 30 / 0.08), rgb(0 0 0 / 0.3))`) : cartes de boîte et d'emplacement au repos.
- **Flottant** (`box-shadow: 0 12px 32px light-dark(rgb(74 58 30 / 0.18), rgb(0 0 0 / 0.55)), 0 2px 6px light-dark(rgb(74 58 30 / 0.08), rgb(0 0 0 / 0.3))`) : modales et notifications.

Fond de modale : `::backdrop` en `light-dark(rgb(39 35 29 / 0.45), rgb(0 0 0 / 0.62))`. Sélection de texte : `::selection` en `light-dark(#d9d6fa, #423d86)`, encre normale.

### Named Rules
**La règle des deux hauteurs.** Une surface est posée ou flottante. Pas d'ombre au survol, pas d'ombre décalée, pas de flou d'arrière-plan.

## Shapes

Angles doucement arrondis sur trois rayons : 6px pour les contrôles (boutons, champs, pastilles de boîte, messages de modale), 10px pour les cartes, la zone de dépôt et les notifications, 14px pour les modales. Les éléments d'étiquetage (extensions, compteurs, statuts, puces d'extension, interrupteur) sont des pilules (999px).

Le pointillé (`1px dashed` en filet fort) signifie « emplacement à remplir » : carte Nouvelle boîte, zone de dépôt, états vides. Il devient plein et indigo quand un dossier survole la zone.

Icônes : sprite SVG inline dans `index.html`, viewBox 24, trait `currentColor` 1.75, extrémités arrondies, 18px par défaut (14 à 22px selon le contexte). Le logo de l'en-tête est l'icône `i-box` dans un carré indigo de 38px.

## Components

### Buttons
Sobres et natifs : la forme est constante, seule la couleur dit le rôle.
- **Shape:** angles doux (6px), hauteur min 34px, padding 6px 14px, label 600 0.875rem, icône 18px à 8px du texte.
- **Primary:** fond indigo, texte `ink-on-strong`. Survol `primary-hover`. Une seule par zone.
- **Secondary:** fond surface, bordure filet fort, texte encre. Survol surface survolée. Annuler, Annuler le rangement, Choisir un dossier.
- **Ghost:** transparent, survol surface survolée. Actions rapides (`.shortcut-btn`, aligné à gauche, 500), bascule de thème.
- **Ghost danger:** texte rouge, survol voile rouge. Zone sensible uniquement.
- **Danger:** fond rouge plein, texte `ink-on-strong`. Seulement dans une confirmation destructive.
- **Icon:** carré 34px transparent, icône encre douce ; variante danger au survol. Toujours `aria-label` et `title`.
- **Small:** 28px, 0.8125rem, icône 16px (ajout d'extension, « Ajouter .xxx aux autres extensions »).
- **Transitions:** couleur de fond, bordure et texte en 120ms `ease`. Désactivé : fond surface survolée, bordure filet, texte encre discrète, curseur interdit ; aucune baisse d'opacité.
- **Focus:** `:focus-visible` global, contour 2px indigo de focus, décalage 2px.

### Chips
- **Étiquette d'extension** (`.extension-tag`) : pilule teinte de bac, 0.8125rem 600, chiffres tabulaires. Variante `--more` (+N) transparente avec contour filet et encre discrète. Variante `--removable` avec bouton rond 22px à croix.
- **Puce d'extension cochable** (`.extension-checkbox`) : label pilule contenant une case native 14px. Non cochée : contour filet, encre douce. Cochée (`:has(:checked)`) : contour indigo, fond voile indigo, texte `accent-ink`, 600. Le focus de la case est reporté sur la puce (`:has(:focus-visible)`). Désactivée (`:has(:disabled)`, extension déjà prise par une autre boîte) : contour pointillé filet fort, fond transparent, encre douce, `title` et texte masqué nommant la boîte. Annotée (`.extension-checkbox--noted`, extensions à double usage `.ts` et `.mts` listées dans `extensionNotes`) : soulignement pointillé, `title` et texte masqué expliquant l'autre usage. `.ts` est rangée dans la famille Code (TypeScript), `.mts` dans Vidéos.
- **Famille d'extensions** (`.extension-category`) : rangée bordée (filet, 6px) contenant une case native tri-état (`.category-toggle`, `indeterminate` quand la famille est partiellement cochée, coche ou décoche toutes les extensions libres) à côté d'un `<details class="category-details">`. Le `<summary>` porte un chevron CSS (`::before`, pivote à l'ouverture), le nom en 600 et le compteur `cochées/total` en chiffres tabulaires à droite. Aucun élément interactif dans le `<summary>`. Familles repliées par défaut, ouvertes si elles contiennent une extension cochée ou une correspondance du filtre. Même sélecteur en création et en modification.
- **Compteur de sélection** (`#extensionCount`) : ligne 600 0.8125rem sous l'aide (« N extensions cochées »).
- **Filtre sans résultat** (`.extensions-empty`) : bloc pointillé avec texte et bouton small secondaire qui verse l'extension tapée dans « Autres extensions ».
- **Statut d'emplacement** : pilule micro, vert prêt, indigo en cours ou rouge d'erreur sur leur voile.
- **Compteur** : pilule surface survolée, encre douce, chiffres tabulaires.

### Cards / Containers
- **Carte de boîte** (`.folder-card.hue-N`) : rayon 10px, surface, filet, ombre posée, padding 12px. En-tête pastille 36px + nom + badges ; étiquettes (5 max puis +N) ; actions icône en pied à droite.
- **Carte Nouvelle boîte** : même gabarit en `<button>`, pointillé filet fort, transparente, min 132px.
- **Carte d'emplacement** (`.instance-card`) : rayon 10px, padding 16px. Chemin + statut, deux interrupteurs (plus un troisième, « Ranger aussi les raccourcis communs (Bureau public) », uniquement sur la carte dont le chemin est le Bureau Windows de l'utilisateur ; éteint par défaut, suivi d'une aide `.instance-card__toggle-help` en `.form-help` alignée sur le libellé et reliée par `aria-describedby`, reprise en `title` : « Retire ces raccourcis du Bureau de tous les comptes du PC. » ; si le Bureau public est déjà un emplacement de la liste, interrupteur désactivé, éteint, aide « Le Bureau public est déjà dans ta liste d'emplacements : il est rangé à part. »), ligne « Dernier rangement : N fichiers, le <date> » (`.instance-card__last-run`, 0.8125rem encre douce, absente sans rangement annulable), puis Ranger (primaire) et Annuler le rangement (secondaire, désactivé sans rangement annulable) à gauche, aperçu (`i-eye`), ouvrir le dossier (`i-folder-open`), personnaliser et supprimer (icône) à droite, groupés dans `.instance-card__tools` pour ne jamais être séparés. La carte est un conteneur (`container-type: inline-size`) : sous 470px de large, Ranger et Annuler le rangement s'étirent sur une ligne et la barre d'icônes passe dessous, alignée à droite.
- **Règles actives** (`.instance-card__rules`) : ligne de mentions 0.8125rem encre discrète sous les interrupteurs, une par réglage avancé allumé (« Attend 1 h avant de ranger », « 2 fichiers jamais rangés », « Dossiers rangés », « Corbeille après 30 jours »). Absente sans réglage. Les réglages eux-mêmes vivent dans la modale « Réglages de l'emplacement » (roue dentée de la barre d'outils), jamais sur la carte ; seul l'interrupteur Bureau public reste sur la carte.
- **Rappel d'aperçu** (`.instance-card__hint`) : ligne 0.8125rem 600 en encre d'accent avec icône, affichée tant que l'emplacement n'a jamais été vu en aperçu (ajout, import, Corbeille tout juste activée). Le bouton Ranger ouvre alors l'aperçu ; main refuse le rangement direct et les rangements automatiques sautent l'emplacement.
- **Progression** (`.instance-card__progress`) : `<progress>` natif (remplissage indigo, min 120px), texte « N / total éléments examinés » en chiffres tabulaires encre douce, bouton secondaire « Arrêter ». Visible seulement pendant un rangement d'au moins 500 éléments ; Ranger et Annuler sont désactivés pendant ce temps.
- **Bandeau de pause** (`.pause-banner`) : au-dessus de la liste d'emplacements, voile d'accent, encre d'accent, rayon 6px, 0.875rem, icône pause, texte « Rangements automatiques en pause jusqu'à HH:MM. Le bouton Ranger fonctionne toujours. » et bouton secondaire « Reprendre ». Masqué hors pause. Même état dans le menu de la zone de notification.
- **Premier lancement** : sans emplacement, l'état vide propose « Bureau » et « Téléchargements » (secondaires, chemins fournis par main) et rappelle que rien ne bouge avant l'aperçu.
- **Zone de dépôt** : rangée pointillée, état `.drag-active` en trait plein indigo de focus sur voile indigo.
- **État vide** : pointillé, icône 28px discrète, texte 44ch, action primaire si utile. Sans aucune boîte : « Créer les boîtes classiques » (primaire) et « Créer une boîte » (secondaire) dans `.empty-state__actions`.

### Inputs / Fields
- **Style:** hauteur min 36px, padding 7px 12px, rayon 6px, surface, bordure filet fort, 0.9375rem. Placeholder encre discrète, opacité 1. Survol : bordure encre discrète.
- **Focus:** bordure et contour 2px indigo de focus, décalage 0.
- **Recherche:** loupe 18px positionnée à 10px, padding gauche 36px. Échap dans un filtre non vide (`#folderSearch`, `#extensionSearch`) vide le filtre et s'arrête là ; Échap dans un filtre vide suit le comportement natif (ferme la modale).
- **Erreur:** `:user-invalid` passe la bordure en rouge, donc seulement après interaction ou tentative d'envoi. `aria-invalid` suit `:user-invalid` (blur, change, invalid, input) sur les champs `required` ou `pattern`.
- **Autres extensions** (`#folderCustomExtensions`) : champ libre sous les puces, extensions séparées par virgules, espaces ou points-virgules, validées et fusionnées aux cases cochées. Format commun au rendu et à la validation côté main (`EXTENSION_FORMAT`) : un point, une lettre ou un chiffre, puis jusqu'à 23 lettres, chiffres, tirets ou tirets bas (`.dvr-ms`, `.x_t`). Ni espace, ni `/`, ni `\`, ni second point.
- **Groupe:** libellé 600 0.875rem, aide 0.8125rem discrète reliée par `aria-describedby`, 6px d'écart. Les groupes de cases sont des `<fieldset>` avec `<legend>`.
- **Interrupteur** (`.switch`) : `<input type="checkbox">` natif avec `appearance: none`, 34x20px, bordure filet fort ; activé en fond indigo avec pastille `ink-on-strong` glissant de 14px (200ms `--ease-out`). Mode couleurs forcées géré.

### Dialogs
Modale native : `<dialog class="modal">` ouverte par `showModal()`, donc page inerte, focus contenu, couche supérieure, retour du focus à l'appelant, fermeture par Échap (comportement par défaut de `closedby`, absent ici). Nommée par `aria-labelledby` vers son titre.
- **Structure:** en-tête (titre Headline, sous-titre optionnel, bouton fermer 32px), corps défilant (`.form-scrollable-content`, padding 24px, écart 24px), pied `.modal-actions` aligné à droite sur surface creusée.
- **Largeurs:** 640px standard, 440px étroite (`.modal-content--narrow`) pour les confirmations, 420px pour l'ajout d'extension.
- **Entrée:** fondu 180ms et montée de 8px en 240ms `--ease-out`, via `@starting-style`. `overscroll-behavior: contain` sur la modale et son fond.
- **Confirmation** (`confirmAction`) : modale étroite créée à la volée, `aria-describedby` vers le message, focus initial sur Annuler (`autofocus`), bouton de confirmation `.btn-danger` si destructif sinon `.btn-primary`. Résultat lu via `dialog.close("confirm")` et `returnValue`. Retirée du DOM à la fermeture.
- **Aperçu du rangement** (`#previewModal`) : modale standard créée à la volée, sous-titre = chemin de l'emplacement. Phrase de synthèse (`.preview-lead`), un groupe par boîte (`.preview-group.hue-N` : pastille, nom, compteur, quelques noms de fichiers puis « et N autres »), bloc « Restent sur place » (`.preview-unmatched`) séparé par un filet, puis bloc « Hors de ce dossier » (`.preview-unmatched.preview-notes`, même gabarit, texte `.form-help`) quand l'emplacement est le Bureau, que l'interrupteur Bureau public est éteint et que le Bureau public contient des fichiers que les boîtes prendraient (la note invite à activer l'interrupteur), ou quand le Bureau Windows a été déplacé (OneDrive). Pied : Fermer (secondaire) et « Ranger maintenant » (primaire, absent si rien à ranger). Rien ne bouge tant que ce bouton n'est pas pressé.
- **Sections de l'aperçu** : chaque liste de fichiers est un `<details class="preview-files">` (résumé = premiers noms puis « et N autres ») ouvrant une liste `.preview-file` (nom à gauche, action ou précision à droite, filet bas décoratif). Dans une boîte, chaque fichier porte « Ne jamais ranger » (exclusion en un clic) ; un groupe annonce « Dont N doublon identique qui ira à la Corbeille Windows. ». Sections suivantes, chacune séparée par un filet et titrée avec compteur : « Iront à la Corbeille » (vieux fichiers, limite de l'annulation rappelée), « Attendent encore » (délai, « encore 60 minutes »), « Restent sur place » (une ligne `.preview-ext` par extension : étiquette, nombre, « Créer une boîte pour .xyz », puis `.preview-ext__add` : « ou l'ajouter à » + liste de boîtes + « Ajouter »), « Jamais rangés » (exclusions, liste modifiable dans les réglages de l'emplacement), « Dossiers de projet laissés en place ».
- **Réglages de l'emplacement** (`#instanceSettingsModal`) : modale standard, sous-titre = chemin. Dans l'ordre : liste « Attendre avant de ranger » (Aucun, 1 heure, 1 jour, 1 semaine), zone de texte « Fichiers à ne jamais ranger » (un nom par ligne, étoile acceptée), interrupteurs Divers et Dossiers en vrac avec aide, groupe « Vieux fichiers » (interrupteur Corbeille, puis deux champs côte à côte `.input-row` : jours, extensions). Pied : Annuler, Enregistrer.
- **Journal** (`#journalModal`, « Où est passé mon fichier ? ») : ouvert depuis les actions rapides. Champ de recherche par nom, compteur, liste `.journal-item` (nom 0.9375rem 600, destination et date en aide, actions icône : ouvrir le dossier, remettre à sa place). Les fichiers partis à la Corbeille n'ont pas d'action : le texte dit d'ouvrir la Corbeille.
- **Options avancées d'une boîte** (`.advanced-options`) : `<details>` en bas de la modale de boîte, séparé par un filet, chevron pivotant à l'ouverture, ouvert d'office si la boîte a déjà une option. Contient « Ranger dans un autre dossier » (champ + « Choisir... » en `.input-row`) et tailles minimale et maximale en Mo côte à côte. Une boîte avec option porte une mention sur sa carte (« Autre dossier », « Selon la taille »).
- **Message dans la modale** (`.dialog-message`) : bandeau 6px de rayon inséré au-dessus du pied, voile de l'état et texte de l'état, icône 18px. `role="alert"` pour une erreur, `role="status"` sinon.

### Notifications
- **Pile** `popover="manual"` en couche supérieure, `role="region"` nommée « Notifications », en bas à droite (24px), largeur min(400px), écart 8px, la plus récente en bas. Masquée quand vide. Deux cartes visibles au plus : au-delà, la plus ancienne part, erreurs gardées en dernier, carte ayant le focus jamais retirée.
- **Interrupteur désactivé** (`.switch:disabled`) : bordure pointillée, fond transparent, curseur interdit, comme les puces d'extension indisponibles. Jamais d'opacité.
- **Carte:** surface, filet, rayon 10px, ombre flottante ; icône d'état 20px colorée (vert, rouge, indigo), message 0.875rem, bouton fermer 28px.
- **Annonce:** `document.ariaNotify` (priorité haute pour une erreur), repli `role="alert"` / `role="status"` si absent. Durée 5s, 10s pour une erreur, prolongée tant que le focus est dans la carte. À la fermeture, focus déplacé sur la carte suivante.
- **Mouvement:** entrée fondu + montée 12px (`@starting-style`, 320ms `--ease-out`), sortie fondu + 6px.
- **Notification Windows:** un rangement fait en arrière-plan (démarrage du PC, Sentinelle) et qui a rangé au moins un fichier produit une notification système « Rangement automatique », regroupée sur 15 s (« N fichiers rangés dans <dossier> » ou « dans N emplacements »). Si des fichiers n'ont pas pu être déplacés, le texte l'ajoute (« N fichiers impossibles à déplacer… Clique sur Ranger dans FileOrganizer pour voir pourquoi. »), même sans fichier rangé, et la fenêtre reçoit une notification d'erreur « Rangement automatique de <chemin> » listant chaque fichier avec sa raison ; une même liste d'échecs n'est annoncée qu'une fois. Un clic ramène la fenêtre. Jamais pour un rangement lancé depuis l'interface.
- **Raisons d'échec:** chaque fichier resté sur place est nommé avec sa raison en français (« fichier en cours d'utilisation… », « accès refusé… »). Les notes du rangement (Bureau public, Bureau déplacé) sont ajoutées à la fin du message de résultat.
- **Carte persistante avec action** (`.notification__body` + bouton) : pour « Mise à jour prête », la carte ne se ferme pas seule, porte un bouton primaire compact « Redémarrer maintenant » sous le message et reste hors du routage vers les modales. Jamais de redémarrage sans clic. L'état de mise à jour est repris sous « Rechercher une mise à jour » dans les actions rapides.
- **Routage:** si une modale avec pied est ouverte, le message va dans la modale (`.dialog-message`) au lieu de la pile, qui resterait sous le fond de modale.

### Navigation
Pas de navigation : une seule vue. L'en-tête porte la marque (carré indigo + titre + sous-titre) et la bascule de thème.

### Bascule de thème
Bouton fantôme à deux états dans l'en-tête, libellé visible : « Thème sombre » (lune) ou « Thème clair » (soleil), selon le schéma rendu.
- **Modèle:** trois états de données (système, clair, sombre) pour deux états d'interface. Aucune valeur stockée signifie suivre Windows.
- **Mécanique:** `<meta name="color-scheme">` vaut `light dark` par défaut ; `:root` reflète le meta via `:has()` pour que `color-scheme` suive la surcharge. `theme-init.js`, script classique chargé juste après le meta (CSP interdit l'inline), applique la valeur stockée avant le premier rendu. Le clic demande à Electron `nativeTheme.themeSource` via IPC ; si la cible égale le schéma Windows, la valeur stockée est effacée. Synchronisation entre fenêtres par l'événement `storage`.
- **Libellé:** l'option affichée est choisie en CSS d'après le meta et `prefers-color-scheme`, sans JS.

## Do's and Don'ts

### Do:
- **Do** déclarer toute nouvelle couleur en `light-dark(clair, sombre)` et vérifier 4.5:1 pour le texte, 3:1 pour les bords de contrôle, dans les deux thèmes.
- **Do** donner à chaque nouvelle boîte affichée une classe `.hue-N` et laisser pastille et étiquettes hériter de `--box-tint` / `--box-ink`.
- **Do** garder une seule action pleine par carte ou modale ; la seconde action est `.btn-secondary`.
- **Do** passer toute action irréversible par `confirmAction`, avec `danger: true` et un libellé de verbe explicite.
- **Do** utiliser `<dialog>` + `showModal()` pour toute fenêtre bloquante, avec titre relié par `aria-labelledby`.
- **Do** tirer toute icône du sprite (`<use href="#i-...">`), `aria-hidden="true"`, trait 1.75.
- **Do** écrire en tutoiement, phrases courtes, casse de phrase.

### Don't:
- **Don't** utiliser d'emoji, ni dans les titres, ni dans les boutons, ni dans les messages.
- **Don't** appliquer une teinte de bac à un bouton, un statut ou un titre.
- **Don't** utiliser `--danger` hors action destructive ou erreur.
- **Don't** ajouter une troisième ombre, une ombre décalée ou un effet de verre.
- **Don't** mettre de libellé en capitales ni d'interlettrage élargi.
- **Don't** utiliser `--border` comme seule limite d'un contrôle interactif : il est à 1.33:1 en clair, 1.38:1 en sombre.
- **Don't** mettre de style ou de script inline : la CSP les bloque.
