# Changelog

All notable changes to this project are documented here.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
versioning follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Games: permanent catalog (title + picture, "Jeux" page) and a "Jeux" event tab where each participant answers keen / why not / no thanks; the group result ranks the games and organizers mark the ones to take along. Included in the admin export/import.

### Security
- IBANs are encrypted at rest (AES-GCM, `SETTINGS_ENC_KEY`), transparently decrypted by the backend; existing plaintext IBANs are encrypted at startup. Without the key they stay in plaintext as before.

## [0.3.0] - 2026-12-02

### Fixed
- "⋯" menus are no longer clipped by their card (e.g. the event header): the list now floats above the page and flips up near the bottom of the screen.
- Breakfast/slopes grids no longer re-save a custom quantity on blur when it did not change (spurious `PUT …/consumption`).
- Plural forms ("1 jour / 2 jours", invite use count) use the i18next v21+ `_one`/`_other` suffixes.

### Changed
- Menus grid: one compact line per recipe (name, people, delete on hover), so several recipes in a slot stay readable; event pages use up to 1600 px wide screens.
- Complete visual redesign of the frontend (no behaviour or API change): new colour tokens and default "piste blue" palette, self-hosted Bricolage Grotesque + Atkinson Hyperlegible fonts, event header styled as a lift pass, bottom tab bar on mobile, full-screen forms on phones, product lists rebuilt around a quick-add row, clearer quantity modes and mobile-friendly rows. All 13 palettes, dark mode and colorblind mode are kept. Design notes: `docs/superpowers/specs/2026-12-01-refonte-visuelle-design.md`.
- Native browser `confirm`/`prompt`/`alert` dialogs replaced by in-app dialogs; toasts confirm actions, with undo on some deletions.
- Number fields in product lists and menu cells now save on blur/Enter instead of on every keystroke.

### Added
- Menus tab: hovering a recipe name for 550 ms shows its photo and ingredients (library and grid); hides as soon as the pointer leaves.
- Event page: "All events" link; the "Events" navigation item returns straight to the selected event (and to the list from that event's page).
- Profile: save bar that stays in view, shows whether there are unsaved changes, with a discard button.
- Duplicate an event (event ⋯ menu, staff): copies tabs, lists, day-by-day menus and venue details, optionally the participants; votes, consumption, candidate lodgings and purchases are not copied. `POST /api/events/{id}/duplicate`.
- Diet and allergies in the profile (vegetarian, vegan, gluten-free, lactose-free, no pork, no alcohol + free allergy words). Shown to fellow participants; the Menus tab lists the group's needs and flags recipes whose ingredient names conflict (heuristic, to double-check). Meals API now includes recipe ingredients.
- Shopping list: share as plain text (native share sheet or clipboard) and print view with checkboxes.
- Mobile shopping page (/m) works offline: last data kept on the phone, changes queued and sent when the network is back, offline banner and pending counter.
- Menus tab: tap "+" in a meal slot to pick a recipe (same call as drag-and-drop), usable on touch screens.
- Tab bar: move tabs left/right from the tab menu (same reorder call as drag-and-drop).
- Admin export/import: file size shown on selection (import) and after generation (export), with a warning if it exceeds the configured limit.
- Admin → Paramètres: import/export size limit (`MAX_IMPORT_SIZE_MB`) is now adjustable live, no redeploy needed.

### Fixed
- Nginx's default 1MB body-size limit silently rejected export/import uploads before they ever reached the backend; now set well above the backend's cap. Import failures are now surfaced as an on-page error instead of failing silently.

## [0.2.0] - 2026-08-01

### Added
- Admin section: export/import of recipes, cocktails, event history and users (including password hash) as a portable JSON bundle, with a preview step before importing.
- Admin section: "Mise à jour" — versioned SQL migrations for schema changes AutoMigrate can't safely do on its own (renames, backfills), applied one at a time with a dry-run step. See `UPGRADE.md`.

### ⚠️ Base de données
- Adds a `SCHEMA_VERSION` setting (defaults to `1` on existing installs, no action needed).
- Demo migration `0002_add_demo_notes_column` (harmless, inert column) is available in Admin → Mise à jour to verify the pipeline — see `UPGRADE.md` Cas 2. Confirmed backward-compatible: the site stayed fully functional after applying it, before any code/`REPO_REF` change.

### Changed
- Fresh deployments no longer auto-seed demo recipes/cocktails (Mojito, Margarita, etc.). Existing deployments keep whatever was already seeded.

### Fixed
- Ingredient autocomplete now also works on non-voted (organizer) matrix lists, not just voted ones.

## [0.1.0] - 2026-08-01

First tagged release. CampMenu was already in daily use before this point;
this tag marks the start of versioned releases going forward.

### Added
- `campmenu-dev` staging namespace and `dev` branch, so changes can be
  validated in a real deployed environment before reaching `main`/prod.
- Ingredient autocomplete (fuzzy suggestions against the shared ingredient
  referential) on the desktop matrix "new article" input.
- New lists created from within an event default to "event-specific" scope.

### Fixed
- Ad-hoc/mobile shopping items were being saved as voted lists by default
  (GORM zero-value gotcha).
