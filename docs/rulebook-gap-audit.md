# Norguard gameplay audit

The [public rules reference](https://www.rulespal.com/northgard-uncharted-lands/rulebook) informed this review. Norguard uses its own card pool, creature preferences and digital turn flow.

## Changes in this pass

- Each player chooses and places one legal starting tile during interactive setup. Unused tiles return to the deck. A replacement is offered if a hand is blocked. Starting supplies follow seat order.
- The market advances from early to advanced to achievements. Long matches refill tiers from a fresh shuffled batch of the game's own cards.
- Stone actions consume a turn. Swapping keeps the spent card out of the draw pool. Upgrades cost 3 Stone and add a remaining clan upgrade without consuming a hand card.
- Buildings follow occupation. Vacated buildings have no owner. A contested building retains its defending owner until combat resolves. Triangle slots accept small buildings. New construction cannot duplicate a type within a territory. Merged Training Camps each contribute once per recruit action.
- Towers inflict defensive casualties. Forges give a draw next year. Longhouses and Menhirs are additional local structures.
- Players can choose when to deploy Kaija and include the bear in a partial friendly move. Retreats can be divided across multiple exits using the battle panel.
- Interactive harvest offers repeatable trades before winter. Quick-start simulations skip trading. When Unrest runs out, another shortage costs Fame and a draw-pile card.
- Victory precedes respawn. If a player has no safe site, the game tries the first legal frontier placement. If none exists, troops remain in reserve.
- In Norguard, creatures move after Harvest, trading and Winter, with Fallen Valkyries going last. The tabletop creature phase comes before Harvest. Creatures have distinct movement preferences by species. Wolves seek resources, bears seek buildings, and Draugr and Valkyries favor armies with different secondary criteria. Equal scores use a stable automatic tie-break. The flat board displays multiple creatures in a territory.

## Remaining differences and open issues

1. Combat interrupts movement immediately. There is no opportunity to declare several simultaneous attacks and choose their order. Retreat routes do not account for future battles.
2. Construction uses a shared supply of two copies per player for each small building type and one copy per player for each large type.
3. The market uses original effects and quantities. Reserved final-year achievements are visible from setup. Creature preferences use species, without individual miniature colors or card-specific variants.
4. Returning players can choose a legal frontier placement in multiplayer. If the deck has no legal site and no neutral territory later opens, the player can remain without troops.
5. If another player remains connected, the multiplayer server applies a default decision after a 60-second reconnect window during the match. The pre-match clan draft still requires each player.
6. Hosts can select a 7- or 10-year match. There is no team scoring mode.

## Verification

The engine suite includes multi-year simulations and targeted tests for setup, progression, building control, trades, retreat splitting, respawn, and Unrest. Browser interaction and multiplayer reconnection require separate verification.
