# scholes

A medieval trading-hall game that teaches FX options, from spot to vanna and volga.

![The trading hall](docs/previews/hall.png)

## Layout

| Path | What it is |
|---|---|
| `assets/blender/` | Script that builds every model, and the editable `.blend` |
| `public/models/` | Exported characters, animations, props and hall |
| `src/lib/saves.ts` | Player login and saves |
| `supabase/migrations/` | Database tables and access rules |
| `tests/` | Checks the database rules on an in-memory Postgres |

## Setup

```bash
npm install
cp .env.example .env.local   # add your Supabase URL and publishable key
npm test
npm run typecheck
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
