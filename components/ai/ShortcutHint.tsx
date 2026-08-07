'use client';

/**
 * Shortcut Hint Component
 * 
 * Displays keyboard shortcut hints in the UI
 * Requirements: 26.2, 26.4
 */

interface ShortcutHintProps {
  shortcut: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export default function ShortcutHint({ 
  shortcut, 
  className = '',
  size = 'sm' 
}: ShortcutHintProps) {
  const keys = shortcut.split('+').map(k => k.trim());

  const sizeClasses = {
    sm: 'text-xs px-1.5 py-0.5',
    md: 'text-sm px-2 py-1',
    lg: 'text-base px-2.5 py-1.5',
  };

  return (
    <div className={`inline-flex items-center gap-1 ${className}`}>
      {keys.map((key, index) => (
        <span key={index} className="inline-flex items-center gap-1">
          <kbd 
            className={`
              ${sizeClasses[size]}
              font-semibold text-gray-600 bg-gray-100 
              border border-gray-300 rounded shadow-sm
              inline-block min-w-[1.5em] text-center
            `}
          >
            {key}
          </kbd>
          {index < keys.length - 1 && (
            <span className="text-gray-400 text-xs">+</span>
          )}
        </span>
      ))}
    </div>
  );
}
