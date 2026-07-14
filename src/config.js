/**
 * Central cinematic configuration for SUHEILAI.
 * All timings, densities, cues, and demo params live here.
 * Edit to tune the 15-second recording pass.
 */
export const CONFIG = {
  // Overall experience
  totalDemoSeconds: 15,
  // Preserve the full scroll choreography in narrow recording windows.
  // Only actual phone widths use the lightweight fallback.
  desktopMinWidth: 500,

  // Section heights (used in markup + triggers)
  instrumentArchiveHeightVh: 205,
  instrumentArchiveCount: 4,
  instrumentCount: 4,
  heroHeightVh: 280,        // 250–300vh range
  prologueVh: 72,
  crossingHeightVh: 300,
  ruptureHeightVh: 210,
  finalePinHeightVh: 220,   // pinned horizontal/depth sequence

  // Scroll feel (Lenis)
  lenis: {
    duration: 1.15,
    easing: (t) => Math.min(1, 1.001 * (-Math.pow(2, -10 * t) + 1)),
    smoothWheel: true,
    wheelMultiplier: 0.9,
    touchMultiplier: 1.8,
    infinite: false,
  },

  // Video scrub (reversible, deterministic)
  videoScrubLerp: 0.22,

  // Crossing cues (progress 0-1)
  crossingCues: [0.12, 0.48, 0.82],

  // Rupture particle system — maximal wow, full viewport occupation, deterministic
  particles: {
    desktopCount: 520,
    tabletCount: 260,
    mobileCount: 110,
    reducedCount: 0,
    maxDPR: 1.5,
    // Phase boundaries (progress)
    phases: { erupt: 0.32, network: 0.58, collapse: 0.82 },
    // Base speeds and scales
    eruptSpeed: 1.0,
    connectDistance: 138,
    collapseForce: 0.82,
    // Colors (amber dominant, fog accents)
    color: '#e86a2d',
    accent: '#c8c9c4',
    linkAlpha: 0.58,
  },

  // Demo mode
  demo: {
    duration: 15,
    // GSAP ease for the auto-scroll timeline
    ease: 'none',
    // Key bindings
    toggleKey: ' ',
    resetKey: 'r',
    // Simplified chrome selectors to tweak
    hideSelectors: ['.hero__rail', '.scroll-progress'],
  },

  // Hero motion
  hero: {
    videoEnd: 'bottom top',
    contentFadeStart: '28% top',
    contentFadeEnd: '88% top',
    railDuration: 1.1,
  },

  // Prologue
  prologue: {
    maskSweepDuration: 0.9,
  },

  // Finale (evidence/method)
  finale: {
    plateCount: 3,
    connectorSteps: 5,
  },
};

export const isDemo = () => {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).has('demo') ||
         new URLSearchParams(window.location.search).get('demo') === '1';
};

export const isCompact = () => {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(`(max-width: ${CONFIG.desktopMinWidth - 1}px)`).matches;
};

export const prefersReduced = () => {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};
