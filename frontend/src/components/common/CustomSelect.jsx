import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

/**
 * Compact in-container dropdown select that never overflows the card/screen.
 */
export const CustomSelect = ({
  value,
  onChange,
  options = [],
  placeholder = 'Select...',
  className = '',
  size = 'md', // 'sm' | 'md'
  align = 'stretch', // 'stretch' | 'right' | 'left'
  disabled = false
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const normalized = options.map((opt) =>
    typeof opt === 'object' && opt !== null
      ? { value: opt.value, label: opt.label ?? String(opt.value) }
      : { value: opt, label: String(opt) }
  );

  const selected = normalized.find((o) => String(o.value) === String(value));

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  const padCls = size === 'sm' ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2.5 text-xs';
  const menuAlignCls =
    align === 'right'
      ? 'right-0 min-w-[175px] max-w-[calc(100vw-2rem)]'
      : align === 'left'
        ? 'left-0 min-w-[175px] max-w-[calc(100vw-2rem)]'
        : 'left-0 right-0';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full ${padCls} rounded-xl border bg-white font-bold text-gray-800 flex items-center justify-between gap-2 cursor-pointer transition text-left disabled:opacity-50 disabled:cursor-not-allowed ${
          open ? 'border-[#FFD000] ring-2 ring-[#FFD000]/30' : 'border-gray-200 hover:border-gray-300'
        }`}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-gray-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          className={`absolute ${menuAlignCls} top-full mt-1 z-40 bg-white rounded-xl border border-gray-200 shadow-xl max-h-52 overflow-y-auto py-1`}
        >
          {normalized.map((opt) => {
            const isActive = String(opt.value) === String(value);
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  onChange?.(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                  isActive
                    ? 'bg-amber-50 text-amber-900 font-black'
                    : 'text-gray-700 font-semibold hover:bg-gray-50'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isActive && <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CustomSelect;
