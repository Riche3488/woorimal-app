# Barn interactions implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement each task in this session. Steps use checkbox syntax for tracking.

**Goal:** Freely place collected decorations and react to squirrel taps.
**Architecture:** Add optional normalized positions to the existing decoration state, keep legacy slots, and persist a complete draft through GameProvider. Share a layered scene between home and the modal editor; animate the independent squirrel layer.
**Tech Stack:** Expo, React Native, TypeScript, Reanimated, AsyncStorage, Jest.
**Spec:** `docs/superpowers/specs/2026-12-03-barn-interactions-design.md`

## Global Constraints

- Only collected decorations move. Keep existing unlocks and the three-item limit.
- No new native dependencies, network calls, credits, account or server writes.
- Use existing save queue, reduced motion and haptics settings.

## Review Focus

- Legacy/corrupt saves: retain slots, filter invalid coordinates and clamp bounds.
- Responsive scene: relative positions survive resize; drag uses measured canvas width.
- Cancellation and interruption: draft edits do not touch persisted state.
- Failed writes: keep draft, show retry, never report a failed save as successful.
- Repeated taps/unmount/reduced motion: clear timers and return squirrel to idle.

## Task 1: Position rules and persistence

Files: `src/core/barn-layout.ts`, `src/core/decorations.ts`, `src/data/save-activity.ts`, `src/state/GameProvider.tsx`; core and provider tests.
Interfaces: `DecorationPosition { x: number; y: number }`, `BarnLayout { equipped: Slots; positions: DecorationPositions }`, `saveBarnLayout(layout): Promise<void>`.

- [x] Write tests for round-trip positions, invalid input, locked/duplicate items and legacy defaults; run and see failures.
- [x] Implement bounded relative coordinates and atomic layout reducer using latest unlocks, expose provider write.
- [x] Run core/persistence tests and TypeScript.

## Task 2: Drag editor and entry points

Files: `src/components/BarnDecorations.tsx`, `src/components/BarnEditor.tsx`, home, DecorationAlbum and editor tests.
Consumes: Task 1 layout and persistence API.

- [x] Write failing tests for select/move/save/cancel and failed writes.
- [x] Implement measured drag canvas, accessible directional moves, draft add/remove/reset and save/error controls; wire both entry points.
- [x] Run interaction and existing home/album tests.

## Task 3: Squirrel reaction and verification

Files: `src/components/HeroScene.tsx`, `src/components/art.tsx`, `assets/art/index.ts`, optimized background and reaction tests.

- [x] Write failing tests for tap/repeat/idle restoration and reduced motion.
- [x] Layer existing art, animate only squirrel; respect haptics and clear timers.
- [x] Run full Jest suite, TypeScript, web export and visual/device checks when available. Review diff and document results.

## Verification (2026-12-03)

- `npm.cmd test -- --runInBand`: 61 suites, 373 tests passed.
- `npx.cmd tsc --noEmit`: passed.
- `npx.cmd expo export --platform web --output-dir .superpowers/barn-validation/web-final`: passed.
- Android emulator: dragged an equipped decoration to the roof, saved, force-stopped and reopened the app; position persisted. Moved it again and cancelled; the saved position stayed unchanged. Reset to the original positions after validation.
- Android emulator: verified squirrel cheer image, greeting, repeat taps and return to idle. Screenshots are local at `.superpowers/barn-validation/`.
- Fixed native ScrollView stealing decoration drags by blocking native responder interception and locking scrolling during dragging. Fixed the existing maxWidth/aspectRatio interaction by constraining the outer frame.
- Failed-layout writes are discarded both when their own write fails and when an earlier queued write fails, so cancelling cannot replay a draft later. Both cases have provider regression tests.
- Independent review: no Critical/Important findings remain. Minor follow-up: web keyboard users select decorations through palette buttons; the extra scene button itself has no Enter/Space handler. Android activation is explicitly supported and unit-tested. Real spoken TalkBack/VoiceOver output and live OS reduced-motion changes were not device-tested.
- Existing art reused, optimized background 18KB; generation credits used: 0.
