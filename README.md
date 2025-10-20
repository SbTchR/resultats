# Résultats d'évaluation – App locale

Une petite application web locale (HTML/CSS/JS) pour saisir très rapidement les résultats d'une évaluation et visualiser la répartition de la classe, avec option de comparaison entre deux classes et export en image (JPG).

## Utilisation

1. Ouvrir le fichier `index.html` dans votre navigateur (double‑clic).
2. Renseigner « Points max » et cocher « Avec demi‑points » si nécessaire.
3. (Optionnel) Activer « Comparer deux classes » pour saisir deux séries de résultats.
4. Saisir les comptes via les boutons ±, les champs numériques, ou en collant une liste de notes dans « Saisie rapide » puis « Ajouter ».
5. L'histogramme se met à jour automatiquement. Les statistiques s'affichent à droite.
6. Cliquer sur « Exporter en image (JPG) » pour télécharger une image partageable.

Les données sont enregistrées automatiquement dans votre navigateur (localStorage).

## À propos de l'export

Un site web ne peut pas enregistrer automatiquement un fichier sur votre Bureau (limitation de sécurité des navigateurs). Le bouton d'export télécharge un fichier JPG dans votre dossier de téléchargements par défaut. Si vous souhaitez un enregistrement automatique sur le Bureau, je peux empaqueter cette app en application de bureau (Electron) ou en petite app Python/macOS. Dites‑moi la solution que vous préférez.

## Fonctionnalités

- Choix des points max, mode « demi‑points (0,5) »
- Saisie ultra‑rapide (±, champ numérique, collage de liste)
- Visualisation claire en histogramme, lignes de moyenne
- Statistiques (N, moyenne, médiane, min/max)
- Comparaison de deux classes (barres groupées)
- Export image (JPG) prêt à partager

Aucun serveur ni installation n'est nécessaire.

