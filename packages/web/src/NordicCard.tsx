import type { CardAction, CardDef } from '@norguard/shared';
import { assetUrl } from './assetUrl';
import { FameIcon, FoodIcon, QuickBoltIcon, StoneIcon, WoodIcon } from './Icons';

interface NordicCardProps {
  card: CardDef;
  disabled?: boolean;
  selected?: boolean;
  variant?: 'hand' | 'market';
  style?: React.CSSProperties;
  onClick?: () => void;
}

/** Unique 1-to-1 artwork for every single card ID (61/61 cards). */
function getCardImage(card: CardDef): string {
  return `/assets/cards/${card.id}.jpg`;
}

function ActionGlyph({ action }: { action: CardAction }) {
  const label = action.label;
  if (action.type === 'gain_resource' && action.resource === 'food') {
    return (
      <span className="nc-medallion res-food">
        <FoodIcon size={14} />
        <b>+{action.value ?? 1}</b>
      </span>
    );
  }
  if (action.type === 'gain_resource' && action.resource === 'wood') {
    return (
      <span className="nc-medallion res-wood">
        <WoodIcon size={14} />
        <b>+{action.value ?? 1}</b>
      </span>
    );
  }
  if (action.type === 'gain_resource' && action.resource === 'lore') {
    return (
      <span className="nc-medallion res-stone">
        <StoneIcon size={14} />
        <b>+{action.value ?? 1}</b>
      </span>
    );
  }
  if (action.type === 'gain_fame') {
    return (
      <span className="nc-medallion res-fame">
        <FameIcon size={13} />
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
    return <span className="nc-medallion res-fame"><FameIcon size={13} /> <b>+1 / Warrior</b></span>;
  }
  if (cardId === 'ach_builder') {
    return <span className="nc-medallion res-fame"><FameIcon size={13} /> <b>+3 / Large</b></span>;
  }
  if (cardId === 'ach_skald') {
    return <span className="nc-medallion res-fame"><FameIcon size={13} /> <b>+1 / 2</b> <StoneIcon size={13} /></span>;
  }
  if (cardId === 'ach_voyager') {
    return <span className="nc-medallion res-fame"><FameIcon size={13} /> <b>+1 / Area</b></span>;
  }
  if (cardId === 'ach_warden') {
    return <span className="nc-medallion res-fame"><FameIcon size={13} /> <b>+1 / 2</b> <FoodIcon size={13} /></span>;
  }
  if (cardId === 'ach_slayer') {
    return <span className="nc-medallion res-fame"><FameIcon size={13} /> <b>+1 / 2</b> <WoodIcon size={13} /></span>;
  }
  if (cardId === 'ach_high_king') {
    return <span className="nc-medallion res-fame"><FameIcon size={13} /> <b>+3 / Closed</b></span>;
  }
  return <span className="nc-medallion res-fame"><FameIcon size={13} /> <b>End Bonus</b></span>;
}

/**
 * Modern collector-edition Nordic tabletop card:
 * Full-bleed art window (unchanged card images!), sleek fjord-basalt chassis,
 * floating glass deck/quick pills, bold Space Grotesk title & enamel action badges.
 */
export function NordicCard({
  card,
  disabled = false,
  selected = false,
  variant = 'hand',
  style,
  onClick,
}: NordicCardProps) {
  const legacyCard = import.meta.env.VITE_LEGACY_CLIENT === 'true';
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
      className={`nc-card ${legacyCard ? 'nc-legacy-card' : ''} deck-${card.deck} ${card.tier ? `tier-${card.tier}` : ''} variant-${variant} ${selected ? 'selected' : ''}`}
      style={style}
      disabled={disabled}
      onClick={onClick}
    >
      <div className="nc-frame">
        <div className={legacyCard ? 'nc-legacy-header' : 'nc-hd-art'}>
          {!legacyCard && (
            <>
              <img src={assetUrl(getCardImage(card))} alt={card.name} draggable={false} />
              <div className="nc-hd-vignette" />
            </>
          )}
          <div className={legacyCard ? 'nc-legacy-tags' : 'nc-floating-tags'}>
            <span className="nc-deck-tag">{deckLabel}</span>
            {card.flash && (
              <span className="nc-flash-tag">
                <QuickBoltIcon size={10} />
                Quick
              </span>
            )}
          </div>
        </div>

        {/* Sleek sculpted dark-basalt body */}
        <div className="nc-body hd-mode badges-only">
          {!legacyCard && <span className="nc-accent-line" aria-hidden="true" />}
          <h4 className="nc-title">{card.name}</h4>

          <div className="nc-actions-row">
            {isUnrest ? (
              <span className="nc-medallion res-danger">
                <FameIcon size={12} />
                <b>−5 End Fame</b>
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
          {card.printText && <p className="nc-print-text">{card.printText}</p>}
        </div>
      </div>
    </button>
  );
}
