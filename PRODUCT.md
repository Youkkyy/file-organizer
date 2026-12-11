# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Grand public sous Windows, peu technique. Veut ranger Bureau, Téléchargements ou tout dossier encombré sans réfléchir, puis l'oublier.

## Product Purpose

Application de bureau Electron qui range automatiquement les fichiers d'un dossier dans des "boîtes de rangement" (sous-dossiers) selon extension ou mots-clés du nom. Succès : l'utilisateur configure une fois, range en un clic ou laisse l'app ranger seule, et peut annuler le dernier rangement.

## Positioning

Rangement local, sans compte ni cloud, réversible : chaque rangement s'annule en un clic, et le mode Sentinelle range en temps réel.

## Operating Context

Fenêtre Electron maximisée sur PC Windows, souvent de jour en bureau, parfois le soir. L'app vit aussi dans la zone de notification et peut démarrer cachée avec Windows.

## Capabilities and Constraints

- Boîtes de rangement : nom, extensions, mots-clés, tri par date (Année/Mois). Limite 200.
- Emplacements : dossier surveillé, boîtes personnalisables par emplacement, ranger, restaurer, nettoyage au démarrage, mode Sentinelle.
- Actions rapides : tout nettoyer, nettoyage auto global, tout supprimer, export/import réglages, réinitialisation.
- Contraintes techniques : renderer sandboxé, CSP stricte `default-src 'self'` (aucune ressource externe, pas de style inline), JS vanilla en modules, pas de framework.
- Thème : suit Windows (clair/sombre) avec bouton pour forcer clair ou sombre, choix mémorisé.

## Brand Commitments

- Nom : FileOrganizer, titre affiché "Organiseur de Fichiers".
- Voix : tutoiement, phrases simples et chaleureuses. Textes existants conservés.
- Pas d'emojis dans titres et boutons (décision utilisateur) : icônes sobres à la place.

## Evidence on Hand

Icône `assets/favicon.ico`. Aucun témoignage, chiffre ou capture marketing.

## Product Principles

1. Compréhensible en un coup d'œil par quelqu'un de non technique.
2. Rien d'irréversible sans confirmation claire ; la restauration reste visible.
3. Calme : l'app range, elle ne réclame pas l'attention.

## Accessibility & Inclusion

Contrastes WCAG AA minimum sur tout texte et composant, en clair comme en sombre. Navigation clavier complète, focus visible.
