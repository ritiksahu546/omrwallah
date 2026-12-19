import React from 'react';

export type CountingItemType = 'apple' | 'star' | 'block' | 'leaf' | 'ball' | 'gem';

export const CountingObjectSvg: React.FC<{
  type: CountingItemType;
  crossedOut?: boolean;
  size?: number;
  label?: string;
}> = ({ type, crossedOut = false, size = 40, label }) => {
  return (
    <span
      className={`relative inline-flex items-center justify-center transition-opacity duration-200 ${
        crossedOut ? 'opacity-35' : 'opacity-100'
      }`}
      style={{ width: size, height: size }}
      aria-label={label || type}
    >
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        {type === 'apple' && (
          <>
            <path d="M24 14 C24 8 29 5 32 7" fill="none" stroke="#15803D" strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="30" cy="11" rx="6" ry="3.5" fill="#22C55E" transform="rotate(-25 30 11)" />
            <circle cx="20" cy="27" r="12" fill="#EF4444" />
            <circle cx="28" cy="27" r="12" fill="#DC2626" />
            <ellipse cx="18" cy="22" rx="3" ry="5" fill="#FCA5A5" opacity="0.65" transform="rotate(20 18 22)" />
          </>
        )}
        {type === 'star' && (
          <polygon
            points="24,5 29.6,16.4 42,18.2 33,27 35.2,39.4 24,33.5 12.8,39.4 15,27 6,18.2 18.4,16.4"
            fill="#F59E0B"
            stroke="#D97706"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}
        {type === 'block' && (
          <>
            <rect x="7" y="9" width="34" height="32" rx="8" fill="#2563EB" />
            <rect x="12" y="14" width="24" height="12" rx="4" fill="#60A5FA" opacity="0.55" />
            <circle cx="24" cy="29" r="5" fill="#DBEAFE" />
          </>
        )}
        {type === 'leaf' && (
          <>
            <path
              d="M9 36 C10 14 28 7 39 10 C40 28 28 40 9 36 Z"
              fill="#10B981"
              stroke="#047857"
              strokeWidth="2"
            />
            <path d="M12 34 L34 14" stroke="#ECFDF5" strokeWidth="2.5" strokeLinecap="round" />
          </>
        )}
        {type === 'ball' && (
          <>
            <circle cx="24" cy="24" r="18" fill="#0EA5E9" stroke="#0369A1" strokeWidth="2" />
            <path d="M10 14 Q24 24 38 14" fill="none" stroke="#FFFFFF" strokeWidth="3" />
            <path d="M10 34 Q24 24 38 34" fill="none" stroke="#FEF08A" strokeWidth="3" />
          </>
        )}
        {type === 'gem' && (
          <>
            <polygon points="24,6 40,18 24,42 8,18" fill="#8B5CF6" stroke="#6D28D9" strokeWidth="2" strokeLinejoin="round" />
            <polygon points="24,6 32,18 24,36 16,18" fill="#C4B5FD" opacity="0.65" />
          </>
        )}
      </svg>
      {crossedOut && (
        <svg
          viewBox="0 0 48 48"
          width={size}
          height={size}
          className="absolute inset-0"
          aria-hidden="true"
        >
          <line x1="8" y1="8" x2="40" y2="40" stroke="#E11D48" strokeWidth="5" strokeLinecap="round" />
          <line x1="40" y1="8" x2="8" y2="40" stroke="#E11D48" strokeWidth="5" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
};

export const ShapeSvg: React.FC<{ shapeId: string; color: string; size?: number }> = ({
  shapeId,
  color,
  size = 140,
}) => {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
      {shapeId === 'circle' && <circle cx="60" cy="60" r="46" fill={color} />}
      {shapeId === 'square' && <rect x="18" y="18" width="84" height="84" rx="8" fill={color} />}
      {shapeId === 'rectangle' && <rect x="10" y="30" width="100" height="60" rx="8" fill={color} />}
      {shapeId === 'triangle' && <polygon points="60,14 106,102 14,102" fill={color} strokeLinejoin="round" />}
      {shapeId === 'diamond' && <polygon points="60,10 102,60 60,110 18,60" fill={color} />}
      {shapeId === 'pentagon' && <polygon points="60,12 106,45 88,100 32,100 14,45" fill={color} />}
      {shapeId === 'hexagon' && <polygon points="34,16 86,16 110,60 86,104 34,104 10,60" fill={color} />}
      {shapeId === 'oval' && <ellipse cx="60" cy="60" rx="50" ry="34" fill={color} />}
      {shapeId === 'star' && (
        <polygon points="60,10 73,41 107,44 81,66 89,100 60,82 31,100 39,66 13,44 47,41" fill={color} />
      )}
      {shapeId === 'heart' && (
        <path
          d="M60 104 C26 80 12 58 12 38 C12 22 24 12 38 12 C48 12 56 18 60 26 C64 18 72 12 82 12 C96 12 108 22 108 38 C108 58 94 80 60 104 Z"
          fill={color}
        />
      )}
    </svg>
  );
};

export const MemoryIconSvg: React.FC<{ iconId: string; size?: number }> = ({
  iconId,
  size = 44,
}) => {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      {iconId === 'sun' && (
        <>
          <circle cx="32" cy="32" r="14" fill="#F59E0B" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="32"
              y1="6"
              x2="32"
              y2="13"
              stroke="#F59E0B"
              strokeWidth="4"
              strokeLinecap="round"
              transform={`rotate(${deg} 32 32)`}
            />
          ))}
        </>
      )}
      {iconId === 'moon' && (
        <path d="M40 12 A20 20 0 1 0 52 44 A15 15 0 1 1 40 12 Z" fill="#6366F1" />
      )}
      {iconId === 'star' && (
        <polygon points="32,8 39,23 55,25 43,36 46,52 32,44 18,52 21,36 9,25 25,23" fill="#EAB308" />
      )}
      {iconId === 'heart' && (
        <path d="M32 54 C14 42 8 30 8 20 C8 12 14 7 21 7 C26 7 30 10 32 14 C34 10 38 7 43 7 C50 7 56 12 56 20 C56 30 50 42 32 54 Z" fill="#E11D48" />
      )}
      {iconId === 'apple' && (
        <>
          <ellipse cx="37" cy="14" rx="7" ry="4" fill="#22C55E" transform="rotate(-25 37 14)" />
          <circle cx="32" cy="36" r="17" fill="#EF4444" />
          <ellipse cx="25" cy="30" rx="3.5" ry="6" fill="#FCA5A5" opacity="0.7" />
        </>
      )}
      {iconId === 'fish' && (
        <>
          <polygon points="10,32 24,20 24,44" fill="#0EA5E9" />
          <ellipse cx="36" cy="32" rx="18" ry="13" fill="#0284C7" />
          <circle cx="44" cy="29" r="3" fill="#FFFFFF" />
          <circle cx="45" cy="29" r="1.5" fill="#0F172A" />
        </>
      )}
      {iconId === 'tree' && (
        <>
          <rect x="27" y="38" width="10" height="18" rx="2" fill="#92400E" />
          <circle cx="32" cy="26" r="16" fill="#16A34A" />
          <circle cx="22" cy="30" r="11" fill="#22C55E" />
          <circle cx="42" cy="30" r="11" fill="#15803D" />
        </>
      )}
      {iconId === 'kite' && (
        <>
          <polygon points="32,8 50,28 32,48 14,28" fill="#EC4899" />
          <polygon points="32,8 50,28 32,28" fill="#F472B6" />
          <path d="M32 48 Q26 54 36 58" fill="none" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {iconId === 'book' && (
        <>
          <rect x="10" y="14" width="22" height="36" rx="4" fill="#2563EB" />
          <rect x="32" y="14" width="22" height="36" rx="4" fill="#3B82F6" />
          <rect x="14" y="18" width="14" height="28" rx="2" fill="#EFF6FF" />
          <rect x="36" y="18" width="14" height="28" rx="2" fill="#EFF6FF" />
        </>
      )}
      {iconId === 'ball' && (
        <>
          <circle cx="32" cy="32" r="22" fill="#F97316" />
          <path d="M12 24 Q32 38 52 24" fill="none" stroke="#FFFFFF" strokeWidth="4" />
          <path d="M12 40 Q32 26 52 40" fill="none" stroke="#FDE047" strokeWidth="4" />
        </>
      )}
      {iconId === 'house' && (
        <>
          <polygon points="32,10 56,30 8,30" fill="#DC2626" />
          <rect x="15" y="30" width="34" height="26" rx="3" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
          <rect x="27" y="38" width="10" height="18" rx="2" fill="#92400E" />
        </>
      )}
      {iconId === 'flower' && (
        <>
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <circle key={deg} cx="32" cy="18" r="9" fill="#EC4899" transform={`rotate(${deg} 32 32)`} />
          ))}
          <circle cx="32" cy="32" r="10" fill="#FACC15" />
        </>
      )}
      {iconId === 'clock' && (
        <>
          <circle cx="32" cy="32" r="22" fill="#FFFFFF" stroke="#0EA5E9" strokeWidth="5" />
          <line x1="32" y1="32" x2="32" y2="18" stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
          <line x1="32" y1="32" x2="43" y2="32" stroke="#0284C7" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="32" cy="32" r="3" fill="#0F172A" />
        </>
      )}
      {iconId === 'water' && (
        <path d="M32 8 C46 28 50 37 50 44 A18 18 0 1 1 14 44 C14 37 18 28 32 8 Z" fill="#0EA5E9" />
      )}
      {iconId === 'train' && (
        <>
          <rect x="10" y="20" width="44" height="24" rx="6" fill="#4F46E5" />
          <rect x="16" y="26" width="10" height="9" rx="2" fill="#E0E7FF" />
          <rect x="30" y="26" width="10" height="9" rx="2" fill="#E0E7FF" />
          <circle cx="20" cy="48" r="5" fill="#1E293B" />
          <circle cx="44" cy="48" r="5" fill="#1E293B" />
        </>
      )}
      {iconId === 'plant' && (
        <>
          <polygon points="20,40 44,40 40,56 24,56" fill="#D97706" />
          <line x1="32" y1="40" x2="32" y2="18" stroke="#15803D" strokeWidth="4" />
          <ellipse cx="22" cy="24" rx="10" ry="6" fill="#22C55E" transform="rotate(-25 22 24)" />
          <ellipse cx="42" cy="24" rx="10" ry="6" fill="#16A34A" transform="rotate(25 42 24)" />
        </>
      )}
      {iconId === 'pencil' && (
        <>
          <g transform="rotate(-45 32 32)">
            <rect x="24" y="12" width="16" height="34" rx="2" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
            <polygon points="24,46 40,46 32,58" fill="#FDE68A" stroke="#CA8A04" strokeWidth="2" />
            <rect x="24" y="6" width="16" height="6" rx="2" fill="#F43F5E" />
          </g>
        </>
      )}
      {iconId === 'cat' && (
        <>
          <polygon points="16,26 20,10 30,22" fill="#F59E0B" />
          <polygon points="48,26 44,10 34,22" fill="#F59E0B" />
          <circle cx="32" cy="34" r="18" fill="#FBBF24" />
          <circle cx="25" cy="32" r="3" fill="#1E293B" />
          <circle cx="39" cy="32" r="3" fill="#1E293B" />
          <polygon points="29,37 35,37 32,41" fill="#E11D48" />
        </>
      )}
    </svg>
  );
};

export const MEMORY_ICON_POOL = [
  { id: 'sun', label: 'Sun' },
  { id: 'star', label: 'Star' },
  { id: 'apple', label: 'Apple' },
  { id: 'fish', label: 'Fish' },
  { id: 'tree', label: 'Tree' },
  { id: 'kite', label: 'Kite' },
  { id: 'moon', label: 'Moon' },
  { id: 'flower', label: 'Flower' },
];
