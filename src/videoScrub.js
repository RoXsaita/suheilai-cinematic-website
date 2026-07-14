/**
 * Focused reusable video scrubber.
 * Reversible, smooth, deterministic. Returns controller with destroy().
 * Used by hero + crossing + any future scrubs.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CONFIG, isCompact, prefersReduced } from './config.js';

export function createVideoScrubber(video, triggerEl, options = {}) {
  if (!video || !triggerEl || prefersReduced() || isCompact()) {
    return { destroy: () => {} };
  }

  const state = { target: 0, current: 0, raf: 0, active: true };
  const lerp = options.lerp ?? CONFIG.videoScrubLerp ?? 0.22;

  const updateFrame = () => {
    if (!state.active || !Number.isFinite(video.duration) || video.duration <= 0) {
      if (state.active) state.raf = requestAnimationFrame(updateFrame);
      return;
    }
    state.current += (state.target - state.current) * lerp;
    const diff = Math.abs(state.current - video.currentTime);
    if (diff > 0.016) {
      video.currentTime = Math.max(0, Math.min(video.duration - 0.028, state.current));
    }
    if (Math.abs(state.target - state.current) > 0.009) {
      state.raf = requestAnimationFrame(updateFrame);
    } else {
      state.raf = 0;
    }
  };

  const onProgress = (progress) => {
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
    state.target = progress * Math.max(0.01, video.duration - 0.03);
    if (!state.raf) state.raf = requestAnimationFrame(updateFrame);
    options.onProgress?.(progress, state.target, video.duration);
  };

  // Prepare video
  video.preload = 'auto';
  video.pause();

  let st = null;
  const createST = () => {
    if (st) st.kill();
    st = ScrollTrigger.create({
      trigger: triggerEl,
      start: options.start || 'top top',
      end: options.end || 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => onProgress(self.progress),
    });
    return st;
  };

  const onLoaded = () => {
    state.current = Math.min(state.current, Math.max(0, video.duration - 0.03));
    onProgress(st ? st.progress : 0);
    ScrollTrigger.refresh();
  };

  video.addEventListener('loadedmetadata', onLoaded, { once: true });

  // Kick load
  try { video.load(); } catch (e) {}

  // Create trigger
  st = createST();

  // Prime once on interaction (required for some browsers)
  const prime = () => {
    if (!state.active) return;
    video.play().then(() => video.pause()).catch(() => {});
  };
  window.addEventListener('pointerdown', prime, { once: true });
  window.addEventListener('keydown', prime, { once: true });

  const destroy = () => {
    state.active = false;
    if (state.raf) cancelAnimationFrame(state.raf);
    if (st) st.kill();
    video.removeEventListener('loadedmetadata', onLoaded);
    window.removeEventListener('pointerdown', prime);
    window.removeEventListener('keydown', prime);
  };

  return { destroy, refresh: () => { if (st) st.refresh(); } };
}
