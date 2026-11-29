/* ==========================================================================
   NOCTIS — Central Tunable Configuration
   Adjust section heights, chapter scroll ranges, frame counts, paths,
   callout coordinates, and lineup metadata here.
   ========================================================================== */

window.NOCTIS_CONFIG = {
  // Viewport width threshold for switching to -mobile WebP frame sets
  mobileBreakpoint: 768,

  // Smoothing factor for canvas frame scrubbing (0.15 = responsive yet fluid)
  lerp: 0.15,

  // Smoothing factor for desktop headlight cursor
  cursorLerp: 0.18,

  // Hover debounce (ms) for desktop lineup accordion
  lineupHoverDebounceMs: 80,

  preloader: {
    // Number of initial hero frames loaded before revealing the page
    initialHeroFrames: 40,
    // Concurrent background fetch limit
    concurrency: 6,
  },

  hero: {
    sectionHeight: '600vh',
    frameCount: 515,
    desktopPath: 'assets/frames/hero/frame_',
    mobilePath: 'assets/frames/hero-mobile/frame_',
    extension: '.webp',
    padLength: 4,
    // Over the final 5% (0.95 -> 1.0), canvas fades to solid #07080A
    fadeOutStart: 0.95,
    maxSpeedKmh: 118,
    maxDistanceKm: 4.2,
    chapters: [
      { id: 0, start: 0.0, end: 0.12 },
      { id: 1, start: 0.22, end: 0.40 },
      { id: 2, start: 0.50, end: 0.68 },
      { id: 3, start: 0.80, end: 1.0 },
    ],
    // Normalized scroll positions shown as static cards under prefers-reduced-motion
    reducedMotionFrames: [0.0, 0.35, 0.65, 1.0],
  },

  dismantle: {
    sectionHeight: '350vh',
    frameCount: 198,
    desktopPath: 'assets/frames/dismantle/frame_',
    mobilePath: 'assets/frames/dismantle-mobile/frame_',
    extension: '.webp',
    padLength: 4,
    // Callouts begin appearing at 70% scroll progress
    calloutsStart: 0.70,
    // Coordinates are percentages (0–100) relative to the rendered car image box
    callouts: [
      {
        id: 'body',
        label: 'BODY',
        text: 'Carbon composite monocoque',
        revealAt: 0.70,
        dot: { x: 43, y: 36 },
        box: { x: 18, y: 26 },
      },
      {
        id: 'battery',
        label: 'BATTERY',
        text: '110 kWh structural pack',
        revealAt: 0.75,
        dot: { x: 47, y: 66 },
        box: { x: 18, y: 80 },
      },
      {
        id: 'drive',
        label: 'DRIVE',
        text: 'Dual axial-flux motors, 680 kW',
        revealAt: 0.80,
        dot: { x: 69, y: 59 },
        box: { x: 68, y: 80 },
      },
      {
        id: 'light',
        label: 'LIGHT',
        text: 'Single-line LED signature',
        revealAt: 0.85,
        dot: { x: 84, y: 49 },
        box: { x: 70, y: 24 },
      },
    ],
    // First and last dismantle frames shown under prefers-reduced-motion
    reducedMotionFrames: [0.0, 1.0],
  },

  lineup: [
    {
      id: 'gt-e',
      num: '01',
      name: 'GT-E',
      tagline: 'The grand tourer.',
      image: 'assets/cars/gt-e.webp',
      alt: 'NOCTIS GT-E matte graphite electric grand tourer coupe in side profile',
      specs: [
        { label: 'RANGE', value: '640 KM' },
        { label: '0–100 KM/H', value: '3.1 S' },
        { label: 'POWER', value: '680 KW' },
      ],
      swatches: [
        { name: 'Matte Graphite', hex: '#2B2E34' },
        { name: 'Obsidian Black', hex: '#101216' },
        { name: 'Liquid Slate', hex: '#585F6B' },
        { name: 'Satin Bone', hex: '#DDD8CE' },
      ],
    },
    {
      id: 's',
      num: '02',
      name: 'S',
      tagline: 'Four doors, no compromise.',
      image: 'assets/cars/s.webp',
      alt: 'NOCTIS S satin bone white four-door electric sport sedan in side profile',
      specs: [
        { label: 'RANGE', value: '600 KM' },
        { label: '0–100 KM/H', value: '3.6 S' },
        { label: 'POWER', value: '520 KW' },
      ],
      swatches: [
        { name: 'Satin Bone', hex: '#DDD8CE' },
        { name: 'Asphalt Grey', hex: '#22252A' },
        { name: 'Midnight Blue', hex: '#182438' },
        { name: 'Tungsten', hex: '#717780' },
      ],
    },
    {
      id: 'x',
      num: '03',
      name: 'X',
      tagline: 'Higher, never heavier.',
      image: 'assets/cars/x.webp',
      alt: 'NOCTIS X midnight blue electric coupe SUV in side profile',
      specs: [
        { label: 'RANGE', value: '560 KM' },
        { label: '0–100 KM/H', value: '4.2 S' },
        { label: 'POWER', value: '480 KW' },
      ],
      swatches: [
        { name: 'Midnight Blue', hex: '#18263D' },
        { name: 'Matte Graphite', hex: '#2B2E34' },
        { name: 'Deep Bronze', hex: '#3A332D' },
        { name: 'Satin Bone', hex: '#DDD8CE' },
      ],
    },
    {
      id: 'r',
      num: '04',
      name: 'R',
      tagline: 'Built for the track.',
      image: 'assets/cars/r.webp',
      alt: 'NOCTIS R satin black electric track coupe with fixed rear wing in side profile',
      specs: [
        { label: 'RANGE', value: '420 KM' },
        { label: '0–100 KM/H', value: '2.4 S' },
        { label: 'POWER', value: '900 KW' },
      ],
      swatches: [
        { name: 'Satin Black', hex: '#111215' },
        { name: 'Exposed Carbon', hex: '#23262B' },
        { name: 'Taillight Red', hex: '#A51D17' },
        { name: 'Silver Alloy', hex: '#9CA3AF' },
      ],
    },
    {
      id: 'one',
      num: '05',
      name: 'ONE',
      tagline: 'The future, early.',
      image: 'assets/cars/one.webp',
      alt: 'NOCTIS ONE liquid silver electric concept hypercar in side profile',
      specs: [
        { label: 'STATUS', value: 'CONCEPT' },
        { label: '0–100 KM/H', value: '—' },
        { label: 'POWER', value: '—' },
      ],
      swatches: [
        { name: 'Liquid Silver', hex: '#B4B9C2' },
        { name: 'Raw Titanium', hex: '#7A7E87' },
        { name: 'Matte Graphite', hex: '#2B2E34' },
        { name: 'Nightfall Black', hex: '#0E1014' },
      ],
    },
  ],
};
