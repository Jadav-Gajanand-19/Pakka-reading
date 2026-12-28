import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { PakkaLogoMark } from './icons/PakkaLogo';
import {
  IconBuddySync,
  IconFleetGrid,
  IconResetCycle,
  IconSparkGemini,
  IconSubCentreChart,
  IconVerifyPulse,
} from './icons/PakkaIcons';
import type { HealthResponse, Lang, NavTab } from '../types';
import { LANG_OPTIONS, UI_TEXT } from '../lib/i18n';

interface HeaderProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  health: HealthResponse | null;
  onResetDemo: () => void;
  resetting: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  lang,
  onLangChange,
  health,
  onResetDemo,
  resetting,
}) => {
  const t = UI_TEXT[lang];

  const tabs: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'check', label: t.tabCheck, icon: <IconVerifyPulse className="h-4 w-4" /> },
    { id: 'buddy', label: t.tabBuddy, icon: <IconBuddySync className="h-4 w-4" /> },
    { id: 'monitors', label: t.tabMonitors, icon: <IconFleetGrid className="h-4 w-4" /> },
    { id: 'supervisor', label: t.tabSupervisor, icon: <IconSubCentreChart className="h-4 w-4" /> },
  ];

  const isLive = Boolean(health?.gemini_configured);
  const [hidden, setHidden] = useState(false);
  const lastScrollY = useRef(0);
  const ticking = useRef(false);

  useEffect(() => {
    lastScrollY.current = window.scrollY;
    const onScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      window.requestAnimationFrame(() => {
        const currentY = window.scrollY;
        const delta = currentY - lastScrollY.current;
        if (currentY < 48) {
          setHidden(false);
        } else if (delta > 8 && currentY > 64) {
          // Scrolling down -> slide navbar up and hide
          setHidden(true);
        } else if (delta < -8) {
          // Scrolling up -> reveal navbar
          setHidden(false);
        }
        lastScrollY.current = currentY;
        ticking.current = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-30 bg-transparent pt-3 pb-1 transition-all duration-300 ease-out will-change-transform ${
        hidden
          ? '-translate-y-[115%] opacity-0 pointer-events-none'
          : 'translate-y-0 opacity-100'
      }`}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Tile 1: Brand Glass Tile (transparent frosted) */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => onTabChange('check')}
            className="flex cursor-pointer items-center gap-3 rounded-2xl border border-white/55 bg-white/30 px-3.5 py-2 text-left shadow-[0_8px_28px_rgba(8,51,68,0.08),inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-xl transition-colors hover:bg-white/40 focus:outline-none"
          >
            <div className="relative shrink-0 drop-shadow-md">
              <PakkaLogoMark size={36} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold tracking-tight text-slate-900">
                  {t.appName}
                </span>
                <span
                  className={`hidden items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline-flex ${
                    isLive
                      ? 'bg-emerald-500/15 text-emerald-800 ring-1 ring-inset ring-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-800 ring-1 ring-inset ring-amber-500/30'
                  }`}
                >
                  <IconSparkGemini className="h-2.5 w-2.5" />
                  {isLive ? t.liveMode : t.demoMode}
                </span>
              </div>
              <p className="hidden text-[11px] font-medium text-slate-600 lg:block">{t.tagline}</p>
            </div>
          </motion.button>

          {/* Tile 2: Enclosed Translucent Navigation Dock */}
          <nav
            className="no-scrollbar order-3 flex w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/55 bg-white/25 p-1.5 shadow-[0_8px_28px_rgba(8,51,68,0.08),inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-xl md:order-2 md:w-auto"
            aria-label="Primary"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <motion.button
                  key={tab.id}
                  type="button"
                  whileHover={{ y: active ? 0 : -1 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onTabChange(tab.id)}
                  className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors duration-200 sm:text-sm ${
                    active
                      ? 'text-white'
                      : 'text-slate-700 hover:text-cyan-950'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 320,
                        damping: 26,
                        mass: 0.72,
                      }}
                      className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-r from-cyan-600/95 via-teal-600/95 to-emerald-600/90 shadow-[0_6px_20px_-4px_rgba(8,145,178,0.5),inset_0_1px_0_rgba(255,255,255,0.35)]"
                    />
                  )}
                  <motion.span
                    animate={{ scale: active ? 1.08 : 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    className="inline-flex"
                  >
                    {tab.icon}
                  </motion.span>
                  <span>{tab.label}</span>
                </motion.button>
              );
            })}
          </nav>

          {/* Tile 3: Language & Reset Controls Glass Tile */}
          <div className="order-2 flex items-center gap-2 rounded-2xl border border-white/55 bg-white/25 p-1.5 shadow-[0_8px_28px_rgba(8,51,68,0.08),inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-xl md:order-3">
            <div className="relative inline-flex rounded-xl bg-white/30 p-0.5" role="group" aria-label="Language">
              {LANG_OPTIONS.map((opt) => {
                const selected = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => onLangChange(opt.code)}
                    className={`relative z-10 cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors duration-200 ${
                      selected ? 'text-white' : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="lang-active-pill"
                        transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.7 }}
                        className="absolute inset-0 -z-10 rounded-lg bg-gradient-to-r from-cyan-600 to-teal-600 shadow-sm"
                      />
                    )}
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              onClick={onResetDemo}
              disabled={resetting}
              title={t.resetDemo}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/35 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-white/60 hover:text-cyan-950 disabled:opacity-50"
            >
              <IconResetCycle className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
              <span className="hidden lg:inline">{t.resetDemo}</span>
            </motion.button>
          </div>
        </div>
      </div>
    </header>
  );
};
