# Fjord Rheostat - 25 Phase Build Prompt

## Block A: Foundation (Phases 1-5)

Phase 1: Create `index.html`, `style.css`, and `game.js`. Add a responsive 16:9 letterboxed canvas, HUD containers, the game loop with delta time, and a debug FPS counter.

Phase 2: Implement all 9 states with transitions. Build the menu, level select for 5 levels, and level intro. Support Enter and mouse navigation.

Phase 3: Render the Arctic environment: sky gradient, mountains, glaciers, animated water, ice platforms, parallax, and reusable `drawEnvironment(level)`.

Phase 4: Create the `Conveyor` class for straight and bent paths, belt speed, direction, animation, and lane delivery points.

Phase 5: Build the left rheostat panel with a dial, resistance readout, speed, status light, glow, and active lane selection.

## Block B: Core Mechanics (Phases 6-10)

Phase 6: Implement `speed = maxSpeed × (1 - resistance)` with easing and minimum movement. Add drag, click, arrow keys, and 1-5 selection.

Phase 7: Create `Cargo`, lane spawn timers, glowing cargo, delta-time path movement, and delivery detection.

Phase 8: Add cargo-cargo and cargo-iceberg collision checks, proximity warnings, impact animation, penalties, and combo reset.

Phase 9: Implement 1x/2x/3x/5x/7x combos, clean deliveries, timer extensions, popups, and timer warnings.

Phase 10: Complete the top and bottom HUD with live level, timer, score, cargo, combo, impacts, controls, and instructions.

## Block C: Obstacles and Level System (Phases 11-12)

Phase 11: Create moving `Iceberg` hazards with drift patterns, size variation, warnings, temporary blockage, and collision handling.

Phase 12: Move level values into a `LEVELS` array and provide `loadLevel(n)` with clean state resets.

## Block D: The 5 Levels (Phases 13-17)

Phase 13: Level 1 Rheostat Training - 2 lanes, tutorial, target 10, 2 collision limit, generous timer.

Phase 14: Level 2 Glacier Crisis - 3 lanes, icebergs, target 20, 3 collision limit.

Phase 15: Level 3 Calving Season - 4 lanes, crossings, frequent icebergs, calving splashes, target 28.

Phase 16: Level 4 Whiteout Shift - 4 lanes, blizzards and temporary resistance surges, target 36.

Phase 17: Level 5 Fjord Master - 5 lanes, merged junctions, all hazards, shortest timer, target 50, final victory stats.

## Block E: Polish Systems (Phases 18-22)

Phase 18: Add pooled delivery, collision, splash, and combo particles.

Phase 19: Add Web Audio synthesized conveyor, click, delivery, collision, combo, timer, and victory sounds.

Phase 20: Add unlocks, best scores, stars, `localStorage`, and continue flow.

Phase 21: Add pause, restart, level summary, game over, retry, and menu screens.

Phase 22: Add responsive desktop, tablet, phone, touch drag, large targets, and orientation support.

## Block F: Balance and Finish (Phases 23-25)

Phase 23: Tune all level values and add a live debug panel.

Phase 24: Audit state transitions, restart resets, timers, collisions, pause, resize, and level flows.

Phase 25: Add final instruction, loading, transition, and visual polish; deliver a GitHub-ready README and structure.
