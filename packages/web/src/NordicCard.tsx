import type { CardAction, CardDef } from '@norguard/shared';
import { assetUrl } from './assetUrl';
import { FameIcon, FoodIcon, StoneIcon, WoodIcon } from './Icons';

interface NordicCardProps {
  card: CardDef;
  disabled?: boolean;
  selected?: boolean;
  variant?: 'hand' | 'market';
  style?: React.CSSProperties;
  onClick?: () => void;
}

/** Exact high-definition painted Norse illustration matched to every card type. */
function getCardImage(card: CardDef): string {
  const id = card.id;
  if (id === 'unrest') return '/assets/card_unrest.jpg';

  // Unique Year 7 Achievement Cards (each has its own distinct art!)
  if (id === 'ach_conqueror') return '/assets/card_raid.jpg';
  if (id === 'ach_builder') return '/assets/card_build.jpg';
  if (id === 'ach_skald') return '/assets/card_stone.jpg';
  if (id === 'ach_voyager') return '/assets/card_explore.jpg';
  if (id === 'ach_warden') return '/assets/card_feast.jpg';
  if (id === 'ach_slayer') return '/assets/card_wood.jpg';
  if (id === 'ach_high_king') return '/assets/card_crown.jpg';
  if (card.deck === 'achievement') return '/assets/card_crown.jpg';

  // Unique Clan Cards & 14 Clan Upgrade Cards (2 per clan)
  if (id === 'clan_stag' || id === 'stag_up_skalds') return '/assets/card_crown.jpg';
  if (id === 'stag_up_banner') return '/assets/card_recruit.jpg';
  if (id === 'clan_wolf' || id === 'wolf_up_pillage') return '/assets/card_raid.jpg';
  if (id === 'wolf_up_berserk') return '/assets/card_recruit.jpg';
  if (id === 'clan_goat' || id === 'goat_up_feast') return '/assets/card_feast.jpg';
  if (id === 'goat_up_pasture') return '/assets/card_wood.jpg';
  if (id === 'clan_raven' || id === 'raven_up_fleet') return '/assets/card_explore.jpg';
  if (id === 'raven_up_trade') return '/assets/card_wood.jpg';
  if (id === 'clan_boar' || id === 'boar_up_runes') return '/assets/card_stone.jpg';
  if (id === 'boar_up_shrine') return '/assets/card_build.jpg';
  if (id === 'clan_bear' || id === 'bear_up_shield') return '/assets/card_shield.jpg';
  if (id === 'bear_up_kaija') return '/assets/card_raid.jpg';
  if (id === 'clan_snake') return '/assets/card_horn.jpg';
  if (id === 'snake_up_shadow') return '/assets/card_move.jpg';
  if (id === 'snake_up_venom') return '/assets/card_stone.jpg';

  // Exact card-type matching across Starting, Early & Advanced Development decks
  if (id === 'start_explore') {
    return '/assets/card_explore.jpg';
  }
  if (id === 'start_recruit' || id === 'dev_northern_levy') {
    return '/assets/card_recruit.jpg';
  }
  if (id === 'dev_shield_wall') {
    return '/assets/card_shield.jpg';
  }
  if (id === 'dev_skald_horn') {
    return '/assets/card_horn.jpg';
  }
  if (id === 'start_move' || id === 'dev_forced_march' || id === 'dev_mountain_pass' || id === 'dev_blitz_march') {
    return '/assets/card_move.jpg';
  }
  if (id === 'start_march' || id === 'dev_longship_raid' || id === 'dev_jarls_assault' || id === 'dev_blood_feast') {
    return '/assets/card_raid.jpg';
  }
  if (id === 'start_build' || id === 'dev_masonry' || id === 'dev_border_outpost' || id === 'dev_architects_guild' || id === 'dev_hearth_hall' || id === 'dev_kings_charter' || id === 'dev_settlement_drive') {
    return '/assets/card_build.jpg';
  }
  if (id === 'dev_forestry' || id === 'dev_winter_stores') {
    return '/assets/card_wood.jpg';
  }
  if (id === 'start_feast' || id === 'dev_harvest_feast' || id === 'dev_wild_calling') {
    return '/assets/card_feast.jpg';
  }
  if (id === 'dev_saga' || id === 'dev_rune_mastery') {
    return '/assets/card_stone.jpg';
  }
  if (id === 'dev_quarry_crew') {
    return '/assets/card_wood.jpg';
  }
  if (id === 'dev_pioneer_party') {
    return '/assets/card_recruit.jpg';
  }
  if (id === 'dev_scout_expedition') {
    return '/assets/card_explore.jpg';
  }
  if (id === 'dev_trailblazers') {
    return '/assets/card_move.jpg';
  }
  if (id === 'dev_grand_expedition') {
    return '/assets/card_crown.jpg';
  }
  return '/assets/card_explore.jpg';
}

function ActionGlyph({ action }: { action: CardAction }) {
  const label = action.label;
  if (action.type === 'gain_resource' && action.resource === 'food') {
    return (
      <span className="nc-medallion res-food">
        <FoodIcon size={13} />
        <b>+{action.value ?? 1}</b>
      </span>
    );
  }
  if (action.type === 'gain_resource' && action.resource === 'wood') {
    return (
      <span className="nc-medallion res-wood">
        <WoodIcon size={13} />
        <b>+{action.value ?? 1}</b>
      </span>
    );
  }
  if (action.type === 'gain_resource' && action.resource === 'lore') {
    return (
      <span className="nc-medallion res-stone">
        <StoneIcon size={13} />
        <b>+{action.value ?? 1}</b>
      </span>
    );
  }
  if (action.type === 'gain_fame') {
    return (
      <span className="nc-medallion res-fame">
        <FameIcon size={12} />
        <b>+{action.value ?? 1}</b>
      </span>
    );
  }
  if (action.type === 'move') {
    return (
      <span className="nc-medallion act-move">
        <b>⇄ {label}</b>
      </span>
    );
  }
  if (action.type === 'explore') {
    return (
      <span className="nc-medallion act-explore">
        <b>◈ {label}</b>
      </span>
    );
  }
  if (action.type === 'recruit') {
    return (
      <span className="nc-medallion act-recruit">
        <b>▲ {label}</b>
      </span>
    );
  }
  if (action.type === 'build') {
    return (
      <span className="nc-medallion act-build">
        <b>▣ {label}</b>
      </span>
    );
  }
  if (action.type === 'wild') {
    return (
      <span className="nc-medallion act-wild">
        <b>✦ Choose 1</b>
      </span>
    );
  }
  return (
    <span className="nc-medallion act-wild">
      <b>✦ {label}</b>
    </span>
  );
}

function AchievementBadge({ cardId }: { cardId: string }) {
  if (cardId === 'ach_conqueror') {
    return <span className="nc-medallion res-fame"><FameIcon size={12} /> <b>+1 / ⚔ Warrior</b></span>;
  }
  if (cardId === 'ach_builder') {
    return <span className="nc-medallion res-fame"><FameIcon size={12} /> <b>+3 / ▣ Large</b></span>;
  }
  if (cardId === 'ach_skald') {
    return <span className="nc-medallion res-fame"><FameIcon size={12} /> <b>+1 / 2</b> <StoneIcon size={12} /></span>;
  }
  if (cardId === 'ach_voyager') {
    return <span className="nc-medallion res-fame"><FameIcon size={12} /> <b>+1 / Territory</b></span>;
  }
  if (cardId === 'ach_warden') {
    return <span className="nc-medallion res-fame"><FameIcon size={12} /> <b>+1 / 2</b> <FoodIcon size={12} /></span>;
  }
  if (cardId === 'ach_slayer') {
    return <span className="nc-medallion res-fame"><FameIcon size={12} /> <b>+1 / 2</b> <WoodIcon size={12} /></span>;
  }
  if (cardId === 'ach_high_king') {
    return <span className="nc-medallion res-fame"><FameIcon size={12} /> <b>+3 / Closed</b></span>;
  }
  return <span className="nc-medallion res-fame"><FameIcon size={12} /> <b>End Bonus</b></span>;
}

/**
 * Tactile Nordic tabletop card featuring HD painted art, oak/bronze framing,
 * badge-only lower area (no cluttered text paragraphs!), and ⚡ Quick badges.
 */
export function NordicCard({
  card,
  disabled = false,
  selected = false,
  variant = 'hand',
  style,
  onClick,
}: NordicCardProps) {
  const isUnrest = card.id === 'unrest';
  const deckLabel =
    card.deck === 'development'
      ? card.tier === 'advanced'
        ? 'Advanced'
        : 'Development'
      : card.deck === 'clan'
        ? 'Clan'
        : card.deck === 'achievement'
          ? 'Achievement'
          : isUnrest
            ? 'Unrest'
            : 'Starting';

  return (
    <button
      className={`nc-card deck-${card.deck} ${card.tier ? `tier-${card.tier}` : ''} variant-${variant} ${selected ? 'selected' : ''}`}
      style={style}
      disabled={disabled}
      onClick={onClick}
    >
      <div className="nc-frame">
        <div className="nc-top-band">
          <span className="nc-deck-tag">{deckLabel}</span>
          {card.flash ? <span className="nc-flash-tag">⚡ Quick</span> : <span className="nc-corner-rune">ᛟ</span>}
        </div>

        <div className="nc-hd-art">
          <img src={assetUrl(getCardImage(card))} alt={card.name} draggable={false} />
          <div className="nc-hd-vignette" />
        </div>

        <div className="nc-body hd-mode badges-only">
          <h4 className="nc-title">{card.name}</h4>

          <div className="nc-actions-row">
            {isUnrest ? (
              <span className="nc-medallion res-danger">
                <FameIcon size={11} />
                <b>-5 End Fame</b>
              </span>
            ) : card.deck === 'achievement' ? (
              <AchievementBadge cardId={card.id} />
            ) : (
              card.actions.map((a, i) => (
                <span key={i} className="nc-seq-item">
                  <ActionGlyph action={a} />
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
