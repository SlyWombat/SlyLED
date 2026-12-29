## Annexe C — Maintenance de la documentation

> Cette annexe décrit le contrat entre les annexes d'étalonnage ci-dessus et le code source qui les implémente. Elle existe pour l'issue #662 et reste volontairement concise — les détails complets se trouvent dans `docs/DOCS_MAINTENANCE.md`.

### C.1 Fichiers faisant autorité

Toute pull request qui modifie le comportement d'étalonnage dans l'un de ces fichiers doit inclure une révision de l'annexe A ou B dans la même PR :

**Étalonnage des projecteurs motorisés :** the `desktop/shared/aim/` package (`sphere.py`, `stage_frame.py`, `profile_mechanics.py`, `park.py`, `routes.py`, `_rotmat.py`), `mover_control.py`, `dmx_profiles.py` (métadonnées mécaniques pan/tilt), `desktop/shared/spa/js/calibration.js`, `desktop/shared/parent_server.py` (routes `/api/mover/<fid>/aim`, `/api/fixtures/<fid>/home*`, `/api/calibration/fixture/<fid>/verify-pose/*`, `/api/mover-control/*`).

**Étalonnage des caméras :** `firmware/orangepi/camera_server.py`, `beam_detector.py`, `depth_estimator.py`, `desktop/shared/space_mapper.py`, `surface_analyzer.py`, `camera_math.py`, `desktop/shared/parent_server.py` (routes `/api/aruco/markers*`, `/api/cameras/<fid>/stage-map`, `/api/cameras/<fid>/aruco/*`, `/api/cameras/<fid>/intrinsic*`, `/api/cameras/<fid>/beam-detect`, `/api/space/scan`).

### C.2 Liste de contrôle du réviseur (forme abrégée)

Sur une PR qui touche à l'étalonnage, vérifiez que :

- La formule de visée de l'annexe B §B.6 correspond toujours à `desktop/shared/aim/sphere.py`, et le tableau d'erreurs du §B.7 à `desktop/shared/aim/routes.py`
- Les étapes Set Home / sens de mouvement / Verify (§B.3–§B.5) correspondent à l'assistant du SPA, et les réglages du §B.8 à `CAL_TUNING_SPEC`
- Les chemins d'endpoints ainsi que les formes de requête et de réponse de l'annexe A correspondent aux signatures des routes Flask
- Le schéma de rotation v2 (§A.9) correspond toujours à `camera_math.py::rotation_from_layout`

La liste de contrôle complète, y compris la vérification du rendu des diagrammes Mermaid sous `docs/diagrams/` et les critères de retrait de la bannière BROUILLON, se trouve dans `docs/DOCS_MAINTENANCE.md`.

### C.3 Régénérer le manuel

- Source canonique : `docs/USER_MANUAL.md` (ce fichier).
- `docs/SlyLED_User_Manual.docx` et `.pdf` sont **construits séparément** par `tests/build_manual.py`, qui reconstruit le document à partir de zéro plutôt que d'analyser ce markdown. La chaîne docx/PDF n'inclut pas encore ces annexes — travail de suivi.
- Les sources des diagrammes se trouvent dans `docs/diagrams/*.mmd`. Les blocs Mermaid sont intégrés directement dans le markdown afin que les visionneuses Markdown les affichent nativement ; des outils externes comme Kroki peuvent générer des SVG ou PNG à partir des fichiers autonomes pour l'inclusion dans le PDF.

### C.4 Contrôle d'application

- `.github/workflows/docs-drift.yml` (#672) exécute `tools/docs/drift_check.py` sur les PR qui touchent aux fichiers sources (simple rappel, jamais bloquant) et chaque semaine (ouvre une PR de rapport de dérive).
- Contrôles CI bloquants : `tests/test_931_dead_module_docs.py` échoue quand une doc présente comme actuel un module supprimé par #784 ; `tests/test_975_api_md_routes.py` et `tests/test_930_manual_api_table.py` échouent quand les références d'API citent des routes inexistantes.

### C.5 Retrait de la bannière BROUILLON

L'annexe A garde sa bannière BROUILLON tant que les éléments listés dans `docs/DOCS_MAINTENANCE.md §"When to bump the DRAFT banner"` ne sont pas confirmés. L'annexe B a été réécrite pour le modèle de visée de #784 (#931) et n'a pas de bannière.
