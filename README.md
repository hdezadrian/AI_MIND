# AI_MIND — Incremental

## What you made

AI_MIND is a browser-based incremental/clicker game about building an AI company from scratch. You start by manually processing "threads" — clicking to complete phrases and earn tokens — and reinvest those tokens into scaling up: hiring more processing threads, building out a data center (server racks, RAM, GPU power), staffing departments (Core AI & Engineering, Product & Strategy, Ethics & Compliance) that generate Research Points, and climbing a seven-node AI Tree that runs from a simple Linear Script all the way to a Technological Singularity.

On top of the core loop there's a milestone system with claimable rewards, a rebirth/prestige system that resets your run in exchange for permanent Research Point gains (with escalating token/RP requirements every time), a settings panel with manual save and wipe options, and sound effects tied to key actions (purchases, clicks, navigation). Everything is built with plain HTML, CSS, and JavaScript, with progress persisted to `localStorage`.

## How Codex helped

This project was built with the help of an AI coding assistant working directly in the codebase — reading and editing `game.js`, `style.css`, and `index.html` in place rather than just describing changes. Over the course of development it:

- Implemented the core click-to-earn thread mechanic and scaled it into a full upgrade economy (click multipliers, bonus multipliers, cooldown reducers).
- Designed and built the Data Center (server racks, RAM, GPU power) and Departments (staff, Research Point generation) systems end to end, including the visual server/desk-icon grids.
- Built the seven-node AI Tree from scratch: data model, unlock logic tied to tokens/RP/rebirths, the horizontal node UI with dashed connectors, and hover tooltips.
- Reworked the milestone system so rewards are claimed manually instead of auto-granted, and fixed scroll-position bugs along the way.
- Tuned game balance repeatedly based on feedback (rebirth costs, Research Point rates, visual grid sizes) and cleaned up dead code (an old leaderboard/Supabase integration, unused AI Tree phases) as the design evolved.
- Wired up sound effects for purchases, thread clicks, and navigation without touching unrelated parts of the game loop.

Each change was made iteratively, in response to specific, often very precise instructions, with the assistant reading the existing code first so changes stayed consistent with what was already there.

## How to play / controls

1. **Click the left panel** ("processing threads") to advance your active threads. Finishing a phrase pays out tokens.
2. **Buy more threads** and **thread upgrades** (Click Multiplier, Phrase Bonus, Speed) from the right-hand panel to earn tokens faster.
3. **Invest in the Data Center** (right panel) to generate tokens passively — Server Racks produce a base rate, RAM boosts it, GPU Power speeds up how often it ticks.
4. **Hire Departments** (right panel) to generate Research Points automatically — Core AI & Engineering, Product & Strategy, and Ethics & Compliance each have their own rate.
5. **Unlock the AI Tree** (right panel) by spending tokens, Research Points, and sometimes rebirths to progress from Linear Script to Technological Singularity. Hover any node to see its requirements.
6. **Claim milestones** from the bottom navigation as you hit their conditions — rewards aren't automatic, you have to click "claim."
7. **Rebirth** (bottom navigation) once you meet the token/RP requirement to reset your run for a permanent boost — costs double each time you do it.
8. Check **Database** for your lifetime stats, and **Settings** to manually save or wipe your progress.

Progress saves automatically to your browser's local storage.
