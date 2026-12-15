# Fjord Rheostat

A responsive HTML5 canvas game about balancing Arctic cargo lanes with rheostat-controlled conveyor speeds.

## Run

Open `index.html` in a modern browser, or serve the folder locally:

```powershell
python -m http.server 8080
```

Then visit `http://localhost:8080`.

## Controls

- `1`–`5`: select a lane
- `←` / `→`: decrease or increase resistance
- Mouse or touch: drag a lane dial
- `P`: pause or resume
- `R`: restart the current level
- `D`: toggle the debug panel
- `[` / `]`: decrease or increase debug spawn interval
- `Enter`: continue through menus

## Levels

1. Rheostat Training - 2 lanes, tutorial, target 10
2. Glacier Crisis - 3 lanes, moving icebergs, target 20
3. Calving Season - 4 lanes, crossings and calving, target 28
4. Whiteout Shift - 4 lanes, blizzards and rheostat surges, target 36
5. Fjord Master - 5 lanes, combined hazards, target 50

Clean deliveries build combos and extend the timer. Cargo collisions and iceberg impacts consume the impact limit and reset combos.

## Files

- `index.html` - page layout and HUD
- `style.css` - responsive visual system
- `game.js` - game loop, states, levels, mechanics, audio, particles, and save data
- `PHASE_PROMPTS.md` - original 25-phase build specification

Progress, unlocked sectors, best scores, and stars are stored in `localStorage` with a safe fallback.
