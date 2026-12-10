import { RANK_THRESHOLDS } from '../game/constants';

interface RankBadgeProps {
  rankNumber: number;
  size?: 'sm' | 'md' | 'lg';
  dimmed?: boolean;
}

function StarSymbol({ cx, cy, r = 5, fill = '#FBBF24' }: { cx: number; cy: number; r?: number; fill?: string }) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.44;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + Math.cos(ang) * rad).toFixed(1)},${(cy + Math.sin(ang) * rad).toFixed(1)}`);
  }
  return <polygon points={pts.join(' ')} fill={fill} stroke="#78350F" strokeWidth="0.7" />;
}

function EmblemSymbol({ cx, cy, scale = 1, fill = '#FBBF24' }: { cx: number; cy: number; scale?: number; fill?: string }) {
  return (
    <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
      {/* Base abacus & Dharma wheel plinth */}
      <rect x="-6.5" y="4.5" width="13" height="2.4" rx="1" fill={fill} stroke="#78350F" strokeWidth="0.6" />
      <rect x="-5" y="2.2" width="10" height="2.3" rx="0.8" fill={fill} stroke="#78350F" strokeWidth="0.6" />
      {/* Three visible lion heads silhouette */}
      <circle cx="-4.2" cy="-2" r="2.3" fill={fill} stroke="#78350F" strokeWidth="0.55" />
      <circle cx="4.2" cy="-2" r="2.3" fill={fill} stroke="#78350F" strokeWidth="0.55" />
      <circle cx="0" cy="-3.6" r="2.7" fill={fill} stroke="#78350F" strokeWidth="0.6" />
      {/* Crown & torso */}
      <path d="M-4.5,2.2 L-3,-1.2 L3,-1.2 L4.5,2.2 Z" fill={fill} />
      <circle cx="0" cy="3.4" r="1.1" fill="#1E293B" />
    </g>
  );
}

function JcoRibbon({ y }: { y: number }) {
  return (
    <g>
      <rect x="8" y={y} width="32" height="2.4" fill="#DC2626" />
      <rect x="8" y={y + 2.4} width="32" height="2.2" fill="#FACC15" />
      <rect x="8" y={y + 4.6} width="32" height="2.4" fill="#DC2626" />
    </g>
  );
}

function Chevron({ y, stroke = '#E2E8F0' }: { y: number; stroke?: string }) {
  return (
    <polyline
      points={`11,${y - 4} 24,${y + 4} 37,${y - 4}`}
      fill="none"
      stroke={stroke}
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

function CrossedSwordAndBaton({ cy }: { cy: number }) {
  return (
    <g transform={`translate(24, ${cy})`}>
      {/* Baton */}
      <line x1="-11" y1="7" x2="11" y2="-7" stroke="#F59E0B" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="-11" cy="7" r="2" fill="#FDE047" />
      <circle cx="11" cy="-7" r="2" fill="#FDE047" />
      {/* Sword */}
      <line x1="-10" y1="-7" x2="10" y2="7" stroke="#E2E8F0" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="4" y1="7.5" x2="10.5" y2="1" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

function CrossedBatonsWreath({ cy }: { cy: number }) {
  return (
    <g transform={`translate(24, ${cy})`}>
      {/* Wreath arc */}
      <path
        d="M-12,-4 A12,11 0 1,0 12,-4"
        fill="none"
        stroke="#FACC15"
        strokeWidth="2.6"
        strokeDasharray="3.2 2"
        strokeLinecap="round"
      />
      {/* Crossed Batons */}
      <line x1="-8.5" y1="5.5" x2="8.5" y2="-5.5" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
      <line x1="-8.5" y1="-5.5" x2="8.5" y2="5.5" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

export function RankBadge({ rankNumber, size = 'md', dimmed = false }: RankBadgeProps) {
  const rank = RANK_THRESHOLDS.find((r) => r.rankNumber === rankNumber) || RANK_THRESHOLDS[0];
  const dims =
    size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-14 h-14' : 'w-9 h-9';

  const renderInsignia = () => {
    switch (rank.rankNumber) {
      case 1: // Sepoy (Sipahi) - Plain shoulder strap with service pip
        return (
          <>
            <rect x="14" y="10" width="20" height="28" rx="4" fill="#365314" stroke="#94A3B8" strokeWidth="1.6" />
            <circle cx="24" cy="16" r="2.2" fill="#CBD5E1" />
          </>
        );
      case 2: // Lance Naik - 1 Chevron
        return <Chevron y={24} stroke="#CBD5E1" />;
      case 3: // Naik - 2 Chevrons
        return (
          <>
            <Chevron y={19} stroke="#34D399" />
            <Chevron y={28} stroke="#34D399" />
          </>
        );
      case 4: // Havildar - 3 Chevrons
        return (
          <>
            <Chevron y={15} stroke="#10B981" />
            <Chevron y={23} stroke="#10B981" />
            <Chevron y={31} stroke="#10B981" />
          </>
        );
      case 5: // Naib Subedar - 1 Star + JCO Ribbon
        return (
          <>
            <StarSymbol cx={24} cy={18} r={6} fill="#FACC15" />
            <JcoRibbon y={30} />
          </>
        );
      case 6: // Subedar - 2 Stars + JCO Ribbon
        return (
          <>
            <StarSymbol cx={16.5} cy={18} r={5.2} fill="#FACC15" />
            <StarSymbol cx={31.5} cy={18} r={5.2} fill="#FACC15" />
            <JcoRibbon y={30} />
          </>
        );
      case 7: // Subedar Major - Emblem + JCO Ribbon
        return (
          <>
            <EmblemSymbol cx={24} cy={18} scale={1.05} fill="#FACC15" />
            <JcoRibbon y={30} />
          </>
        );
      case 8: // Lieutenant - 2 Stars
        return (
          <>
            <StarSymbol cx={24} cy={17} r={5.8} fill="#FACC15" />
            <StarSymbol cx={24} cy={31} r={5.8} fill="#FACC15" />
          </>
        );
      case 9: // Captain - 3 Stars
        return (
          <>
            <StarSymbol cx={24} cy={13} r={5} fill="#FACC15" />
            <StarSymbol cx={24} cy={24} r={5} fill="#FACC15" />
            <StarSymbol cx={24} cy={35} r={5} fill="#FACC15" />
          </>
        );
      case 10: // Major - National Emblem
        return <EmblemSymbol cx={24} cy={24} scale={1.35} fill="#FACC15" />;
      case 11: // Lieutenant Colonel - Emblem + 1 Star
        return (
          <>
            <EmblemSymbol cx={24} cy={16.5} scale={1.08} fill="#FACC15" />
            <StarSymbol cx={24} cy={32} r={5.5} fill="#FACC15" />
          </>
        );
      case 12: // Colonel - Emblem + 2 Stars
        return (
          <>
            <EmblemSymbol cx={24} cy={15} scale={1.0} fill="#FACC15" />
            <StarSymbol cx={16.5} cy={32} r={4.8} fill="#FACC15" />
            <StarSymbol cx={31.5} cy={32} r={4.8} fill="#FACC15" />
          </>
        );
      case 13: // Brigadier - Emblem + 3 Stars (triangle)
        return (
          <>
            <EmblemSymbol cx={24} cy={13.5} scale={0.95} fill="#FACC15" />
            <StarSymbol cx={24} cy={25} r={4.4} fill="#FACC15" />
            <StarSymbol cx={16} cy={35} r={4.4} fill="#FACC15" />
            <StarSymbol cx={32} cy={35} r={4.4} fill="#FACC15" />
          </>
        );
      case 14: // Major General - Crossed Sword & Baton + 1 Star
        return (
          <>
            <StarSymbol cx={24} cy={14} r={5.2} fill="#FACC15" />
            <CrossedSwordAndBaton cy={31} />
          </>
        );
      case 15: // Lieutenant General - Crossed Sword & Baton + Emblem
        return (
          <>
            <EmblemSymbol cx={24} cy={14} scale={0.95} fill="#FACC15" />
            <CrossedSwordAndBaton cy={31} />
          </>
        );
      case 16: // General - Emblem + Star + Crossed Sword & Baton
        return (
          <>
            <EmblemSymbol cx={24} cy={11.5} scale={0.82} fill="#FACC15" />
            <StarSymbol cx={24} cy={22.5} r={4.2} fill="#FACC15" />
            <CrossedSwordAndBaton cy={34.5} />
          </>
        );
      case 17: // Field Marshal - Emblem + Crossed Batons in Wreath
      default:
        return (
          <>
            <EmblemSymbol cx={24} cy={13.5} scale={0.95} fill="#FDE047" />
            <CrossedBatonsWreath cy={30.5} />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 48 48"
      className={`${dims} shrink-0 ${dimmed ? 'opacity-45 grayscale' : ''}`}
      aria-label={`Rank ${rank.rankNumber}: ${rank.tier} (${rank.insignia})`}
    >
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="10"
        fill="#0F172A"
        stroke={rank.color}
        strokeWidth="2.2"
      />
      {renderInsignia()}
    </svg>
  );
}
