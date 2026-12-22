# scholes

A medieval trading-hall game that teaches FX options, from spot to vanna and volga.

![The town](docs/previews/town.png)

## Layout

| Path | What it is |
|---|---|
| `assets/blender/` | Script that builds every model, and the editable `.blend` |
| `public/models/` | Exported characters, animations, props and hall |
| `src/game/` | The world: town, hall, player, film, a day at the desk |
| `src/game/market.ts` | The rules of pricing, with no graphics |
| `src/game/script.ts` | Dialogue, tutorial steps and the opening film |
| `src/game/progress.ts` | What gets saved, and what the shops sell |
| `src/ui/` | Title, lessons, panels, shops, joystick. The teaching pictures are in `figures.tsx` |
| `src/lib/saves.ts` | Guest play, login and saves |
| `supabase/migrations/` | Database tables and access rules |
| `tests/` | Pricing and database rules, and full play-throughs in a browser |

## Setup

```bash
npm install
cp .env.example .env.local   # add your Supabase URL and publishable key
npm run dev                  # add -- --host to open it on your phone
npm test
npm run typecheck
npx playwright install chromium && npm run smoke   # plays the hall in a browser
```

Without a Supabase project the game still runs, and saves stay on the device.

In Supabase, turn on anonymous sign-ins and manual linking, and include `{{ .Token }}` in the
login and email-change templates so players receive a code.

## Models

Rebuild everything (Blender 4.2 or newer). This replaces hand edits:

```bash
FX_OUT=public/models FX_BLEND=assets/blender/fx_models.blend \
  blender --background --python assets/blender/build_fx_models.py
```

To keep hand edits, open `fx_models.blend`, make your changes, set `REBUILD = False` in the script,
set `OUTPUT_DIR` to your `public/models` folder, and run it from Blender's Scripting tab.
