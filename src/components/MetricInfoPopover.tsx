'use client';

import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';

interface MetricInfoPopoverProps {
  title: string;
  explanation: string;
  detail?: string;
  detailLabel?: string;
  direction?: 'lower' | 'higher' | 'neutral';
  category?: string;
  tradeoffNote?: string;
}

interface PopoverPosition {
  top: number;
  left: number;
  arrowLeft: number;
  placement: 'top' | 'bottom';
}

const VIEWPORT_PADDING = 12;
const TRIGGER_GAP = 10;
const HOVER_OPEN_DELAY = 100;
const HOVER_CLOSE_DELAY = 150;

export function MetricInfoPopover({
  title,
  explanation,
  detail,
  detailLabel = 'Why it matters',
  direction,
  category,
  tradeoffNote,
}: MetricInfoPopoverProps) {
  const [isPinned, setIsPinned] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [position, setPosition] = useState<PopoverPosition | null>(null);

  const isOpen = isPinned || isHovered;
  const popoverId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeAll = useCallback(() => {
    clearTimers();
    setIsPinned(false);
    setIsHovered(false);
    setPosition(null);
  }, [clearTimers]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const computeAndApplyPosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const popoverEl = popoverRef.current;
    if (!triggerEl || !popoverEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();

    // Close if trigger scrolled completely outside the viewport
    if (triggerRect.bottom < 0 || triggerRect.top > window.innerHeight) {
      closeAll();
      return;
    }

    const popoverRect = popoverEl.getBoundingClientRect();
    const popoverWidth = popoverRect.width;
    const popoverHeight = popoverRect.height;

    const spaceAbove = triggerRect.top;
    const shouldFlipBelow = spaceAbove < popoverHeight + 16;
    const placement: 'top' | 'bottom' = shouldFlipBelow ? 'bottom' : 'top';

    let top =
      placement === 'top'
        ? triggerRect.top - popoverHeight - TRIGGER_GAP
        : triggerRect.bottom + TRIGGER_GAP;

    top = Math.max(
      VIEWPORT_PADDING,
      Math.min(window.innerHeight - popoverHeight - VIEWPORT_PADDING, top)
    );

    const triggerCenterX = triggerRect.left + triggerRect.width / 2;
    let left = triggerCenterX - popoverWidth / 2;
    left = Math.max(
      VIEWPORT_PADDING,
      Math.min(window.innerWidth - popoverWidth - VIEWPORT_PADDING, left)
    );

    const arrowLeft = Math.max(
      14,
      Math.min(popoverWidth - 14, triggerCenterX - left)
    );

    setPosition({ top, left, arrowLeft, placement });
  }, [closeAll]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    computeAndApplyPosition();
  }, [isOpen, computeAndApplyPosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleScroll = () => {
      computeAndApplyPosition();
    };

    const handleResize = () => {
      computeAndApplyPosition();
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      closeAll();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAll();
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    window.addEventListener('resize', handleResize);
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('scroll', handleScroll, { capture: true });
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, computeAndApplyPosition, closeAll]);

  const handlePointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (isHovered || openTimerRef.current) return;
    openTimerRef.current = setTimeout(() => {
      openTimerRef.current = null;
      setIsHovered(true);
    }, HOVER_OPEN_DELAY);
  };

  const handlePointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setIsHovered(false);
    }, HOVER_CLOSE_DELAY);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    clearTimers();
    if (isPinned) {
      setIsPinned(false);
      setIsHovered(false);
      setPosition(null);
    } else {
      setIsPinned(true);
    }
  };

  const hasMetaPills = Boolean(direction || category || tradeoffNote);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Explain ${title}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoverId : undefined}
        aria-haspopup="dialog"
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
        className={`inline-flex items-center justify-center rounded-full p-0.5 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
          isOpen
            ? 'text-blue-600 bg-blue-500/10 dark:text-blue-400 dark:bg-blue-400/15'
            : 'text-slate-400 hover:text-blue-600 hover:bg-blue-500/10 dark:text-slate-500 dark:hover:text-blue-400 dark:hover:bg-blue-400/10'
        }`}
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            id={popoverId}
            role="dialog"
            aria-label={`${title} explanation`}
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
            style={{
              top: position ? `${position.top}px` : '0px',
              left: position ? `${position.left}px` : '0px',
              visibility: position ? 'visible' : 'hidden',
            }}
            className="fixed z-[120] w-72 sm:w-80 max-w-[calc(100vw-24px)] rounded-2xl border border-slate-200/90 dark:border-slate-700/90 bg-white/98 dark:bg-[#0f172a]/98 text-slate-700 dark:text-slate-200 p-3.5 shadow-xl shadow-slate-900/15 dark:shadow-black/50 backdrop-blur-md text-left normal-case tracking-normal font-sans"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                {title}
              </div>
              <button
                type="button"
                aria-label="Close explanation"
                onClick={(e) => {
                  e.stopPropagation();
                  closeAll();
                  triggerRef.current?.focus();
                }}
                className="inline-flex items-center justify-center rounded-md p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-500 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 -mt-0.5 -mr-0.5"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {hasMetaPills && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold">
                {direction === 'lower' && (
                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                    ↓ Lower is better
                  </span>
                )}
                {direction === 'higher' && (
                  <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300">
                    ↑ Higher is better
                  </span>
                )}
                {direction === 'neutral' && (
                  <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    Informational
                  </span>
                )}
                {category && (
                  <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800/90 dark:text-slate-400">
                    {category}
                  </span>
                )}
                {tradeoffNote && (
                  <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
                    {tradeoffNote}
                  </span>
                )}
              </div>
            )}

            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 mt-2">
              {explanation}
            </p>

            {detail && (
              <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                <span className="font-mono font-bold uppercase tracking-wider text-[10px] text-slate-600 dark:text-slate-300 mr-1.5">
                  {detailLabel}:
                </span>
                {detail}
              </div>
            )}

            {position && (
              <span
                aria-hidden="true"
                style={{ left: `${position.arrowLeft}px` }}
                className={`absolute h-2.5 w-2.5 -translate-x-1/2 rotate-45 bg-white dark:bg-[#0f172a] border-slate-200/90 dark:border-slate-700/90 ${
                  position.placement === 'top'
                    ? '-bottom-[5px] border-b border-r'
                    : '-top-[5px] border-t border-l'
                }`}
              />
            )}
          </div>,
          document.body
        )}
    </>
  );
}
