/**
 * Lenis + GSAP + ScrollTrigger synchronization.
 * One source of truth for smooth cinematic scroll.
 */
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CONFIG, prefersReduced, isCompact } from './config.js';

let lenis = null;
let tickerFn = null;
let isPaused = false;

export function getLenis() {
  return lenis;
}

export function pauseLenis() {
  if (lenis) {
    lenis.stop();
    isPaused = true;
  }
}

export function resumeLenis() {
  if (lenis) {
    lenis.start();
    isPaused = false;
  }
}

export function scrollTo(target, options = {}) {
  if (lenis) {
    lenis.scrollTo(target, { duration: 1.2, ...options });
  } else {
    gsap.to(window, { duration: 1.1, scrollTo: target, ease: 'power3.out' });
  }
}

export function initSmoothScroll() {
  const reduced = prefersReduced();
  const compact = isCompact();

  if (reduced || compact) {
    // Native smooth for reduced / compact; still register ScrollTrigger
    document.documentElement.style.scrollBehavior = reduced ? 'auto' : 'smooth';
    ScrollTrigger.refresh();
    return null;
  }

  // Destroy previous if hot-reloading in dev
  if (lenis) {
    lenis.destroy();
    lenis = null;
  }
  if (tickerFn) {
    gsap.ticker.remove(tickerFn);
    tickerFn = null;
  }

  lenis = new Lenis({
    ...CONFIG.lenis,
    // Force sync behavior for cinematic control
    autoRaf: false,
  });

  // Sync Lenis scroll events to ScrollTrigger
  lenis.on('scroll', ScrollTrigger.update);

  // Drive Lenis from GSAP ticker for perfect frame alignment
  tickerFn = (time) => {
    if (!isPaused && lenis) {
      lenis.raf(time * 1000);
    }
  };
  gsap.ticker.add(tickerFn);

  // Prevent GSAP ticker lag smoothing from fighting Lenis
  gsap.ticker.lagSmoothing(0);

  // Initial refresh after mount
  requestAnimationFrame(() => {
    ScrollTrigger.refresh();
  });

  // Expose for rare direct control
  window.KAIROS_LENIS = lenis;

  return lenis;
}

export function destroySmoothScroll() {
  if (tickerFn) {
    gsap.ticker.remove(tickerFn);
    tickerFn = null;
  }
  if (lenis) {
    lenis.destroy();
    lenis = null;
  }
}
