---
title: SlyLED
tagline: Source-available three-tier stage-lighting control with local-first AI calibration.
layout: hero
cta_primary:
  label: Download (Windows · Linux · Docker · Android)
  href: https://github.com/SlyWombat/SlyLED/releases/latest
downloads:
  - label: Windows installer
    href: https://github.com/SlyWombat/SlyLED/releases/latest
    file: SlyLED-Setup.exe
  - label: Linux (x86_64 / aarch64)
    href: https://github.com/SlyWombat/SlyLED/releases/latest
    file: SlyLED-<version>-linux.tar.gz
  - label: Docker (Linux hosts)
    href: https://github.com/SlyWombat/SlyLED/pkgs/container/slyled
    file: ghcr.io/slywombat/slyled
  - label: Android
    href: https://github.com/SlyWombat/SlyLED/releases/latest
    file: slyled-android.apk
cta_secondary:
  label: Watch the 90-second demo
  href: /slyled/demo
hero_image: /slyled/screenshots/spa-dashboard.png
---

# Stage lighting that belongs to you

Design shows in a true 3D stage model. Set up a moving head in two
steps, then let a $30 USB webcam track performers for it. Run the rig from your browser, a phone in your
pocket, or an ESP32 gyro on the wall — all of it over your own
network, with none of your data leaving the building.

SlyLED is a complete orchestrator + performer + bridge stack for
theatres, event productions, and creative-tech spaces that want the
capabilities of a grandMA3 console without the $60 000 entry ticket.
It ships as a single Windows installer (or macOS bundle, or Android
APK) and source-available firmware that runs on hardware you can buy
at your neighbourhood electronics shop.

## What makes it different

- **Camera tracking without tracking hardware** — no beacons, no IR
  wands. Each moving head is set up once (save a Home pose, confirm which
  way pan and tilt move); a webcam watching the stage then finds
  performers and the heads follow them.
- **Local-first vision AI** — camera exposure, gain, and white
  balance tuned by a vision model running on the operator's own
  machine via Ollama. Cloud is optional, never required.
- **Three control surfaces, one engine** — DMX faders in the browser,
  gyroscope aim from a phone, wall-mounted gyro gyros. Claim / release
  semantics keep two operators from fighting over the same beam.
- **Bilingual documentation, code-synchronised** — the user manual is
  a build artefact. Edit the markdown sources in English or French,
  rerun the build, and every PDF / DOCX / in-app help fragment updates
  together. The glossary hovers in the app; the diagrams render from
  the same Mermaid source that ships with the code.
- **Three-tier, open, inspectable** — read the code path from the SPA
  click all the way to the DMX byte on the wire. One repository.

## Who it's for

- Community theatres priced out of enterprise consoles.
- Experimental / devising companies who want the lighting logic under
  version control with the rest of the production.
- Maker spaces, escape rooms, immersive installations where the stack
  needs to do double duty as a sensor platform.
- Integrators who want a consumer-price demo rig that reads the same
  MVR / GDTF profiles the pro world exchanges.

## Licensing

SlyLED is distributed under the [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0/) licence — **free for personal, hobbyist, educational, research, and nonprofit use**. Paid client engagements, corporate internal use, embedded products, and paid services built on SlyLED require a separate commercial licence. See [licensing details](/slyled/licensing) or email <info@electricrv.ca>.
