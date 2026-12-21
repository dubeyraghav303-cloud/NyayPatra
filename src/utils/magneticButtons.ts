/**
 * Requirement #6: Global Magnetic Button Engine.
 * Attaches lightweight delegated pointer listeners so every interactive <button>
 * subtly attracts toward the pointer via CSS custom properties (--mag-x, --mag-y),
 * composing cleanly with tactile :active squeeze.
 */
export function installMagneticButtons(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const supportsHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (prefersReduced || !supportsHover) {
    return () => {};
  }

  let activeButton: HTMLButtonElement | null = null;

  const resetButton = (btn: HTMLButtonElement | null) => {
    if (!btn) return;
    btn.style.setProperty('--mag-x', '0px');
    btn.style.setProperty('--mag-y', '0px');
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const target = e.target as HTMLElement | null;
    const btn = target?.closest('button:not(:disabled)') as HTMLButtonElement | null;

    if (btn !== activeButton) {
      resetButton(activeButton);
      activeButton = btn;
    }

    if (!btn || btn.dataset.noMagnet === 'true') return;

    const rect = btn.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);

    // Subtle, authoritative pull: tighter on wide full-width rows, fuller on action buttons
    const maxPullX = rect.width > 280 ? 2.5 : 4.5;
    const maxPullY = rect.height > 64 ? 2.0 : 3.5;

    const pullX = Math.max(-maxPullX, Math.min(maxPullX, relX * maxPullX));
    const pullY = Math.max(-maxPullY, Math.min(maxPullY, relY * maxPullY));

    btn.style.setProperty('--mag-x', `${pullX.toFixed(2)}px`);
    btn.style.setProperty('--mag-y', `${pullY.toFixed(2)}px`);
  };

  const handlePointerLeave = () => {
    resetButton(activeButton);
    activeButton = null;
  };

  document.addEventListener('pointermove', handlePointerMove, { passive: true });
  document.addEventListener('pointercancel', handlePointerLeave, { passive: true });
  window.addEventListener('blur', handlePointerLeave);

  return () => {
    resetButton(activeButton);
    document.removeEventListener('pointermove', handlePointerMove);
    document.removeEventListener('pointercancel', handlePointerLeave);
    window.removeEventListener('blur', handlePointerLeave);
  };
}
