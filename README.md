# SUHEILAI

SUHEILAI is a cinematic, scroll-driven website for a fictional architectural observatory. It combines immersive video, layered typography, smooth scrolling, and responsive motion to create an interactive visual narrative.

## Features

- Scroll-synchronized video sequences
- Smooth scrolling and GSAP motion choreography
- Canvas-based particle effects
- Responsive layouts and reduced-motion support
- Optional automatic demo mode
- Bundled image and video assets

## Tech stack

- Vite
- Vanilla JavaScript
- GSAP and ScrollTrigger
- Lenis
- HTML5 Canvas

## Getting started

Requirements: Node.js 20 or later and npm.

```bash
git clone https://github.com/RoXsaita/suheilai-cinematic-website.git
cd suheilai-cinematic-website
npm install
npm run dev
```

The development server runs at `http://127.0.0.1:5173` by default.

## Scripts

```bash
npm run dev      # Start the development server
npm run build    # Create a production build
npm run preview  # Preview the production build
```

The development and build commands automatically stage the bundled videos in Vite's public asset directory.

## Demo mode

Open `http://127.0.0.1:5173/?demo=1` to enable automatic playback controls.

- `Space` plays or pauses the automatic scroll sequence.
- `R` returns to the opening frame.
- Manual scrolling stops automatic playback.

## Project structure

```text
assets/videos/                 Source video assets
public/assets/images/          Image and poster assets
scripts/sync-video-assets.mjs  Video asset staging
src/                           Application source and styles
index.html                     Page structure
```

## License

Licensed under the [MIT License](LICENSE).
