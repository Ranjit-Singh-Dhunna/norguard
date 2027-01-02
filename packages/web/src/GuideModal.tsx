import { useState } from 'react';
import { BUILDING_LIST, CLAN_LIST, CREATURES } from '@norguard/engine';
import { WINTER_UPKEEP_TABLE } from '@norguard/shared';
import { FameIcon, FoodIcon, StoneIcon, WoodIcon } from './Icons';

interface GuideModalProps {
  onClose: () => void;
}

const PAGES = [
  'Overview',
  'Year Flow',
  'Map & Borders',
  'Stone & Cards',
  'Combat',
  'Creatures',
  'Buildings & Clans',
] as const;

const CREATURE_PRIORITIES = {
  units: 'Most units',
  buildings: 'Most building points',
  resources: 'Most resources',
};

export function GuideModal({ onClose }: GuideModalProps) {
  const [page, setPage] = useState(0);

  return (
    <div className="modal-backdrop" style={{ zIndex: 90 }} onClick={onClose}>
      <div className="guide-modal" role="dialog" aria-modal="true" aria-labelledby="guide-title" onClick={(e) => e.stopPropagation()}>
        <div className="guide-head">
          <div>
            <div className="meta-eyebrow">PLAYER GUIDE · PAGE {page + 1}/{PAGES.length}</div>
            <h2 id="guide-title">{PAGES[page]}</h2>
          </div>
          <button aria-label="Close guide" style={{ padding: '4px 10px' }} onClick={onClose}>×</button>
        </div>

        <div className="guide-tabs">
          {PAGES.map((label, i) => (
            <button
              key={label}
              className={i === page ? 'primary' : ''}
              onClick={() => setPage(i)}
            >
              {i + 1}. {label}
            </button>
          ))}
        </div>

        <div className="guide-body">
          {page === 0 && (
            <div className="guide-section">
              <p><b>Norguard: Uncharted Lands</b> is a 2–5 player Nordic territory-control deckbuilder played over <b>7 or 10 years</b>. The host chooses the match length in the lobby.</p>
              <div className="guide-grid-2">
                <div className="guide-box">
                  <h4>Domination in 7-Year Matches</h4>
                  <p>Control <b>3 Closed Territories</b> that each contain at least <b>1 Large Building</b> (octagon slot). Victory is checked at the end of the year. The 10-year mode uses Fame scoring only.</p>
                </div>
                <div className="guide-box">
                  <h4>Final Fame</h4>
                  <p>At the end of the last year, after adding Achievement bonuses to your score, the highest <b><FameIcon size={12} /> Fame</b> wins (subtract <b>5 Fame</b> per Unrest card).</p>
                </div>
              </div>
              <div className="guide-box">
                <h4>Tie-Breakers</h4>
                <p>Each three leftover resources add 1 Fame. Break ties by most territories → most warriors on map → most buildings.</p>
              </div>
            </div>
          )}

          {page === 1 && (
            <div className="guide-section">
              <div className="guide-box">
                <h4>Setup</h4>
                <p>Pick from face-down clan cards in random order. A separate draw determines who starts. With the center tile already on the board, each player places one starting tile and deploys three warriors. Each player has 14 regular warriors total, including those three. Kaija is separate.</p>
              </div>
              <ol className="guide-steps">
                <li><b>Start of Year:</b> Draw 4 cards (+1 per Longhouse, Menhir, or Forge). Market displays Development cards (or Achievement cards in the final year).</li>
                <li><b>Actions:</b> Take turns playing 1 card each (cards marked <b>⚡ Quick</b> let you play another card right away). You can use a Stone action in place of playing a card.</li>
                <li><b>Discard All and Pick:</b> When done (or out of cards), discard your hand and pick 1 card from the market onto the top of your draw pile. First to pass claims the First Player crown for next Year.</li>
                <li><b>Harvest:</b> Wolves block terrain yields and Fame. Buildings still produce. Closed territories spanning two tiles give 1 Fame, larger ones give 2. Then trade any three resources for one. You can trade again or finish trading.</li>
                <li><b>Winter:</b> Pay Food (and Wood for large armies) based on warriors on the map. Any shortfall gives <b>1 Unrest card (−5 Fame)</b>. If the supply is empty, lose 5 Fame and a draw-pile card.</li>
                <li><b>Creatures:</b> After Winter, creatures move one at a time. Fallen Valkyries go last. See the Creatures tab for their priorities.</li>
                <li><b>Year End:</b> Check victory. If the game continues, clans without warriors can deploy up to three from reserve on safe neutral territory.</li>
              </ol>
              <div className="guide-box">
                <h4>Winter Upkeep Table</h4>
                <table className="guide-table">
                  <thead>
                    <tr><th>Warriors on Map</th><th>Cost</th></tr>
                  </thead>
                  <tbody>
                    {WINTER_UPKEEP_TABLE.map((row) => (
                      <tr key={row.minUnits}>
                        <td>{row.maxUnits > 50 ? `${row.minUnits}+` : `${row.minUnits}–${row.maxUnits}`}</td>
                        <td>
                          {row.food === 0 && row.wood === 0 ? (
                            'Free'
                          ) : (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <span>{row.food} <FoodIcon size={12} /></span>
                              {row.wood > 0 && <span>+ {row.wood} <WoodIcon size={12} /></span>}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {page === 2 && (
            <div className="guide-section">
              <div className="guide-grid-2">
                <div className="guide-box">
                  <h4>Borders &amp; Movement</h4>
                  <ul>
                    <li><b>Wood border:</b> costs <b>1 pt</b>. Allows retreats.</li>
                    <li><b>Stone border:</b> costs <b>2 pts</b> in a single Move action. Creatures ignore it.</li>
                    <li>Choose how many warriors to move together. The crossing costs the same whether one warrior or a whole group moves. Remaining Move points can be used for another crossing.</li>
                    <li>Impassable borders block movement. Open joins within one connected territory don&apos;t form a border.</li>
                  </ul>
                </div>
                <div className="guide-box">
                  <h4>Building Slots</h4>
                  <ul>
                    <li><b>Square slot:</b> Small Buildings (<b>1</b> <WoodIcon size={11} />).</li>
                    <li><b>Triangle slot:</b> Any small building, including (<b>Runestone</b>, <b>1</b> <WoodIcon size={11} />).</li>
                    <li><b>Octagon slot:</b> Large Buildings (<b>3</b> <WoodIcon size={11} />). Needed for Domination win.</li>
                  </ul>
                </div>
              </div>
              <div className="guide-box">
                <h4>Open vs Closed &amp; Explore Rules</h4>
                <ul>
                  <li>Adjacent open edges merge seamlessly into 1 larger territory (waterflow highlight shows the full connected area in the active player&apos;s color).</li>
                  <li>You can only Explore from an <b>open</b> territory you occupy.</li>
                  <li>Placements cannot merge two opposing players or seal a dangling wall inside a 4-tile corner.</li>
                  <li>Closing a territory you control scores Fame during Harvest (and immediately grants +1 Fame for Stag).</li>
                </ul>
              </div>
            </div>
          )}

          {page === 3 && (
            <div className="guide-section">
              <div className="guide-box">
                <h4>Resources</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                  <span className="res-chip"><FoodIcon size={14} /> <b>Food (Cattle):</b> Winter upkeep &amp; +1 Combat STR each</span>
                  <span className="res-chip"><WoodIcon size={14} /> <b>Wood (Pine):</b> Build structures &amp; 10+ army Winter upkeep</span>
                  <span className="res-chip"><StoneIcon size={14} /> <b>Stone (Rune):</b> Deck cycling, culling &amp; Clan Upgrades</span>
                </div>
              </div>
              <div className="guide-grid-2">
                <div className="guide-box">
                  <h4>Stone Actions (Top-Left)</h4>
                  <ul>
                    <li><b>1 <StoneIcon size={11} /> Swap:</b> Set aside 1 card from hand and draw 1 replacement.</li>
                    <li><b>2 <StoneIcon size={11} /> Cull:</b> Permanently remove 1 non-Unrest card from your deck and draw 1 replacement.</li>
                    <li><b>3 <StoneIcon size={11} /> Upgrade:</b> Add one available clan upgrade to your hand and end your turn. You keep your existing cards.</li>
                  </ul>
                </div>
                <div className="guide-box">
                  <h4>Card Decks</h4>
                  <ul>
                    <li><b>Starting (6 + 1 Clan):</b> Balanced base actions.</li>
                    <li><b>Development:</b> Drafted when you pass. Early cards are offered in years 1–2, followed by advanced cards until the last year.</li>
                    <li><b>Achievement (Gold):</b> Drafted in the final year. Dynamic empire-scoring bonuses!</li>
                    <li><b>Unrest:</b> Winter penalty, <b>-5 Fame</b> at game end, cannot be culled.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {page === 4 && (
            <div className="guide-section">
              <div className="guide-box">
                <h4>Combat Sequence</h4>
                <ol className="guide-steps">
                  <li>Spend <b><FoodIcon size={12} /> Food</b> (up to your warrior count) for <b>+1 STR</b> each.</li>
                  <li>Both sides roll <b>1 custom Combat Die</b>: Blank (0), 1 Axe (+1), 2 Axes (+2), 3 Axes (+3), 1 Skull (-1 enemy unit), or Hybrid (choose 1 Axe or 1 Skull).</li>
                  <li><b>Defense Towers add one skull each. Skulls resolve first</b> (against players only; Creatures ignore Skull casualties!).</li>
                  <li>Add surviving warriors + Food + Axes + bonuses (Fortress, Scorched Earth, Kaija worth two).</li>
                  <li><b>Highest total wins. Ties go to the Defender.</b> When retreat is required, choose an adjacent safe friendly or neutral territory. You can split survivors across legal exits. If no exit is legal, the survivors return to reserve.</li>
                </ol>
              </div>
            </div>
          )}

          {page === 5 && (
            <div className="guide-section">
              <div className="guide-box">
                <h4>How Creatures Move</h4>
                <ol className="guide-steps">
                  <li>After Winter, creatures activate in appearance order, with Fallen Valkyries after all other creatures.</li>
                  <li>They can cross wood and stone borders. Impassable borders and destinations already containing a creature are blocked.</li>
                  <li>They prefer adjacent territories with player units. If none qualify, they consider eligible empty territories. If neither group has a destination, they stay put.</li>
                  <li>Compare the priorities below from left to right. A later priority only breaks a tie. Small buildings count for 1 point and large buildings count for 3. If every priority ties, the game picks automatically.</li>
                </ol>
              </div>
              <div className="guide-box">
                <h4>Creature Priorities and Effects</h4>
                <table className="guide-table">
                  <thead>
                    <tr><th>Creature</th><th>STR</th><th>Slay Fame</th><th>Movement priorities</th><th>Ability</th></tr>
                  </thead>
                  <tbody>
                    {Object.values(CREATURES).map((c) => (
                      <tr key={c.kind}>
                        <td><b>{c.name}</b></td>
                        <td>{c.strength}</td>
                        <td>+{c.fameReward}</td>
                        <td>{c.movementPriority.map(priority => CREATURE_PRIORITIES[priority]).join(' → ')}</td>
                        <td>{c.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="guide-box">
                <h4>Challenge or Leave It Alone</h4>
                <p>A Move action lets you challenge a Wolf, Brown Bear, or Draugr sharing your territory, even if you stay put. Skip to leave it alone. A Fallen Valkyrie triggers combat automatically. Only a slay awards the creature’s Fame.</p>
              </div>
            </div>
          )}

          {page === 6 && (
            <div className="guide-section">
              <div className="guide-box">
                <h4>Buildings and Recruiting</h4>
                <p>Build in a slot you control. Each slot holds one building, and you cannot build a duplicate type in the same territory. Building pieces come from a shared supply. If a choice is missing, the build panel can explain why.</p>
                <p>Recruit from your warrior reserve into eligible territories. A Training Camp can add one extra warrior per Recruit action while you have warriors in reserve. Brown Bears and hostile creatures block recruitment.</p>
                <table className="guide-table">
                  <thead>
                    <tr><th>Building</th><th>Size</th><th>Cost</th><th>Effect</th></tr>
                  </thead>
                  <tbody>
                    {BUILDING_LIST.map((b) => (
                      <tr key={b.id}>
                        <td><b>{b.name}</b></td>
                        <td>{b.size === 'large' ? 'Large' : b.requiresStone ? 'Stone' : 'Small'}</td>
                        <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>{b.woodCost}<WoodIcon size={11} /></span></td>
                        <td>{b.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="guide-box">
                <h4>Clans</h4>
                <table className="guide-table">
                  <thead>
                    <tr><th>Clan</th><th>Ability</th></tr>
                  </thead>
                  <tbody>
                    {CLAN_LIST.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <span className="clan-dot" style={{ background: c.color }} />
                          <b>{c.name}</b>
                        </td>
                        <td>{c.powerSummary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="guide-foot">
          <button disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>← Previous</button>
          <button className="primary" onClick={() => (page < PAGES.length - 1 ? setPage((p) => p + 1) : onClose())}>
            {page < PAGES.length - 1 ? 'Next Page →' : 'Close Guide'}
          </button>
        </div>
      </div>
    </div>
  );
}
