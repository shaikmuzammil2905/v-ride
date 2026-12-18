import React, { useState } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';

const RidesCarIcon = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <path
      d="M14 27L19.5 15.5C20.6 13.3 22.8 12 25.2 12H38.8C41.2 12 43.4 13.3 44.5 15.5L50 27H14Z"
      fill="#FFD000"
    />
    <path
      d="M21 17.5C21.6 16.3 22.8 15.5 24.2 15.5H39.8C41.2 15.5 42.4 16.3 43 17.5L46.5 25H17.5L21 17.5Z"
      fill="#FFFFFF"
    />
    <rect x="8" y="25" width="48" height="19" rx="7" fill="#FFD000" />
    <circle cx="17.5" cy="34.5" r="3.5" fill="#FFFFFF" />
    <circle cx="46.5" cy="34.5" r="3.5" fill="#FFFFFF" />
    <rect x="25" y="33" width="14" height="3.5" rx="1.75" fill="#FFFFFF" />
    <path d="M12 44V49C12 50.7 13.3 52 15 52H19C20.7 52 22 50.7 22 49V44H12Z" fill="#FFD000" />
    <path d="M42 44V49C42 50.7 43.3 52 45 52H49C50.7 52 52 50.7 52 49V44H42Z" fill="#FFD000" />
    <path d="M7 23L13 26V29L7 27V23Z" fill="#FFD000" />
    <path d="M57 23L51 26V29L57 27V23Z" fill="#FFD000" />
  </svg>
);

const FoodBurgerIcon = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <path
      d="M12 27C12 16.5 20.5 11 32 11C43.5 11 52 16.5 52 27H12Z"
      fill="#FFD000"
    />
    <circle cx="24" cy="18" r="1.4" fill="#FFFFFF" />
    <circle cx="32" cy="15.5" r="1.4" fill="#FFFFFF" />
    <circle cx="40" cy="18.5" r="1.4" fill="#FFFFFF" />
    <path
      d="M10 31.5C13 29.5 16 33.5 19.5 31.5C23 29.5 26 33.5 29.5 31.5C33 29.5 36 33.5 39.5 31.5C43 29.5 46 33.5 49.5 31.5C51.5 30.3 53 31 54 32"
      stroke="#FFD000"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <rect x="10" y="35.5" width="44" height="6.5" rx="3.25" fill="#F5B800" />
    <path d="M12 44.5H52C52 49.2 48.2 52 43.5 52H20.5C15.8 52 12 49.2 12 44.5Z" fill="#FFD000" />
  </svg>
);

const ExpressParcelIcon = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none">
    <path d="M32 10L53 20.5L32 31L11 20.5L32 10Z" fill="#FFD000" />
    <path d="M11 20.5L32 31V54L11 43.5V20.5Z" fill="#F5B800" />
    <path d="M53 20.5L32 31V54L53 43.5V20.5Z" fill="#FFD000" />
    <path d="M21.5 15.25L42.5 25.75" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M32 31V54" stroke="#FFFFFF" strokeWidth="2.4" />
    <path d="M40 27V36.5" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
  </svg>
);

const ONBOARDING_SLIDES = [
  {
    id: 'rides',
    title: 'Rides',
    image: '/images/onboarding-rides.jpg',
    Icon: RidesCarIcon
  },
  {
    id: 'food',
    title: 'Food Ordering',
    image: '/images/onboarding-food.jpg',
    Icon: FoodBurgerIcon
  },
  {
    id: 'parcels',
    title: 'Express Parcels',
    image: '/images/onboarding-parcels.jpg',
    Icon: ExpressParcelIcon
  }
];

export const VRideeBrandHeader = ({ compact = false, rightAction = null, heroImage = '/images/onboarding-rides.jpg' }) => (
  <div className={`relative bg-[#012545] text-white overflow-hidden flex flex-col justify-between ${compact ? '' : 'min-h-[62vh] sm:min-h-[490px]'}`}>
    <div className="flex-1 flex flex-col">
      {/* Top Bar */}
      <div className={`relative z-20 flex items-center justify-end px-5 ${compact ? 'pt-3 pb-1' : 'pt-5 pb-2'}`}>
        {rightAction || <div className="h-5" />}
      </div>

      {/* Exact Reference VRidee Logo + Tagline + Golden Glow */}
      <div className={`relative z-20 flex-1 flex flex-col items-center justify-center ${compact ? 'py-1' : 'py-2'}`}>
        <img
          src="/images/vridee-brand-lockup.jpg"
          alt="VRidee - Rides, Food Ordering, Express Parcels"
          className={`${compact ? 'w-[86%] max-w-[330px]' : 'w-full max-w-[430px]'} h-auto block select-none`}
        />
      </div>
    </div>

    <div>
      {/* Hero Illustration - full-bleed width with 4-edge #012545 seamless feathering */}
      <div className={`relative w-full ${compact ? 'aspect-[472/155]' : 'aspect-[472/227]'} overflow-hidden bg-[#012545]`}>
        <img
          src={heroImage}
          alt="VRidee illustration"
          className="w-full h-full object-cover object-center block scale-[1.03]"
        />
        {/* Seamless 4-edge blend into #012545 so there is zero rectangular box */}
        <div className="absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-[#012545] to-transparent pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#012545] to-transparent pointer-events-none" />
        <div className="absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#012545] to-transparent pointer-events-none" />
        <div className="absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#012545] to-transparent pointer-events-none" />
      </div>

      {/* Pixel-matched Reference Wave Divider (transparent background so no line crosses the image) */}
      <div className="relative z-10 -mt-5 bg-transparent">
        <svg
          viewBox="0 0 472 58"
          preserveAspectRatio="none"
          className="block w-full h-12 sm:h-14"
        >
          <path
            d="M0,10 C95,44 165,24 236,10 C300,-2 385,4 472,37 L472,54 L0,54 Z"
            fill="#FFD000"
          />
          <path
            d="M0,35 C95,62 165,36 236,21 C300,8 385,18 472,52 L472,62 L0,62 Z"
            fill="#FFFFFF"
          />
        </svg>
        <div className="h-2 -mt-1 bg-white" />
      </div>
    </div>
  </div>
);

export const OnboardingWelcome = ({ onComplete }) => {
  const [step, setStep] = useState(0);
  const current = ONBOARDING_SLIDES[step];

  const handleContinue = () => {
    if (step < ONBOARDING_SLIDES.length - 1) {
      setStep((s) => s + 1);
    } else {
      onComplete?.();
    }
  };

  return (
    <div className="min-h-screen bg-white sm:bg-slate-100 flex items-center justify-center sm:p-4 overflow-x-hidden">
      <div className="w-full sm:max-w-[400px] min-h-screen sm:min-h-[820px] bg-white sm:rounded-[32px] sm:shadow-2xl overflow-hidden flex flex-col justify-between">
        {/* Top Navy Hero with Skip */}
        <VRideeBrandHeader
          heroImage={current.image}
          rightAction={
            <button
              type="button"
              onClick={() => onComplete?.()}
              className="inline-flex items-center gap-0.5 text-xs font-bold text-white/90 hover:text-[#FFD000] transition cursor-pointer"
            >
              <span>Skip</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          }
        />

        {/* Bottom White Content */}
        <div className="flex-1 flex flex-col justify-between px-6 pt-4 pb-8 bg-white -mt-2 relative z-20">
          {/* 3 Service Cards */}
          <div className="grid grid-cols-3 gap-3 pt-2">
            {ONBOARDING_SLIDES.map((slide, idx) => {
              const Icon = slide.Icon;
              const isActive = idx === step;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setStep(idx)}
                  className={`rounded-2xl py-3.5 px-2 flex flex-col items-center justify-center text-center border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white border-[#FFD000]/80 shadow-[0_6px_18px_rgba(255,208,0,0.22)] -translate-y-0.5'
                      : 'bg-white border-gray-100 shadow-sm hover:border-gray-200'
                  }`}
                >
                  <Icon className="w-11 h-11 mb-1.5" />
                  <span className="text-[11px] font-extrabold text-[#012545] leading-tight">
                    {slide.title}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Pagination Dots + Continue CTA */}
          <div className="space-y-5 pt-6">
            <div className="flex items-center justify-center gap-2.5">
              {ONBOARDING_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to ${s.title}`}
                  onClick={() => setStep(idx)}
                  className={`w-2.5 h-2.5 rounded-full transition-all cursor-pointer ${
                    idx === step ? 'bg-[#FFD000] scale-110' : 'bg-gray-300 hover:bg-gray-400'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={handleContinue}
              className="w-full py-3.5 rounded-full bg-[#FFD000] hover:bg-[#f5c700] active:scale-[0.99] text-[#012545] font-black text-sm flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(255,208,0,0.4)] transition cursor-pointer"
            >
              <span>{step === ONBOARDING_SLIDES.length - 1 ? 'Get Started' : 'Continue'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingWelcome;
