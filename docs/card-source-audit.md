# Northgard: Uncharted Lands card source audit

This note records card information that can currently be checked against public sources. It is not a complete card transcription. Do not treat the existing prototype catalog in `packages/engine/src/data/cards.ts` as the official printed deck unless an entry is listed here with a source.

## Verified component counts and setup

- The retail core rules list **52 Development cards: 16 Early and 36 Advanced**.
- They list **21 Clan cards: one initial card and two upgrades for each of seven clans**.
- Each player starts with six Starting cards: Recruit, Explore, Move, Build, and two Feast wild cards. The player adds the clan's initial card to make a seven-card starting deck.
- The regular game runs seven years. Year 7 uses Achievement cards in place of Development cards.

Sources: [official Hachette product page](https://www.hachetteboardgames.com/products/northgard-uncharted-lands), [public English core rulebook](https://www.rulespal.com/rulebooks/northgard-uncharted-lands.pdf), [Meeple Mountain review](https://www.meeplemountain.com/reviews/northgard-uncharted-lands/).

## Publicly verifiable card faces or text

| Card | Verified public information | Source / limit |
| --- | --- | --- |
| Recruit, Explore, Move, Build | The four basic starting actions. | Core rulebook, Actions section. |
| Feast | Starting wild card; lets its player choose one of the four basic actions. Players have two. | Core rulebook and [Meeple Mountain review](https://www.meeplemountain.com/reviews/northgard-uncharted-lands/). |
| Scout Camp | Explore card. Printed exception: “Instead of placing the drawn tile, you may put it on the bottom of the pile and draw 1 new tile.” The illustrated example shows a fame value of 1. | Core rulebook, Anatomy of a Card; retail photo below. |
| Upgraded Town Hall | A flash card. The rules example identifies it as Recruit-2 and shows fame value 1. | Core rulebook, Recruit action example. |
| Mercenary | Recruit 1; its unit may be placed in a neutral territory; fame value 1. | Readable retail card front in [GeekDad's 2022 component photos](https://geekdad.com/2022/10/reaping-the-rewards-northgard-uncharted-lands/). |
| Infiltration | Move x3; may move through enemy territories without stopping. | Readable retail card front in [GeekDad's 2022 component photos](https://geekdad.com/2022/10/reaping-the-rewards-northgard-uncharted-lands/). |
| Carpentry Mastery | Build x2; the two buildings cannot both be large (the printed text says one must be small); fame value 2. | Readable retail card front in [GeekDad's 2022 component photos](https://geekdad.com/2022/10/reaping-the-rewards-northgard-uncharted-lands/). |
| Bribery | Special: move up to two enemy units from one territory to an adjacent territory, ignoring rough borders; resolve combat if this triggers one; fame value 3. | Readable retail card front in [GeekDad's 2022 component photos](https://geekdad.com/2022/10/reaping-the-rewards-northgard-uncharted-lands/). |
| Market Place | Draw 2 cards. | Readable retail card front in [GeekDad's 2022 component photos](https://geekdad.com/2022/10/reaping-the-rewards-northgard-uncharted-lands/). |
| Negotiation | Choose one: take any 1 card from your discard pile or draw 1 card; fame value 2. | Readable retail card front in [GeekDad's 2022 component photos](https://geekdad.com/2022/10/reaping-the-rewards-northgard-uncharted-lands/). |
| Simple Living | Build card; printed exception: “You can build for less [Wood] (a small building becomes free)”; fame value 1. | Retail photo is readable for the effect, but the precise top icon is partly cropped; do not infer the icon count from this photo. |
| Wood Monopoly | Special action; collect 3 Wood; fame value 2. | Retail photo in [GeekDad's 2022 component photos](https://geekdad.com/2022/10/reaping-the-rewards-northgard-uncharted-lands/). |
| Cunning Merchant | Draw 3 cards, keep 1, and return 2 to the top of your draw pile; fame value 1. | Retail photo in [GeekDad's 2022 component photos](https://geekdad.com/2022/10/reaping-the-rewards-northgard-uncharted-lands/). |
| Hunters | Recruit one unit next to each Food symbol in your territories, buildings included; each territory supplies recruits for its own apples, and you may recruit fewer. | Printed card photo plus [designer ruling in the FAQ](https://www.rulespal.com/northgard-uncharted-lands/faq/hunters-recruit-count). |
| Hugin & Munin | Explore from any open territory on the map. The FAQ clarifies that one discovery may be made from any open land, whether or not you have units there. | Printed card photo plus [designer ruling in the FAQ](https://www.rulespal.com/northgard-uncharted-lands/faq/munin-and-hugin-discovery). |
| Shieldbearers | During each combat, cancel 1 skull inflicted by the defender. | Retail photo in [GeekDad's 2022 component photos](https://geekdad.com/2022/10/reaping-the-rewards-northgard-uncharted-lands/). |
| Fishing / Erudition / Wood Monopoly | The rulebook reproduces these special-action card examples; visible excerpts show Fishing gains 3 of a resource, Erudition scales with an icon count, and Wood Monopoly scores from comparative Wood icons. | Core rulebook special-action examples; card overlap/crop prevents exact complete transcription for all text. |
| Unrest | No action effect, cannot be removed, and costs 5 Fame at game end. | Core rulebook, Winter section. |
| Wood Trader | Achievement example. Printed effect: gain 2 Fame for each Wood icon on your territories, including buildings; its final Fame marker is variable. | Core rulebook, Anatomy of a Card. |
| Resourceful People | A Clan-card example; its title and top-row icons are visible in the rulebook. The full printed effect cannot be read from the public rulebook reproduction. | Core rulebook, Upper Box Layouts. |
| Negotiation, Greater Trade Routes, Scouts | Names are visible in the rulebook component/example images. Their complete printed effects are not provided there. | Core rulebook component and Anatomy pages. |

The [Crowdfunding Agency's public gallery](https://crowdfunding-agency.com/northgard-uncharted-lands/) shows seven low-resolution card fronts. More importantly, [GeekDad's final retail component review](https://geekdad.com/2022/10/reaping-the-rewards-northgard-uncharted-lands/) includes two close-up photographs of general cards and a photograph of clan cards. They expose several printed effects, but the photos are still angled/cropped and do not show all 52 Development fronts or all 21 Clan fronts in readable form. A second card image on that page is a crowded spread and should only be used where the entire printed text is clearly legible.

## Code changes based on a readable retail front

- The prototype `Raiding Party` entry is now the verified **Mercenary** card: Recruit 1, allow placement in a neutral territory, and 1 end-game Fame. The recruit action's neutral-territory exception is represented on that action so it does not grant neutral placement to every Recruit card.
- Other cards listed above are source evidence only for now. The current catalog still contains fabricated entries and repeated development-card IDs; this source pass does not make the full deck accurate. Do not present it as a complete transcription.

## Do not merge prototype data with the retail set

The [2019 public development-card preview on BoardGameGeek](https://boardgamegeek.com/thread/2449090/preview-development-cards-in-northgard-uncharted-l) describes an earlier **43-card** development pool. The retail core rulebook lists **52 cards**, split into 16 Early and 36 Advanced. Names/effects from that older preview should not be used to fill retail-set gaps without confirming the actual retail front.

## Remaining work for an accurate catalog

Public sources found so far do not expose readable fronts for every card. Exact printed text, action icons/values, flash status, fame, and the full list remain unverified for most Development cards and nearly all Clan cards. Keep those entries marked as prototype data until a public, readable source for the retail cards is found; do not infer effects from card names or from the video game.
