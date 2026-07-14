/**
 * ?demo=1 mode.
 * - Simplified chrome (hides rails, progress, some nav chrome)
 * - Space: start/pause a restartable 15-second full-page auto scroll
 * - R: reset to top
 * - Uses GSAP timeline driven by config.demo.duration
 * - Manual scroll always works; auto-scroll respects Lenis if present
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CONFIG, isDemo } from './config.js';
import { scrollTo, getLenis, resumeLenis } from './smoothScroll.js';

let demoActive = false;
let demoTl = null;
let isPlaying = false;
let keyHandler = null;

function applyDemoChrome() {
  document.body.classList.add('demo-mode');

  // Hide specified chrome elements
  CONFIG.demo.hideSelectors.forEach((sel) => {
    document.querySelectorAll(sel).forEach((el) => {
      el.style.display = 'none';
    });
  });

  // Dim nav a little, keep brand and menu functional
  const nav = document.querySelector('.nav');
  if (nav) nav.style.opacity = '0.82';

  // Add a subtle demo badge
  let badge = document.querySelector('.demo-badge');
  if (!badge) {
    badge = document.createElement('div');
    badge.className = 'demo-badge';
    badge.textContent = 'DEMO';
    document.body.appendChild(badge);
  }
  badge.style.cssText = 'position:fixed;bottom:14px;right:18px;z-index:220;font:400 9px/1 DM Mono,monospace;letter-spacing:.12em;color:#e86a2d;opacity:.6;pointer-events:none;';
}

function removeDemoChrome() {
  document.body.classList.remove('demo-mode');
  CONFIG.demo.hideSelectors.forEach((sel) => {
    document.querySelectorAll(sel).forEach((el) => {
      el.style.display = '';
    });
  });
  const nav = document.querySelector('.nav');
  if (nav) nav.style.opacity = '';
  const badge = document.querySelector('.demo-badge');
  if (badge) badge.remove();
}

function getScrollHeight() {
  return Math.max(
    document.body.scrollHeight,
    document.documentElement.scrollHeight,
    document.body.offsetHeight,
    document.documentElement.offsetHeight
  );
}

function createDemoTimeline() {
  if (demoTl) {
    demoTl.kill();
  }

  const duration = CONFIG.demo.duration;
  const totalScroll = Math.max(1200, getScrollHeight() - window.innerHeight);

  demoTl = gsap.timeline({
    paused: true,
    onComplete: () => {
      isPlaying = false;
      // Allow restart on next Space
    },
  });

  // Use a proxy object so we can scrub total page progress smoothly
  const proxy = { y: window.scrollY || 0 };

  demoTl.to(proxy, {
    y: totalScroll,
    duration,
    ease: CONFIG.demo.ease,
    onUpdate: () => {
      // Drive scroll position directly
      const targetY = proxy.y;
      if (getLenis()) {
        // Direct position set for demo (Lenis will smooth a little but we drive hard)
        getLenis().scrollTo(targetY, { immediate: true, lock: false });
      } else {
        window.scrollTo(0, targetY);
      }
      // Force ScrollTrigger sync
      ScrollTrigger.update();
    },
  });

  return demoTl;
}

function toggleDemoScroll() {
  if (!demoActive) return;

  if (!demoTl) {
    demoTl = createDemoTimeline();
  }

  if (isPlaying) {
    demoTl.pause();
    isPlaying = false;
    resumeLenis();
  } else {
    // If finished, restart from top
    if (demoTl.progress() >= 0.999) {
      demoTl.progress(0);
      if (getLenis()) {
        getLenis().scrollTo(0, { immediate: true });
      } else {
        window.scrollTo(0, 0);
      }
    }
    // Keep Lenis running: immediate scroll commands are ignored while it is stopped.
    resumeLenis();
    demoTl.play();
    isPlaying = true;
  }
}

function resetDemo() {
  if (!demoActive) return;
  if (demoTl) {
    demoTl.pause().progress(0);
  }
  isPlaying = false;
  resumeLenis();
  scrollTo(0, { immediate: true });
  // Small delay to let scroll settle then refresh triggers
  setTimeout(() => ScrollTrigger.refresh(), 60);
}

function onKey(e) {
  if (!demoActive) return;
  const key = e.key.toLowerCase();

  if (key === CONFIG.demo.toggleKey || key === ' ') {
    e.preventDefault();
    toggleDemoScroll();
  }
  if (key === CONFIG.demo.resetKey) {
    e.preventDefault();
    resetDemo();
  }
}

export function initDemoMode() {
  demoActive = isDemo();
  if (!demoActive) return;

  applyDemoChrome();

  // Keyboard
  keyHandler = onKey;
  window.addEventListener('keydown', keyHandler, { passive: false });

  // Hint on first interaction (non-intrusive)
  const hint = document.createElement('div');
  hint.className = 'demo-hint';
  hint.textContent = 'SPACE play/pause 15s pass  •  R reset';
  hint.style.cssText = 'position:fixed;bottom:36px;left:50%;transform:translateX(-50%);z-index:230;font:400 9px DM Mono,monospace;letter-spacing:.08em;color:#a8aaa6;opacity:0.45;pointer-events:none;white-space:nowrap;';
  document.body.appendChild(hint);
  setTimeout(() => {
    if (hint && hint.parentNode) hint.parentNode.removeChild(hint);
  }, 5200);

  // Make sure we can always scroll manually
  document.addEventListener('wheel', () => {
    if (isPlaying && demoTl) {
      demoTl.pause();
      isPlaying = false;
      resumeLenis();
    }
  }, { passive: true, once: false });

  // Touch also interrupts
  document.addEventListener('touchstart', () => {
    if (isPlaying && demoTl) {
      demoTl.pause();
      isPlaying = false;
      resumeLenis();
    }
  }, { passive: true });

  // Expose for external
  window.KAIROS_DEMO = { playPause: toggleDemoScroll, reset: resetDemo };

  // Auto kick hint that demo is active
  console.info('%c[SUHEILAI] Demo mode active — press SPACE to play the 15s cinematic scroll. R resets.', 'color:#e86a2d');
}

export function destroyDemoMode() {
  demoActive = false;
  if (keyHandler) {
    window.removeEventListener('keydown', keyHandler);
    keyHandler = null;
  }
  if (demoTl) {
    demoTl.kill();
    demoTl = null;
  }
  isPlaying = false;
  removeDemoChrome();
  const hint = document.querySelector('.demo-hint');
  if (hint) hint.remove();
  delete window.KAIROS_DEMO;
}
