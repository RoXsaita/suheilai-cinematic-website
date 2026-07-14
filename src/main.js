/**
 * SUHEILAI — Cinematic Scroll Showcase (vanilla Vite + GSAP + Lenis)
 * Modular: config, smooth scroll, choreography, rupture particles, demo.
 * Desktop-first 1440x900 spatial experience. Fifteen-second demo scroll.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CONFIG, isDemo, isCompact, prefersReduced } from './config.js';
import { initSmoothScroll, destroySmoothScroll, scrollTo, pauseLenis, resumeLenis } from './smoothScroll.js';
import { initChoreography, refreshChoreography } from './motionChoreography.js';
import { initRupture, updateRuptureProgress } from './ruptureParticles.js';
import { initDemoMode, destroyDemoMode } from './demoMode.js';
import './styles.css';

gsap.registerPlugin(ScrollTrigger);

// State
let ruptureApi = null;
let demoInitialized = false;
const reduced = prefersReduced();
const compact = isCompact();
const canScrubVideos = !reduced && !compact;

// DOM cache
const els = {
  loader: document.querySelector('.loader'),
  loaderCount: document.querySelector('.loader__count'),
  menuToggle: document.querySelector('.menu-toggle'),
  menu: document.querySelector('.menu'),
  cursor: document.querySelector('.cursor'),
  chapterNumber: document.querySelector('.nav__chapter span'),
  chapterTitle: document.querySelector('.nav__chapter b'),
  instrumentArchives: [...document.querySelectorAll('.instrument-archive')],
  hero: document.querySelector('.hero'),
  heroStage: document.querySelector('.hero__stage'),
  prologue: document.querySelector('.prologue'),
  crossing: document.querySelector('.crossing'),
  rupture: null,
  finale: null,
  main: document.querySelector('main'),
};

// Navigation (kept fully accessible)
function setMenu(open) {
  document.body.classList.toggle('menu-open', open);
  if (els.menuToggle) {
    els.menuToggle.setAttribute('aria-expanded', String(open));
    els.menuToggle.querySelector('span').textContent = open ? 'Close' : 'Index';
  }
  if (els.menu) els.menu.setAttribute('aria-hidden', String(!open));
}

function setupNavigation() {
  if (els.menuToggle && els.menu) {
    els.menuToggle.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
    els.menu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setMenu(false));
    });
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setMenu(false);
  });

  // Chapter live region
  const chapters = [...document.querySelectorAll('.chapter, section[id]')];
  if (els.chapterNumber && els.chapterTitle) {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      const ch = visible.target;
      els.chapterNumber.textContent = ch.dataset.chapter || els.chapterNumber.textContent;
      els.chapterTitle.textContent = ch.dataset.title || els.chapterTitle.textContent;
    }, { rootMargin: '-26% 0px -48%', threshold: [0, 0.25, 0.55, 0.85] });
    chapters.forEach((c) => observer.observe(c));
  }

  // Keyboard scroll anchors remain native + smooth via Lenis
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (id && id.length > 1) {
        const target = document.querySelector(id);
        if (target) {
          e.preventDefault();
          scrollTo(target, { offset: -60 });
        }
      }
    });
  });
}

function setupPointer() {
  if (!window.matchMedia('(pointer:fine)').matches || reduced) return;
  const cursor = els.cursor;
  if (!cursor) return;

  window.addEventListener('pointermove', (event) => {
    gsap.to(cursor, { x: event.clientX, y: event.clientY, duration: 0.28, ease: 'power3.out', overwrite: true });
  });

  document.querySelectorAll('[data-cursor]').forEach((element) => {
    element.addEventListener('mouseenter', () => {
      const span = cursor.querySelector('span');
      if (span) span.textContent = element.dataset.cursor;
      cursor.classList.add('is-active');
    });
    element.addEventListener('mouseleave', () => cursor.classList.remove('is-active'));
  });
}

function setupProgress() {
  const bar = document.querySelector('.scroll-progress');
  if (!bar || reduced) return;
  let raf = 0;
  const onScroll = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, window.scrollY / max));
      bar.style.transform = `scaleX(${p})`;
      raf = 0;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
}

// Loader + init sequence
function removeLoader() {
  if (els.loader) {
    els.loader.remove();
    els.loader = null;
  }
  document.body.classList.add('is-ready');
}

function initExperience() {
  removeLoader();
  setupNavigation();
  setupPointer();
  setupProgress();

  // Initialize Lenis + GSAP sync FIRST (before ScrollTriggers)
  initSmoothScroll();

  // Gather elements (rupture + finale may be dynamically referenced)
  const ruptureEl = document.querySelector('.rupture');
  const finaleEl = document.querySelector('.finale') || document.querySelector('.evidence');
  els.rupture = ruptureEl;
  els.finale = finaleEl;

  // Rupture canvas (maximal wow moment)
  let ruptureCanvasApi = null;
  const canvas = document.querySelector('.rupture__canvas');
  if (canvas && !reduced && !compact) {
    ruptureCanvasApi = initRupture(canvas);
  }
  els.ruptureCanvasApi = ruptureCanvasApi;

  // Master choreography (hero pin/scrub, prologue masks, crossing, finale, etc.)
  initChoreography({
    instrumentArchives: els.instrumentArchives,
    heroStage: els.heroStage,
    prologue: els.prologue,
    crossing: els.crossing,
    rupture: ruptureEl,
    ruptureCanvasApi,
    finale: finaleEl,
  });

  // Demo mode
  if (isDemo()) {
    demoInitialized = true;
    initDemoMode();
  }

  // Video error fallbacks (posters stay)
  document.querySelectorAll('video').forEach((video) => {
    video.addEventListener('error', () => {
      video.classList.add('has-error');
      video.style.opacity = '0';
    }, { once: true });
  });

  // Initial refresh after everything mounted
  setTimeout(() => {
    ScrollTrigger.refresh();
    // Force one more in case Lenis settled layout
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }, 80);

  // Expose minimal debug surface (non-production safe)
  window.KAIROS = {
    config: CONFIG,
    scrollTo,
    refresh: () => ScrollTrigger.refresh(),
    pause: () => { pauseLenis(); },
    resume: () => { resumeLenis(); },
  };
}

function boot() {
  if (reduced) {
    initExperience();
    return;
  }

  // Cinematic aperture loader
  const state = { value: 0 };
  gsap.timeline({ onComplete: initExperience })
    .to(state, {
      value: 100,
      duration: 1.05,
      ease: 'power3.inOut',
      onUpdate: () => {
        const v = Math.round(state.value);
        if (els.loaderCount) els.loaderCount.textContent = String(v).padStart(2, '0');
        if (els.loader) els.loader.style.setProperty('--load-progress', v / 100);
      },
    })
    .to('.loader__aperture span', { scaleY: 1, duration: 0.5, ease: 'power3.inOut' }, '-=.12')
    .to(els.loader, { yPercent: -104, duration: 0.82, ease: 'power4.inOut' }, '-=.05');
}

// Boot
document.addEventListener('DOMContentLoaded', () => {
  // Prevent any horizontal scroll bleed (desktop cinematic)
  // `clip` prevents horizontal bleed without creating a scroll container that breaks sticky stages.
  document.documentElement.style.overflowX = 'clip';
  document.body.style.overflowX = 'clip';
  boot();
});

// Cleanup on unload
window.addEventListener('beforeunload', () => {
  try {
    destroySmoothScroll();
    if (demoInitialized) destroyDemoMode();
  } catch (e) {}
});
