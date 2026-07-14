import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CONFIG, isCompact, prefersReduced } from './config.js';

let triggers = [];
let animations = [];
let mediaControllers = [];
let cleanups = [];

function remember(animation) {
  if (animation) animations.push(animation);
  if (animation?.scrollTrigger) triggers.push(animation.scrollTrigger);
  return animation;
}

function rememberTrigger(trigger) {
  if (trigger) triggers.push(trigger);
  return trigger;
}

function destroyAll() {
  mediaControllers.forEach((controller) => controller.destroy());
  mediaControllers = [];
  cleanups.forEach((cleanup) => cleanup());
  cleanups = [];
  triggers.forEach((trigger) => trigger.kill?.());
  triggers = [];
  animations.forEach((animation) => animation.kill?.());
  animations = [];
}

function pinAct(section, stage) {
  if (!section || !stage || isCompact() || prefersReduced()) return;
  const sectionIndex = [...document.querySelectorAll('main > section')].indexOf(section);
  gsap.set(stage, { zIndex: 90 - Math.max(0, sectionIndex) * 10 });
  const trigger = ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom top',
    pin: stage,
    pinSpacing: false,
    anticipatePin: 1,
    invalidateOnRefresh: true,
    onToggle: (self) => gsap.set(stage, { autoAlpha: self.isActive ? 1 : 0 }),
  });
  gsap.set(stage, { autoAlpha: trigger.isActive ? 1 : 0 });
  rememberTrigger(trigger);
}

function createActPlayback(video, section) {
  if (!video || !section || isCompact() || prefersReduced()) return null;

  video.muted = true;
  video.loop = false;
  video.preload = 'auto';
  video.playsInline = true;
  video.load();

  const play = () => {
    if (video.ended || (Number.isFinite(video.duration) && video.currentTime >= video.duration - 0.08)) {
      video.currentTime = 0;
    }
    video.play().catch(() => {});
  };
  const pause = () => video.pause();

  const trigger = ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom top',
    onToggle: (self) => self.isActive ? play() : pause(),
    onEnterBack: play,
    onLeaveBack: () => {
      pause();
      video.currentTime = 0;
    },
  });
  rememberTrigger(trigger);
  requestAnimationFrame(() => {
    const rect = section.getBoundingClientRect();
    if (trigger.isActive || (rect.top <= 1 && rect.bottom > 1)) play();
  });

  const controller = {
    destroy() {
      pause();
      trigger.kill();
    },
  };
  mediaControllers.push(controller);
  return controller;
}

function setupVelocityPunch(stage) {
  if (!stage || isCompact() || prefersReduced()) return;
  let lastY = window.scrollY;
  let frame = 0;
  const onScroll = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      const velocity = Math.max(-42, Math.min(42, window.scrollY - lastY));
      lastY = window.scrollY;
      gsap.to(stage, {
        skewY: velocity * 0.035,
        scaleX: 1 + Math.abs(velocity) * 0.00028,
        duration: 0.32,
        ease: 'power3.out',
        overwrite: 'auto',
      });
      frame = 0;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  cleanups.push(() => {
    window.removeEventListener('scroll', onScroll);
    if (frame) cancelAnimationFrame(frame);
  });
}

function formatTime(time) {
  const value = Number.isFinite(time) ? time : 0;
  return `00:0${Math.min(9, Math.floor(value))}.${Math.floor((value % 1) * 10)}`;
}

function triggerFlash(color = '#e86a2d') {
  const flash = document.querySelector('.act-flash');
  if (!flash) return;
  flash.style.setProperty('--flash-color', color);
  gsap.timeline()
    .set(flash, { transformOrigin: 'left center' })
    .fromTo(flash, { scaleX: 0, opacity: 0 }, { scaleX: 1, opacity: 0.92, duration: 0.2, ease: 'power4.in' })
    .to(flash, { transformOrigin: 'right center', scaleX: 0, opacity: 0, duration: 0.34, ease: 'power4.out' });
}

function setupActFlashes() {
  let flash = document.querySelector('.act-flash');
  if (!flash) {
    flash = document.createElement('div');
    flash.className = 'act-flash';
    flash.setAttribute('aria-hidden', 'true');
    document.body.appendChild(flash);
  }

  [...document.querySelectorAll('main > section')].slice(1).forEach((section, index) => {
    rememberTrigger(ScrollTrigger.create({
      trigger: section,
      start: 'top 4%',
      onEnter: () => triggerFlash(index % 2 ? '#e8e4db' : '#e86a2d'),
      onEnterBack: () => triggerFlash(index % 2 ? '#e8e4db' : '#e86a2d'),
    }));
  });
}

export function setupInstrumentArchive(section) {
  if (!section || prefersReduced() || isCompact()) return;
  const stage = section.querySelector('.instrument-archive__stage');
  const panels = [...section.querySelectorAll('.instrument-panel')];
  const videos = panels.map((panel) => panel.querySelector('video'));
  const lightboxes = panels.map((panel) => panel.querySelector('.instrument-panel__lightbox'));
  const copies = panels.map((panel) => panel.querySelector('.instrument-panel__copy'));
  const railItems = [...section.querySelectorAll('.instrument-archive__rail span')];
  const counter = section.querySelector('.instrument-archive__counter');
  const clock = section.querySelector('.instrument-archive__clock');
  const meter = section.querySelector('.instrument-archive__meter span');
  const scan = section.querySelector('.instrument-archive__scan');
  const ghost = section.querySelector('.instrument-archive__ghost');
  const ambient = section.querySelector('.instrument-archive__ambient');
  const archiveIndex = Number(section.dataset.itemIndex || 1);
  if (!stage || videos.some((video) => !video)) return;

  pinAct(section, stage);
  setupVelocityPunch(section.querySelector('.instrument-archive__panels'));

  const states = videos.map((video) => ({ video, duration: 0, normalized: -1, pending: 0 }));
  states.forEach((state) => {
    const { video } = state;
    video.muted = true;
    video.loop = false;
    video.preload = 'auto';
    video.playsInline = true;
    video.pause();
    video.currentTime = 0;

    const onMetadata = () => {
      state.duration = video.duration;
      const end = Math.max(0, state.duration - 1 / 60);
      video.currentTime = state.pending * end;
    };
    video.addEventListener('loadedmetadata', onMetadata);
    cleanups.push(() => video.removeEventListener('loadedmetadata', onMetadata));
    if (video.readyState >= 1) onMetadata();
    else video.load();
  });

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const smooth = (value) => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };
  const seek = (state, normalized) => {
    const value = clamp(normalized);
    state.pending = value;
    if (Math.abs(value - state.normalized) < 1 / 900) return;
    state.normalized = value;
    if (!state.duration) return;
    const target = value * Math.max(0, state.duration - 1 / 60);
    if (Math.abs(state.video.currentTime - target) > 1 / 120) state.video.currentTime = target;
  };

  let activeIndex = -1;
  const render = (progress) => {
    const total = panels.length;
    const scaled = clamp(progress, 0, 0.999999) * total;
    const index = Math.min(total - 1, Math.floor(scaled));
    const local = scaled - index;
    const filmProgress = smooth((local - 0.07) / 0.74);
    const transition = index < total - 1 ? smooth((local - 0.91) / 0.09) : 0;

    states.forEach((state, panelIndex) => {
      if (panelIndex < index) seek(state, 1);
      else if (panelIndex > index) seek(state, 0);
      else seek(state, filmProgress);
    });

    panels.forEach((panel, panelIndex) => {
      const isCurrent = panelIndex === index;
      const isIncoming = panelIndex === index + 1 && transition > 0;
      const opacity = isCurrent ? 1 - transition : isIncoming ? transition : 0;
      panel.classList.toggle('is-active', opacity > 0.001);
      panel.style.opacity = String(opacity);
      panel.style.visibility = opacity > 0.001 ? 'visible' : 'hidden';
      panel.style.clipPath = isIncoming ? `inset(0 ${100 - transition * 100}% 0 0)` : 'inset(0 0 0 0)';
      panel.style.transform = `translate3d(${isIncoming ? (1 - transition) * 3 : 0}vw, 0, 0)`;

      if (isCurrent) {
        const breathe = Math.sin(local * Math.PI) * 0.022;
        lightboxes[panelIndex].style.transform = `scale(${1 + breathe})`;
        const copyIn = smooth(local / 0.12);
        const copyOut = 1 - smooth((local - 0.76) / 0.15);
        copies[panelIndex].style.opacity = String(copyIn * copyOut);
        copies[panelIndex].style.transform = `translateY(${(1 - copyIn) * 42 - (1 - copyOut) * 24}px)`;
      }
    });

    if (index !== activeIndex) {
      activeIndex = index;
      railItems.forEach((item, itemIndex) => item.classList.toggle('is-active', itemIndex === index));
      if (counter) counter.textContent = `${String(archiveIndex).padStart(2, '0')} / 04`;
    }

    if (clock) {
      const duration = states[index].duration || 10.04;
      clock.textContent = formatTime(filmProgress * duration);
    }
    if (meter) meter.style.transform = `scaleX(${progress})`;
    if (scan) {
      scan.style.opacity = String(0.18 + Math.sin(local * Math.PI) * 0.72);
      scan.style.transform = `translateX(${local * Math.max(0, window.innerWidth * 0.8)}px)`;
    }
    if (ghost) ghost.style.transform = `translateX(${(progress - 0.5) * -18}vw) scale(${1 + Math.sin(progress * Math.PI) * 0.08})`;
    if (ambient) ambient.style.transform = `perspective(800px) rotateX(${58 - progress * 6}deg) rotateZ(${(progress - 0.5) * 3}deg) translateY(27%)`;
    document.documentElement.style.setProperty('--instruments-progress', progress.toFixed(4));
  };

  const trigger = ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom top',
    scrub: 0.04,
    invalidateOnRefresh: true,
    onUpdate: (self) => render(self.progress),
    onRefresh: (self) => render(self.progress),
  });
  rememberTrigger(trigger);
  render(trigger.progress);

  mediaControllers.push({
    destroy() {
      trigger.kill();
      states.forEach((state) => state.video.pause());
    },
  });
}

export function setupHero(stage) {
  if (!stage || prefersReduced()) return;
  const section = stage.closest('.hero');
  const video = stage.querySelector('video');
  const media = stage.querySelector('.hero__media');
  const content = stage.querySelector('.hero__content');
  const lines = [...stage.querySelectorAll('.hero h1 i')];
  const echoes = [...stage.querySelectorAll('.hero__echo span')];
  const traces = [...stage.querySelectorAll('.hero__traces i')];
  const veil = stage.querySelector('.hero__veil');

  pinAct(section, stage);
  createActPlayback(video, section);
  if (video && window.scrollY < 2) requestAnimationFrame(() => video.play().catch(() => {}));
  setupVelocityPunch(content);

  const timeline = gsap.timeline({
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: 0.32 },
  });

  timeline
    .fromTo(media, { scale: 1.015, rotateZ: 0 }, { scale: 1.19, rotateZ: 0.45, duration: 1, ease: 'none' }, 0)
    .to(veil, { opacity: 0.82, duration: 0.65, ease: 'none' }, 0.2)
    .to(lines[0], { xPercent: -54, yPercent: -26, rotateX: -24, rotateY: 13, scale: 1.12, duration: 0.34, ease: 'power3.in' }, 0.37)
    .to(lines[1], { xPercent: 52, yPercent: 32, rotateX: 20, rotateY: -15, scale: 1.18, duration: 0.34, ease: 'power3.in' }, 0.39)
    .to(content, { opacity: 0.22, duration: 0.25 }, 0.68)
    .to(traces, { scaleX: 4.5, opacity: 1, stagger: 0.04, duration: 0.28, ease: 'power3.inOut' }, 0.18);

  echoes.forEach((echo, index) => {
    timeline.fromTo(echo,
      { xPercent: index % 2 ? 85 : -85, opacity: 0, scale: 0.75 },
      { xPercent: index % 2 ? -38 : 38, opacity: index === 2 ? 0.58 : 0.38, scale: 1.18, duration: 0.5, ease: 'power2.inOut' },
      0.16 + index * 0.08,
    ).to(echo, { opacity: 0, scale: 1.75, duration: 0.2 }, 0.72 + index * 0.025);
  });

  remember(timeline);
}

export function setupPrologue(section) {
  if (!section || prefersReduced()) return;
  const stage = section.querySelector('.prologue__stage');
  const statements = [...section.querySelectorAll('.display-copy')];
  const notes = section.querySelector('.prologue__notes');
  const aperture = section.querySelector('.prologue__aperture');
  const index = section.querySelector('.section-index');

  pinAct(section, stage);
  setupVelocityPunch(section.querySelector('.prologue__statement'));

  gsap.set(statements[0], { clipPath: 'inset(0 100% 0 0)', xPercent: -8 });
  gsap.set(statements[1], { clipPath: 'inset(0 0 0 100%)', xPercent: 8 });
  gsap.set(notes, { opacity: 0, y: 70 });

  const timeline = gsap.timeline({
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: 0.28 },
  });

  timeline
    .fromTo(index, { opacity: 0, x: -80 }, { opacity: 1, x: 0, duration: 0.12 }, 0)
    .to(statements[0], { clipPath: 'inset(0 0% 0 0)', xPercent: 0, duration: 0.2, ease: 'power4.out' }, 0.03)
    .to(statements[1], { clipPath: 'inset(0 0 0 0%)', xPercent: 0, duration: 0.2, ease: 'power4.out' }, 0.12)
    .to(aperture, { scaleY: 1, duration: 0.28, ease: 'power4.inOut' }, 0.16)
    .to(notes, { opacity: 1, y: 0, duration: 0.18, ease: 'power3.out' }, 0.26)
    .to(statements[0], { xPercent: -18, rotateZ: -2.5, scale: 1.12, filter: 'blur(3px)', duration: 0.22, ease: 'power3.in' }, 0.66)
    .to(statements[1], { xPercent: 20, rotateZ: 2.5, scale: 1.14, filter: 'blur(3px)', duration: 0.22, ease: 'power3.in' }, 0.66)
    .to(notes, { opacity: 0, y: -80, duration: 0.14 }, 0.72)
    .to(aperture, { scaleX: Math.max(900, window.innerWidth), opacity: 0.88, duration: 0.18, ease: 'power4.in' }, 0.79)
    .to(stage, { backgroundColor: '#e86a2d', duration: 0.08 }, 0.91);

  remember(timeline);
}

export function setupCrossing(section) {
  if (!section) return;
  const stage = section.querySelector('.crossing__sticky');
  const video = stage?.querySelector('video');
  const media = stage?.querySelector('.crossing__media');
  const frame = stage?.querySelector('.crossing__frame');
  const captions = [...(stage?.querySelectorAll('.crossing__caption') || [])];
  const meter = stage?.querySelector('.crossing__meter span');
  const clock = stage?.querySelector('.crossing__time');
  const wash = stage?.querySelector('.crossing__wash');
  const scans = [...(stage?.querySelectorAll('.crossing__scan i') || [])];
  const energy = stage?.querySelector('.crossing__energy');
  if (!stage) return;

  pinAct(section, stage);
  createActPlayback(video, section);
  setupVelocityPunch(stage.querySelector('.crossing__captions'));

  if (video && clock) {
    const updateClock = () => { clock.textContent = formatTime(video.currentTime); };
    video.addEventListener('timeupdate', updateClock);
    cleanups.push(() => video.removeEventListener('timeupdate', updateClock));
  }

  let activeCue = -1;
  rememberTrigger(ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom top',
    scrub: 0.15,
    onUpdate: (self) => {
      const p = self.progress;
      const cue = p < 0.3 ? 0 : p < 0.66 ? 1 : 2;
      if (cue !== activeCue) {
        activeCue = cue;
        captions.forEach((caption, index) => caption.classList.toggle('is-active', index === cue));
      }
      if (meter) meter.style.transform = `scaleX(${p})`;
      if (wash) wash.style.opacity = String(0.54 - p * 0.36);
      if (frame) frame.style.transform = `perspective(900px) scale(${1 + p * 0.055}) rotateZ(${(p - 0.5) * 1.2}deg)`;
      document.documentElement.style.setProperty('--crossing-progress', p.toFixed(3));
    },
  }));

  const timeline = gsap.timeline({
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: 0.25 },
  });
  timeline
    .fromTo(media, { scale: 1.13, rotateZ: -0.35 }, { scale: 1.015, rotateZ: 0.35, duration: 1, ease: 'none' }, 0)
    .fromTo(scans, { xPercent: -125 }, { xPercent: 125, stagger: 0.08, duration: 0.58, ease: 'power2.inOut' }, 0.08)
    .fromTo(energy, { opacity: 0, scaleX: 0.2 }, { opacity: 1, scaleX: 1.6, duration: 0.45, ease: 'power3.inOut' }, 0.24)
    .to(energy, { opacity: 0.2, scaleX: 2.5, duration: 0.3 }, 0.7);
  remember(timeline);
}

export function setupRupture(section, canvasApi) {
  if (!section || !canvasApi || prefersReduced()) return;
  const stage = section.querySelector('.rupture__stage');
  const label = section.querySelector('.rupture__label');
  const grid = section.querySelector('.rupture__grid');
  const waves = [...section.querySelectorAll('.rupture__shockwaves i')];
  const words = [...section.querySelectorAll('.rupture__word span')];
  const canvas = section.querySelector('.rupture__canvas');

  pinAct(section, stage);
  setupVelocityPunch(section.querySelector('.rupture__overlay'));

  rememberTrigger(ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom top',
    scrub: 0.08,
    onToggle: (self) => canvasApi.setActive?.(self.isActive),
    onUpdate: (self) => canvasApi.setProgress(self.progress),
  }));

  const timeline = gsap.timeline({
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: 0.16 },
  });
  timeline
    .fromTo(grid, { opacity: 0, rotateZ: -7, scale: 1.7 }, { opacity: 0.32, rotateZ: 4, scale: 1.02, duration: 0.55, ease: 'power3.out' }, 0)
    .fromTo(label, { opacity: 0, x: -100 }, { opacity: 1, x: 0, duration: 0.14 }, 0.05)
    .fromTo(words[0], { xPercent: -115, opacity: 0 }, { xPercent: 18, opacity: 0.48, duration: 0.34, ease: 'power4.out' }, 0.14)
    .fromTo(words[1], { xPercent: 110, opacity: 0 }, { xPercent: -12, opacity: 0.5, duration: 0.34, ease: 'power4.out' }, 0.25)
    .to(words, { scale: 1.7, opacity: 0, stagger: 0.03, duration: 0.22, ease: 'power4.in' }, 0.7)
    .to(grid, { opacity: 0.04, scale: 2.2, duration: 0.24 }, 0.75)
    .to(canvas, { scale: 1.13, filter: 'brightness(1.35) contrast(1.2)', duration: 0.28 }, 0.62);

  waves.forEach((wave, index) => {
    timeline.fromTo(wave,
      { scale: 0.1, opacity: 0.95 },
      { scale: 18 + index * 5, opacity: 0, duration: 0.3, ease: 'power2.out' },
      0.34 + index * 0.09,
    );
  });
  remember(timeline);
}

export function setupFinale(section) {
  if (!section || prefersReduced()) return;
  const stage = section.querySelector('.finale__sticky');
  const video = section.querySelector('.finale__plate--image video');
  const plates = [...section.querySelectorAll('.finale__plate')];
  const svgPaths = [...section.querySelectorAll('.finale__connectors path, .finale__connectors line')];
  const headline = section.querySelector('.finale__headline');
  const acts = [...section.querySelectorAll('.finale__acts .act')];
  const payoff = section.querySelector('.finale__payoff');
  const aperture = section.querySelector('.finale__aperture');
  if (!stage) return;

  pinAct(section, stage);
  createActPlayback(video, section);
  setupVelocityPunch(section.querySelector('.finale__inner'));

  svgPaths.forEach((path) => {
    const length = path.getTotalLength?.() || 500;
    gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
  });

  const words = headline ? headline.textContent.trim().split(/\s+/) : [];
  if (headline) {
    headline.innerHTML = words.map((word) => `<span class="word">${word}&nbsp;</span>`).join('');
  }

  const timeline = gsap.timeline({
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: 0.24 },
  });

  plates.forEach((plate, index) => {
    timeline.fromTo(plate,
      { xPercent: index === 0 ? -120 : 120, yPercent: index * 14 - 12, rotateZ: index === 1 ? 24 : -18, scale: 0.72, opacity: 0 },
      { xPercent: 0, yPercent: 0, rotateZ: 0, scale: 1, opacity: 1, duration: 0.28, ease: 'power4.out' },
      0.03 + index * 0.08,
    ).to(plate, {
      xPercent: index === 0 ? -38 : index === 1 ? 8 : 42,
      yPercent: index === 1 ? -18 : 12,
      rotateZ: index === 1 ? -8 : index === 0 ? -5 : 7,
      scale: index === 1 ? 1.18 : 0.91,
      duration: 0.26,
      ease: 'power3.inOut',
    }, 0.58);
  });

  svgPaths.forEach((path, index) => {
    timeline.to(path, { strokeDashoffset: 0, duration: 0.24, ease: 'none' }, 0.24 + index * 0.025);
  });

  timeline
    .fromTo(headline?.querySelectorAll('.word'), { yPercent: 130, rotateX: -80, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, stagger: 0.025, duration: 0.2, ease: 'power4.out' }, 0.33)
    .fromTo(acts, { y: 45, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.035, duration: 0.15 }, 0.43)
    .fromTo(payoff, { yPercent: 120, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.18, ease: 'power4.out' }, 0.68)
    .to(aperture, { scaleX: Math.max(80, window.innerWidth / 25), scaleY: 8, boxShadow: '0 0 160px 60px rgba(232,106,45,.75)', duration: 0.22, ease: 'power4.in' }, 0.78)
    .to(plates, { opacity: 0.14, filter: 'blur(7px)', duration: 0.18 }, 0.82);

  remember(timeline);
}

export function initChoreography(elements) {
  destroyAll();

  if (prefersReduced()) {
    document.querySelector('.crossing__caption')?.classList.add('is-active');
    return;
  }

  setupActFlashes();
  setupHero(elements.heroStage);
  setupPrologue(elements.prologue);
  elements.instrumentArchives?.forEach(setupInstrumentArchive);
  setupCrossing(elements.crossing);
  if (elements.rupture && elements.ruptureCanvasApi) setupRupture(elements.rupture, elements.ruptureCanvasApi);
  setupFinale(elements.finale);

  remember(gsap.to('.grain', {
    opacity: 0.11,
    scrollTrigger: { trigger: 'main', start: 'top top', end: 'bottom bottom', scrub: 1.2 },
  }));
}

export function refreshChoreography() {
  ScrollTrigger.refresh();
}
