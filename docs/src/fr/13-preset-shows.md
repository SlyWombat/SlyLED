<!-- review-status: pending -->

## 13. Spectacles préréglés

Les spectacles préréglés sont une façon de mettre n'importe quel rig
dans une ambiance soignée en un clic — utile pour les balances,
l'ambiance d'avant-spectacle ou une réinitialisation rapide entre
deux cues. Ouvrez-les depuis **Exécution → Charger un spectacle →
Préréglages**.

Le générateur de spectacle inspecte le rig au moment de
l'installation (bandeaux LED, projecteurs motorisés, nœuds caméra)
et adapte chaque thème à ce qui est réellement présent sur le
plateau. Les thèmes incluant une chorégraphie de projecteurs
motorisés auto-classifient tout appareil DMX dont
`panRange > 0` et `tiltRange > 0` comme candidat, puis émettent soit
des balayages coordonnés (mouvement en coordonnées plateau via
`ptStartPos` / `ptEndPos`), soit du suivi de cible en direct via une
action de suivi.

### Thèmes disponibles

| Préréglage | Description | Les projecteurs motorisés font |
| --- | --- | --- |
| **Rainbow Up** | Plan arc-en-ciel montant du sol au plafond | Balayage en coordonnées plateau le long de l'axe Z (#837) |
| **Rainbow Across** | Sphère arc-en-ciel balayant de cour à jardin | Balayage en coordonnées plateau le long de X |
| **Slow Fire** | Effet de feu chaud sur chaque appareil | Faisceau statique, gradateur scintillant |
| **Disco** | Étincelles pastel scintillantes | Course en coordonnées plateau au milieu du plateau |
| **Ocean Wave** | Vague bleue avec teinte sarcelle | Balayage lent avant-arrière |
| **Sunset Glow** | Respiration chaude avec balayage doré | Visée statique, gradateur respirant |
| **Police Lights** | Stroboscope rouge avec flash bleu balayant | Stroboscope + balayage côté lent |
| **Starfield** | Étincelles blanches sur fond sombre | Faisceau statique, gradateur scintillant |
| **Aurora Borealis** | Rideau vert avec miroitement violet | Balayage lent avant-arrière |
| **Aurora Curtain** *(nouveau en v1.7.83)* | Rideau voyageur coordonné — chaque projecteur motorisé monte sur la même cible ruban à un décalage de phase, le rideau voyage donc visiblement le rig au lieu que toutes les têtes bougent à l'unisson. Inclut une couche d'étincelles et des fondus d'entrée / sortie pour que l'effet s'ouvre et se referme proprement. | Suit une cible ruban, ping-pong sur l'axe choisi |
| **Spotlight Follow Person** | Orbe chaud que les personnes détectées par caméra héritent | Action de suivi — les projecteurs poursuivent la personne détectée |
| **Concert Wash** | Inondation magenta + balayage ambre | Balayage en coordonnées plateau, sans suivi |
| **Figure Eight** | Orbes croisés — les projecteurs tracent des chemins en X | Action de suivi — les projecteurs poursuivent des accessoires de patrouille croisés |
| **Thunderstorm** | Éclairs frappant le rig de haut en bas | Éclairs en coordonnées plateau (Z descendant, #837) |
| **Dance Floor** | Spots orbitaux rapides | Course en coordonnées plateau, sans suivi |

### Action de suivi vs balayage

La colonne description vous dit si les projecteurs poursuivent une
cible (« Action de suivi ») ou suivent un trajet de balayage
précalculé (« balayage en coordonnées plateau »). Avant v1.7.83,
plusieurs thèmes promettaient du suivi dans leur description mais
n'émettaient qu'un balayage — corrigé dans #837 et le tableau est
désormais honnête : seuls **Spotlight Follow Person**, **Figure
Eight** et **Aurora Curtain** créent une action de suivi à
l'installation.

### Personnaliser un préréglage installé

L'installation d'un préréglage l'écrit dans l'état régulier
Actions / Chronologie / Objets ; chaque partie est donc éditable
sur place :

- **Recolorier un balayage** — ouvrez l'action sous **Actions**,
  changez RVB. Le précalcul se régénère à la prochaine lecture de
  la chronologie ; pas besoin de réinstaller le préréglage.
- **Limiter une action de suivi à des projecteurs spécifiques** —
  ouvrez la section Avancé de l'action de suivi (chapitre 8),
  réglez `trackFixtureIds` aux projecteurs voulus, laissez vide
  pour la portée tous-projecteurs-motorisés.
- **Ajuster le cycle du suiveur** — Cycle Time (ms) dans la section
  Avancé contrôle la fréquence à laquelle un projecteur saute sur
  une nouvelle cible quand il y en a plus que de projecteurs.
- **Remplacer la cible de patrouille** — pour Aurora Curtain ou
  Figure Eight, l'objet de patrouille sous-jacent est dans
  l'onglet **Disposition / Objets**. Changez son axe, son
  speedPreset ou son motif ; la frame de lecture suivante prend en
  compte le nouveau mouvement.

### Comportement hors lecture

Les spectacles préréglés respectent le même contrat de
comportement au repos que toute autre chronologie (chapitre 17 →
« Comportement au repos ») : le rig se gare en home et la lampe se
ferme à la fin du spectacle, au relâchement de la revendication ou
quand l'opérateur arrête la lecture. L'objet de patrouille de
l'Aurora Curtain s'arrête automatiquement en fin de chronologie
puisque le préréglage l'installe avec
`patrolMode: on-demand` (chapitre 6).

---

