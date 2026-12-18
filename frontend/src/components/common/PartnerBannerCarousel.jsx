import React, { useState, useEffect, useRef } from 'react';

const isBannerImageUrl = (val) =>
  typeof val === 'string' && /^(https?:\/\/|data:image\/|\/)/i.test(val.trim());

/**
 * Auto-scrolling banner carousel for Vendor and Rider partner dashboards.
 */
export const PartnerBannerCarousel = ({ banners = [] }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef(null);

  useEffect(() => {
    if (activeIdx >= banners.length) setActiveIdx(0);
  }, [banners.length, activeIdx]);

  useEffect(() => {
    if (banners.length <= 1 || paused) return undefined;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % banners.length);
    }, 3500);
    return () => clearInterval(timer);
  }, [banners.length, paused]);

  if (!Array.isArray(banners) || banners.length === 0) return null;

  const hasAnyImage = banners.some((b) => isBannerImageUrl(b?.image));

  const handleTouchStart = (e) => {
    setPaused(true);
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    const startX = touchStartX.current;
    const endX = e.changedTouches?.[0]?.clientX ?? null;
    if (startX !== null && endX !== null) {
      const diff = startX - endX;
      if (Math.abs(diff) > 35) {
        if (diff > 0) {
          setActiveIdx((prev) => (prev + 1) % banners.length);
        } else {
          setActiveIdx((prev) => (prev - 1 + banners.length) % banners.length);
        }
      }
    }
    touchStartX.current = null;
    setPaused(false);
  };

  return (
    <div
      className="space-y-2"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="overflow-hidden rounded-2xl">
        <div
          className="flex items-stretch transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${activeIdx * 100}%)` }}
        >
          {banners.map((b) => {
            const hasImg = isBannerImageUrl(b.image);
            return (
              <div key={b.id} className="w-full shrink-0 flex">
                {hasImg ? (
                  <div className="relative w-full rounded-2xl overflow-hidden border border-gray-200 shadow-xs bg-gray-100 h-36 sm:h-40">
                    <img
                      src={b.image}
                      alt={b.title}
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-3.5 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-[#FFD000] text-[#10151F] text-[9px] font-black uppercase tracking-wider mb-1">
                          Announcement
                        </span>
                        <h3 className="font-black text-sm text-white leading-snug line-clamp-2">{b.title}</h3>
                        {b.subtitle && (
                          <p className="text-[11px] text-gray-200 mt-0.5 leading-snug line-clamp-2">{b.subtitle}</p>
                        )}
                      </div>
                      {b.code && (
                        <span className="shrink-0 px-2.5 py-1 rounded-lg bg-white/95 text-[#10151F] text-[10px] font-black tracking-wider shadow-xs">
                          {b.code}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`w-full rounded-2xl bg-gradient-to-br from-amber-50/90 via-white to-yellow-50/70 border border-amber-200 p-4 shadow-xs flex items-center justify-between gap-3 ${
                      hasAnyImage ? 'h-36 sm:h-40' : 'min-h-[96px]'
                    }`}
                  >
                    <div className="min-w-0 border-l-4 border-[#FFD000] pl-3">
                      <span className="text-[9px] font-black uppercase tracking-wider text-amber-700 block mb-0.5">
                        V RIDE Update
                      </span>
                      <h3 className="font-black text-sm text-gray-900 leading-snug line-clamp-2">{b.title}</h3>
                      {b.subtitle && (
                        <p className="text-[11px] text-gray-600 mt-1 leading-snug line-clamp-2">{b.subtitle}</p>
                      )}
                    </div>
                    {b.code && (
                      <span className="shrink-0 px-2.5 py-1 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-black tracking-wider">
                        {b.code}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {banners.length > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {banners.map((b, i) => (
            <button
              key={b.id || i}
              type="button"
              onClick={() => setActiveIdx(i)}
              aria-label={`Banner ${i + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                activeIdx === i ? 'w-5 bg-[#10151F]' : 'w-1.5 bg-gray-300 hover:bg-gray-400'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default PartnerBannerCarousel;
