# scholes

A medieval trading-hall game that teaches FX options, from spot to vanna and volga.

![The trading hall](docs/previews/hall.png)

## Layout

| Path | What it is |
|---|---|
| `assets/blender/` | Script that builds every model, and the editable `.blend` |
| `public/models/` | Exported characters, animations, props and hall |
| `src/game/` | The hall: player, characters, guard scene. Dialogue is in `script.ts` |
| `src/ui/` | Joystick, buttons and dialogue panel |
| `src/lib/saves.ts` | Player login and saves (not wired in yet) |
| `supabase/migrations/` | Database tables and access rules |
| `tests/` | Database rules, and a browser play-through of the hall |

## Setup

```bash
npm install
cp .env.example .env.local   # add your Supabase URL and publishable key
npm run dev                  # add -- --host to open it on your phone
npm test
npm run typecheck
npx playwright install chromium && npm run smoke   # plays the hall in a browser
```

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
