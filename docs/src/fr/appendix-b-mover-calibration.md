## Annexe B — Réglage de visée des projecteurs motorisés

> Décrit le modèle de visée de `desktop/shared/aim/` (#784, #799). Il remplace
> la chaîne d'étalonnage pilotée par caméra (découverte du faisceau,
> cartographie BFS, grille d'interpolation, ajustement Levenberg–Marquardt),
> supprimée par #784. Un projecteur motorisé n'a plus besoin de caméra pour être
> visé : il lui faut sa position et sa rotation sur le plan, un profil DMX avec
> plages pan/tilt, une **Home** enregistrée et un **sens de mouvement**.

Une fois ces éléments en place, l'orchestrateur peut convertir n'importe quelle
cible de l'espace scène en valeurs DMX pan/tilt 16 bits. C'est ce qu'utilisent
l'action Track, les effets spatiaux, les télécommandes gyro et téléphone, et
`POST /api/mover/<fid>/aim`.

### B.1 Vue d'ensemble

```mermaid
%%{init: {'theme':'neutral'}}%%
flowchart TD
    Place[Placer l'appareil dans l'onglet Layout<br/>position + rotation + profil DMX] --> Home[Définir la Home<br/>faisceau selon l'avant de la rotation]
    Home --> Dir[Sens de mouvement<br/>balayage pan de 90° : gauche ou droite ?<br/>balayage tilt de 90° : bas ou haut ?]
    Dir --> Verify{Vérifier<br/>facultatif}
    Verify -->|viser chaque marqueur ArUco<br/>relevé, Touché / Raté| Ready
    Dir --> Ready([Prêt : Track, effets spatiaux,<br/>gyro / téléphone, /api/mover/fid/aim])
```

Les deux étapes opérateur se trouvent derrière le bouton **Calibrate** de la
fenêtre d'édition de l'appareil (onglet Layout). La source du diagramme est
`docs/diagrams/mover-calibration-flow.mmd`.

### B.2 Ce qu'il faut à chaque projecteur motorisé

| Donnée | Provenance | Sert à |
|--------|------------|--------|
| Position (x, y, z mm) | Placement dans l'onglet Layout | Direction de l'appareil vers une cible |
| Rotation `[rx, ry, rz]` | Fenêtre d'édition de l'appareil (convention de rotation dans CLAUDE.md) | Direction scène du faisceau à la Home |
| Profil DMX avec `panRange` / `tiltRange` > 0 | Bibliothèque de profils DMX (§12) | Degrés par pas DMX sur chaque axe |
| Home (`homePanDmx16`, `homeTiltDmx16`) | **Définir la Home** (§B.3) | Pose DMX où le faisceau suit l'avant de la rotation |
| Sens de mouvement (`homeSecondary`) | **Sens de mouvement** (§B.4) | Sens dans lequel le faisceau bouge quand le DMX augmente, par axe |

La fenêtre Calibrate affiche l'état : **⚠ required** (pas de Home),
**◐ secondary missing** (Home sans sens de mouvement), **✓ set** (les deux).

### B.3 Définir la Home

1. Dans l'onglet **Layout**, double-cliquez sur le projecteur motorisé puis
   cliquez sur **Calibrate**.
2. Choisissez **Set Home and Movement Direction**.
3. Avec les curseurs 16 bits **Pan** et **Tilt** (et les boutons de réglage
   fin), amenez le faisceau dans la direction que la rotation de l'appareil
   sur le plan lui attribue. **Beam ON** allume la lampe pendant le réglage ;
   **Recentre** ramène les deux axes à mi-course.
4. Cliquez sur **Confirm Home**. La pose est enregistrée par
   `POST /api/fixtures/<fid>/home` et l'assistant passe au sens de mouvement.

La Home est l'ancre de toute visée. Si le faisceau s'écarte de quelques degrés
de l'avant de la rotation au moment de confirmer, chaque visée sera décalée
d'autant. Corrigez en refaisant la Home ou en ajustant la rotation de
l'appareil. `DELETE /api/fixtures/<fid>/home` efface la Home.

### B.4 Sens de mouvement

Le sens de mouvement indique dans quelle direction le faisceau bouge quand la
valeur DMX augmente. Il varie selon l'appareil et le montage, et le profil seul
ne permet pas de le savoir.

1. **Étape 1 sur 2 : pan.** Le projecteur revient à la Home, marque une pause
   de 2 secondes, puis pivote de 90° en pan. Indiquez si le faisceau a
   *commencé* à se déplacer vers la **gauche** ou vers la **droite** de la salle.
2. **Étape 2 sur 2 : tilt.** Même chose en tilt : le faisceau a-t-il commencé
   à descendre (**bas**, vers le sol) ou à monter (**haut**, vers le plafond) ?
3. Relisez les deux réponses puis enregistrez. Le projecteur est revenu à la
   Home et rien n'est écrit avant l'enregistrement
   (`POST /api/fixtures/<fid>/home/secondary`).

**Show me again** rejoue un balayage sans tout recommencer. **Skip** conserve la
Home mais le projecteur ne peut alors pas être visé : le contrôle des
projecteurs signale `missing_secondary` et le point de terminaison de visée
renvoie `400 invalid_fixture`.

### B.5 Vérifier (facultatif)

**Calibrate → Verify** est disponible dès que la Home et le sens de mouvement
sont enregistrés. L'assistant parcourt un par un les marqueurs ArUco relevés
(annexe A) : **Aim & Lamp On** envoie `POST /api/mover/<fid>/aim` avec la
position scène du marqueur, et vous indiquez à l'œil **Hit**, **Miss** ou
**Skip**. Aucune détection caméra n'intervient et la fiche de l'appareil n'est
jamais modifiée.

Le résumé compte les touchés, ratés et ignorés. **Verify PASS** signifie aucun
raté. Un raté vient le plus souvent d'une Home écartée de l'avant de la
rotation, d'une mauvaise réponse au sens de mouvement, ou d'une position ou
rotation sur le plan qui ne correspond pas au montage réel.

### B.6 Le modèle de visée (pente depuis la Home)

`desktop/shared/aim/sphere.py` (`AimSphere`) est une correspondance linéaire
entre angles scène et DMX, ancrée sur la Home :

```
slope_pan  = sign_pan  × 65535 / panRange      DMX par degré scène
slope_tilt = sign_tilt × 65535 / tiltRange

pan_dmx16  = homePanDmx16  + slope_pan  × (target_az − home_az)
tilt_dmx16 = homeTiltDmx16 + slope_tilt × (target_el − home_el)
```

- `home_az` / `home_el` sont les angles, dans le repère scène, de l'axe avant de
  la rotation de l'appareil (convention de visée angulaire de CLAUDE.md :
  `az > 0` vers +X scène, `el > 0` au-dessus de l'horizon).
- `sign_pan` / `sign_tilt` proviennent des réponses au sens de mouvement.
- Au-delà de 360° de pan, une même direction peut être atteinte de plusieurs
  façons. Le modèle essaie l'angle candidat plus `k × 360°` pour `k` de −2 à +2
  et garde ceux compris entre 0 et 65535 en DMX ; par défaut il retient le plus
  proche de la pose actuelle (`?prefer=closest|A|B`).
- Une cible hors d'atteinte est ramenée au bord le plus proche, et la réponse
  indique les axes concernés.
- Atteindre une direction en basculant le tilt au-delà d'une butée (« tilt
  miroir ») n'est pas modélisé.

### B.7 Point de terminaison de visée

`POST /api/mover/<fid>/aim` est la commande de mouvement de bas niveau. Le corps
est soit une cible scène `{x, y, z}` en mm, soit une direction scène
`{azDeg, elDeg}`.

| Réponse | Signification |
|---------|---------------|
| `200 {ok, panDmx16, tiltDmx16}` | Pose écrite en DMX. Ajoute `clamped: true` et `axes` si la cible était hors d'atteinte |
| `200 {ok, poses, picked}` | Avec `?return=poses` : toutes les poses candidates, rien n'est écrit |
| `400 no_home` | Home non enregistrée |
| `400 invalid_fixture` | Appareil impossible à modéliser (par exemple sans sens de mouvement) |
| `400 no_profile` / `not_a_mover` | Profil DMX manquant, ou pas un projecteur motorisé DMX |
| `400 invalid_body` / `degenerate_target` | Corps mal formé, ou cible à la position même de l'appareil |
| `404 not_found` | Appareil inexistant |
| `503 engine_not_running` | Démarrez d'abord le moteur DMX |

`?currentPanDmx16=&currentTiltDmx16=` remplace la pose actuelle servant à
départager les candidates ; sinon la dernière valeur DMX écrite pour l'appareil
est utilisée.

### B.8 Réglages et fonctions associées

- **TTL de réservation** (`moverClaimTtlS`, Settings → Advanced → Calibration Timeouts, 12 s par
  défaut) : une réservation gyro ou téléphone sur un projecteur est libérée si
  elle n'est pas rafraîchie à temps. Le même panneau contient **Max scan age**
  (`maxScanAgeMinutes`, 10 min par défaut) pour les scans caméra.
- **Contrôle unifié des projecteurs** (gyro et téléphone) : utilise le même
  modèle de visée. Sans Home ni sens de mouvement, le projecteur ne bouge pas et
  la réservation signale `missing_home` ou `missing_secondary`.
- **Retour au repos** : les chemins d'abandon, d'annulation et de libération
  ramènent le projecteur à sa Home (`desktop/shared/aim/park.py`). Les lampes
  restent dans leur état.
- **Position de l'appareil par marqueurs** (API seulement) :
  `POST /api/calibration/fixture/<fid>/verify-pose/*` calcule les x/y/z d'un
  appareil à partir de visées confirmées par l'opérateur sur des marqueurs au
  sol. Le SPA ne l'expose pas encore.
- **Test d'orientation d'appareil** (§14) : à faire d'abord si les axes
  pan/tilt physiques ne se comportent pas comme prévu.
- **Action Track** (§8) : vise les sujets en mouvement avec ce modèle.

---

<a id="appendix-c"></a>

