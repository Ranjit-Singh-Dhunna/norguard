# Northgard: Uncharted Lands — Rules Verification Checklist

Scope: **Base game only**, **2–5 competing players**, **live session**, **official rulebook combat ties (`defender wins`)**, **exact organic multi-square tiles**.

Items marked **[VERIFIED]** match official rulebook / user confirmation. Items marked **[NEEDS IMAGE / CHECK]** are working placeholders ready to be updated the moment a reference photo is shared.

---

## Locked Rules [VERIFIED]

- [x] **Players:** 2–5 competing players.
- [x] **Game length:** Up to 7 Years.
- [x] **Phases per Year:** Start of Year → Actions → Harvest → Winter → Creature Phase → End of Year → Victory Check.
- [x] **Start of Year:** Draw 4 cards (reshuffle discard if needed); reveal Development cards equal to player count.
- [x] **Actions:** Alternating clockwise turns (Play card / Flash / Pass). Pass discards hand, drafts 1 face-up Development card onto **top of draw pile** (Year 7 drafts **Achievement cards**). First to pass takes First Player token.
- [x] **Harvest:** Closed territory Fame (2 tiles = 1 Fame, 3+ tiles = 2 Fame) + territory & building resources/Fame. Wolves block resource production.
- [x] **Winter Upkeep (Food + Wood):**
  - 1–3 units: None
  - 4–6 units: 1 Food
  - 7–9 units: 2 Food
  - 10–12 units: 3 Food + 1 Wood
  - 13+ units: 4 Food + 2 Wood
  - Shortfall: Pay as much as possible, take Unrest card(s) onto top of draw pile (`-5 Fame` each at game end).
- [x] **Creature Spawning:** When a tile with a **Den** (cave + paw print) is explored, draw top card from Creature deck (stacked weaker → stronger: *Wolf, Brown Bear* → *Draugr, Fallen Valkyrie*) and place it in that Den's territory.
- [x] **Creature Movement (End of Year):** Mandatory move if legal destination exists; adjacent territory **prioritizing player-occupied territories**; never enters a territory with another creature; **ignores rough (yellow) borders**; blocked by impassable borders.
- [x] **Combat Ties:** **Official rulebook — ties go to the defender** (attacker loses and retreats surviving units). If all units die from casualties, territory has no army; buildings and creatures remain.
- [x] **Combat Retreats:** Losing surviving units retreat to adjacent friendly/neutral territories across **normal (white) borders only** (blocked by rough/yellow borders and active combats). Trapped units are lost.
- [x] **Buildings:** Small Buildings = **1 Wood** (small/square slots only); Large Buildings = **3 Wood** (large/octagon slots only).
- [x] **End of Year safety net:** If a player has 0 units on map, place 3 new units on a neutral territory.
- [x] **Victory Conditions:**
  - Immediate domination win at End of Year: **3 closed territories**, each containing at least **1 Large Building**.
  - End of Year 7: Highest total **Fame** (minus `-5` per Unrest card).

## Verified Rulebook Edge Cases [VERIFIED]

- [x] **Explore tile merging two occupied territories:** **Illegal** — Explore cannot place a tile that merges opposing players' units into the same territory (cannot trigger combat). Same-player merges with duplicate buildings are allowed.
- [x] **Unrest count on Winter shortfall:** Pay as much Food/Wood as able, then take **1 Unrest card** total onto top of draw pile (`-5 Fame` each at game end).
- [x] **Creature movement tie-break:** Card priority first → adjacent player-occupied territories → never into another creature → ignores rough yellow borders → ties broken by **First Player**.
- [x] **Year 1 Winter:** **Mandatory every year including Year 1** (uses the same Food + Wood table).
- [x] **End of Year 7 Final Fame tie-breaker:** (1) Most remaining resources (`Food + Wood + Lore`) → (2) Most territories controlled → (3) Most units on map → (4) Most buildings on map.
- [x] **Starting deck:** 6 base cards + 1 unique Clan card = **7 cards total** per player starting draw pile.
- [x] **Altar of Kings (Large, 3W):** **+3 Fame** at Harvest / end of year even if open.

## Pending Fine-Tuning [OPTIONAL IMAGE CHECK]

- [ ] **Exact 6-face Combat Die distribution** (current: Blank / 1A / 2A / 3A / 1S / 1A-or-1S hybrid).
- [ ] **Full base-game tile catalog** beyond our starter 8 tiles + verified `tile_den_bear_01`.
- [ ] **Exact Development, Clan, and Achievement card copy counts.**
- [ ] **Exact additional Building variants** (Longship, Brewery, Market, etc.).
