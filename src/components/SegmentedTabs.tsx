import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface SegmentedTabOption<T extends string> {
  value: T;
  label: string;
  title?: string;
}

interface SegmentedTabsProps<T extends string> {
  options: Array<SegmentedTabOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  variant?: 'primary' | 'subtle';
  size?: 'sm' | 'md';
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  variant = 'primary',
  size = 'sm',
}: SegmentedTabsProps<T>) {
  const paddingClass = size === 'md' ? 'px-3.5 py-2' : 'px-3 py-1.5';
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScrollLeft = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScrollLeft - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    updateScrollEdges();
    const el = scrollRef.current;
    if (!el) return;

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        updateScrollEdges();
      });
      observer.observe(el);
    }

    window.addEventListener('resize', updateScrollEdges);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateScrollEdges);
    };
  }, [options, updateScrollEdges]);

  useEffect(() => {
    const container = scrollRef.current;
    const activeBtn = buttonRefs.current[value];
    if (!container || !activeBtn) return;

    if (container.scrollWidth <= container.clientWidth) return;

    const targetLeft =
      activeBtn.offsetLeft -
      container.clientWidth / 2 +
      activeBtn.offsetWidth / 2;
    const clampedLeft = Math.max(
      0,
      Math.min(targetLeft, container.scrollWidth - container.clientWidth)
    );

    container.scrollTo({
      left: clampedLeft,
      behavior: 'smooth',
    });
  }, [value]);

  return (
    <div className="relative w-fit max-w-full min-w-0 rounded-md border border-slate-200 bg-slate-100 overflow-hidden">
      <div
        ref={scrollRef}
        onScroll={updateScrollEdges}
        className="w-full overflow-x-auto overscroll-x-contain scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        <div
          role="tablist"
          aria-label={ariaLabel}
          className="inline-flex flex-nowrap items-center p-1"
        >
          {options.map((opt, idx) => {
            const isActive = value === opt.value;
            const prevActive = idx > 0 && options[idx - 1].value === value;
            const hideDivider = isActive || prevActive;

            const activeStyle =
              variant === 'primary'
                ? 'bg-[#033367] text-white'
                : 'bg-white text-[#0a172e] shadow-xs';

            const inactiveStyle =
              variant === 'primary'
                ? 'text-[#272422] hover:bg-white'
                : 'text-slate-600 hover:text-[#0a172e] hover:bg-white/70';

            return (
              <React.Fragment key={opt.value}>
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className={`mx-1 h-4 w-px shrink-0 transition-opacity duration-150 ${
                      hideDivider ? 'bg-slate-300 opacity-0' : 'bg-slate-300 opacity-100'
                    }`}
                  />
                )}
                <button
                  ref={(node) => {
                    buttonRefs.current[opt.value] = node;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  title={opt.title}
                  onClick={() => onChange(opt.value)}
                  className={`rounded ${paddingClass} text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#ef8423] ${
                    isActive ? activeStyle : inactiveStyle
                  }`}
                >
                  {opt.label}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {canScrollLeft && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-slate-100 via-slate-100/80 to-transparent"
        />
      )}
      {canScrollRight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-slate-100 via-slate-100/80 to-transparent"
        />
      )}
    </div>
  );
}
