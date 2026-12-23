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
  'Combat & Beasts',
  'Buildings & Clans',
] as const;

export function GuideModal({ onClose }: GuideModalProps) {
  const [page, setPage] = useState(0);

  return (
    <div className="modal-backdrop" style={{ zIndex: 90 }} onClick={onClose}>
      <div className="guide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="guide-head">
          <div>
            <div className="meta-eyebrow">PLAYER GUIDE · PAGE {page + 1}/{PAGES.length}</div>
            <h2>{PAGES[page]}</h2>
          </div>
          <button style={{ padding: '4px 10px' }} onClick={onClose}>×</button>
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
              <p><b>Norguard: Uncharted Lands</b> is a 2–5 player Nordic territory-control deckbuilder played over <b>10 Years</b>.</p>
              <div className="guide-grid-2">
                <div className="guide-box">
                  <h4>Instant Domination Win</h4>
                  <p>Control <b>3 Closed Territories</b> that each contain at least <b>1 Large Building</b> (octagon slot). Game ends immediately.</p>
                </div>
                <div className="guide-box">
                  <h4>Year 10 Fame Victory</h4>
                  <p>Otherwise, after Year 10 Harvest &amp; Achievement scoring, the highest <b><FameIcon size={12} /> Fame</b> wins (minus <b>-5</b> per Unrest card).</p>
                </div>
              </div>
              <div className="guide-box">
                <h4>Tie-Breakers</h4>
                <p>Most total resources (<FoodIcon size={12} /> + <WoodIcon size={12} /> + <StoneIcon size={12} />) → most territories → most warriors on map → most buildings.</p>
              </div>
            </div>
          )}

          {page === 1 && (
            <div className="guide-section">
              <ol className="guide-steps">
                <li><b>Start of Year:</b> Draw 4 cards (+1 per Longhouse or Menhir). Market displays Development cards (or Achievement cards in Year 10).</li>
                <li><b>Actions:</b> Take turns playing 1 card each (cards marked <b>⚡ Quick</b> let you play another card right away). You may also use Stone actions before playing or passing.</li>
                <li><b>Discard All and Pick:</b> When done (or out of cards), discard your hand and pick 1 card from the market onto the top of your draw pile. First to pass claims the First Player crown for next Year.</li>
                <li><b>Harvest:</b> Every occupied territory with <b>no Creature</b> produces its resources. Closed territories also score Fame equal to their tile count!</li>
                <li><b>Winter:</b> Pay Food (and Wood for large armies) based on warriors on the map. Any shortfall gives <b>1 Unrest card (-5 Fame)</b>.</li>
                <li><b>Creature Phase:</b> Each monster moves 1 border toward an adjacent occupied territory (ignoring Stone borders). Wolves &amp; Bears can strike!</li>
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
                    <li><b>Stone border:</b> costs <b>2 pts</b> in a single Move action. Blocks retreats. Creatures ignore it.</li>
                    <li>Any number of warriors in a territory can cross together for that border&apos;s point cost.</li>
                  </ul>
                </div>
                <div className="guide-box">
                  <h4>Building Slots</h4>
                  <ul>
                    <li><b>Square slot:</b> Small Buildings (<b>1</b> <WoodIcon size={11} />).</li>
                    <li><b>Triangle slot:</b> Carved Stone buildings only (<b>Runestone</b>, <b>1</b> <WoodIcon size={11} />).</li>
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
                    <li><b>1 <StoneIcon size={11} /> Swap:</b> Discard 1 card from hand and draw 1 replacement.</li>
                    <li><b>2 <StoneIcon size={11} /> Cull:</b> Permanently remove 1 non-Unrest card from your deck and draw 1.</li>
                    <li><b>3 <StoneIcon size={11} /> +Card:</b> Pick 1 of your 2 exclusive Clan Upgrade cards directly into hand (or a Development card once both are claimed).</li>
                  </ul>
                </div>
                <div className="guide-box">
                  <h4>Card Decks</h4>
                  <ul>
                    <li><b>Starting (6 + 1 Clan):</b> Balanced base actions.</li>
                    <li><b>Development:</b> Drafted on Discard All and Pick in Years 1–6.</li>
                    <li><b>Achievement (Gold):</b> Drafted in Year 10. Dynamic empire-scoring bonuses!</li>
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
                  <li><b>Skulls resolve first</b> (against players only; Creatures ignore Skull casualties!).</li>
                  <li>Add surviving warriors + Food + Axes + bonuses (Defense Tower, Fortress, Wolf attack, Kaija defense).</li>
                  <li><b>Highest total wins. Ties go to the Defender.</b> Losing player retreats surviving units across a Wood border (if any).</li>
                </ol>
              </div>
              <div className="guide-box">
                <h4>Creatures</h4>
                <table className="guide-table">
                  <thead>
                    <tr><th>Creature</th><th>STR</th><th>Fame</th><th>Ability</th></tr>
                  </thead>
                  <tbody>
                    {Object.values(CREATURES).map((c) => (
                      <tr key={c.kind}>
                        <td><b>{c.name}</b></td>
                        <td>{c.strength}</td>
                        <td>+{c.fameReward}</td>
                        <td>{c.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {page === 5 && (
            <div className="guide-section">
              <div className="guide-box">
                <h4>Buildings</h4>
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
