# Northgard rules gap audit

Reference: [Northgard: Uncharted Lands rulebook](https://www.rulespal.com/northgard-uncharted-lands/rulebook), core rules plus the Creatures module. Checked against the engine on 2026-12-31.

## Fixed in this audit

- **Remove a card:** removing a card for 2 Lore now draws two replacement cards, matching the rulebook. It remains impossible to remove Unrest.
- **Final Fame tie-break:** after Fame, ties now use controlled territories, units on the map, then buildings. Leftover resources are already counted in sets of three for Fame and are not an additional tie-break.
- **Ten-year variant:** the domination win condition is disabled when `maxYears` is 10; the game can only end on final Fame.

## Verified gaps still in the engine

### Setup and development deck

- In setup, each player draws three map tiles, chooses one for the first placement lap and one for the second, then returns the unused third tile to the shuffled tile pile. The current interactive setup chooses/deals a single tile automatically per turn. It also does not model both placement rounds as separate clockwise laps with each player's second army in a distinct territory.
- Starting resources are assigned by seat: seats 1–3 get 2 Food/2 Wood; seats 4–5 get 3 Food/2 Wood. The engine currently assigns resources from clan definitions instead.
- The base Development deck is 16 Early + 36 Advanced cards. Early cards are used in years 1–2; Advanced cards in years 3–6; Achievement cards replace the market in year 7. `buildDevelopmentDeck()` currently builds 24 early + 30 advanced entries and shuffles them together, so both counts and year gating are wrong. Card identity/effects also need an authoritative full-card transcription before this can be corrected safely.
- Setup randomly chooses the first player in the physical game. Current seed behavior should be considered a digital equivalent, but player order and setup dealing need to remain separately randomized from room creator/player-list order.

### Clan powers and creatures

The engine now applies clan bonuses at build, exploration, battle and harvest. Creature movement precedes harvest. The deck uses a player-count-dependent opening stack. Sharing creatures can be challenged after movement, and Valkyries interrupt play for combat. The year replay follows this order.

Remaining differences and limitations

- All creatures currently use the same movement priority (units, building points, resource production). The public example establishes that order for a Draugr. Individual card priorities and color variants are unverified. Exact ties resolve automatically by territory ID as requested for digital play.
- Kaija deploys automatically alongside warriors. Players cannot choose Kaija separately in a mixed stack. The engine counts two combat points and excludes Kaija from winter upkeep.
- When multiple creatures share a territory, the engine considers all effects and offers individual challenges. The flat board displays only the first creature. Creature challenges resolve sequentially, without advance declaration of all battles.
- The game resolves player attacks as soon as armies meet. Later moves can therefore use information from earlier combat rolls.

### Additional findings from the engine review

- **Second chance** — When no empty territory is available, the fallback in `continueRespawnQueue` puts units in the first territory, potentially creating opposing armies without a battle. It also runs before the victory check, which can change final standings. This is the highest priority remaining issue.
- **Stone actions** — A swap can redraw its own card when the draw pile is empty because it goes directly into discard. Stone actions currently keep the turn. Upgrading consumes no hand card and draws from the development deck after both upgrades are taken. There is no separate way to spend a turn playing a card without its effect.
- **Building spaces** — The triangle slot accepts only Runestones. It excludes regular small structures. The build menu also allows repeated structures of the same type in a territory.
- **Building effects** — Defense Towers add strength instead of casualties. Forges add defense and wood instead of a draw. Training Camps apply once per recruit click regardless of how many camps are present. Longhouses and Menhirs are custom additions.
- **Ownership** — Moving into an abandoned territory with buildings does not reliably transfer the stored building owner. Check income, combat defense, draw bonuses and final scoring after a change of control.
- **Standings** — Fixed the year label and projected final Fame, which previously omitted card and leftover resource points. Winners display first. Lower ranks tied on Fame are still displayed in seat order.

### Rules coverage to keep open

- **Card catalogue:** the engine's current development and clan cards are a locally authored approximation, not the complete verified 52-card development deck and exact 21 clan cards. Printed card exceptions override default actions, so these need card-front evidence before claiming parity.
- **Achievement market:** the rulebook randomly reveals achievements equal to player count at setup. Verify the app's selection and exhaustion behavior once the complete catalogue is transcribed.
- **Harvest trading:** the rulebook lets players trade any three resources for one resource during Harvest. The game state currently gains Harvest outputs but has no explicit trade command/phase prompt.
- **Unrest exhaustion:** the physical supply is ten Unrest cards; once exhausted, a player instead loses 5 Fame immediately and discards the top draw-pile card. The current engine inserts Unrest indefinitely.
- **Combat and retreat:** verify all-card move bonuses, simultaneous combats chosen in order, attacker/defender casualty processing, retreat splitting over several legal adjacent territories, and blocking retreat through territories involved in combat. The current retreat command selects one destination for all survivors.
- **Tile legality:** the rulebook forbids a tile placement that merges different players' units and requires continuing border lines. Keep checking irregular edge/corner cases, especially candidate placements next to multi-territory regions.
- **Building ownership and territory merging:** buildings may coexist after exploration merges territories, including duplicates of one type that were built in separate prior territories. Avoid applying the normal same-territory duplicate restriction retroactively during a merge.
