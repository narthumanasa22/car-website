/* ==========================================================================
   NOCTIS — Scrollytelling, Interactions & Custom Cursor
   Plain vanilla JS, zero external dependencies.
   ========================================================================== */

(() => {
  'use strict';

  const CONFIG = window.NOCTIS_CONFIG;
  if (!CONFIG) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isFinePointer = window.matchMedia('(pointer: fine)').matches;

  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
  const lerp = (a, b, t) => a + (b - a) * t;

  const isMobileViewport = () => window.innerWidth < CONFIG.mobileBreakpoint;

  function buildFrameUrl(seqCfg, index, mobile) {
    const base = mobile ? seqCfg.mobilePath : seqCfg.desktopPath;
    const num = String(index + 1).padStart(seqCfg.padLength, '0');
    return `${base}${num}${seqCfg.extension}`;
  }

  /* ------------------------------------------------------------------------
     Apply Configurable Section Heights
     ------------------------------------------------------------------------ */
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--hero-height', CONFIG.hero.sectionHeight);
  rootStyle.setProperty('--dismantle-height', CONFIG.dismantle.sectionHeight);

  /* ------------------------------------------------------------------------
     Image Sequence Loader & Cache
     ------------------------------------------------------------------------ */
  function createSequenceStore(seqCfg, mobile, onFrameReady) {
    const count = seqCfg.frameCount;
    const images = new Array(count);
    const decoded = new Array(count).fill(false);
    const started = new Array(count).fill(false);

    function loadSingle(index) {
      if (index < 0 || index >= count || started[index]) {
        return Promise.resolve();
      }
      started[index] = true;

      return new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        images[index] = img;

        const markReady = () => {
          decoded[index] = true;
          if (onFrameReady) onFrameReady(index);
          resolve();
        };

        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().then(markReady).catch(markReady);
          } else {
            markReady();
          }
        };

        img.onerror = () => {
          resolve();
        };

        img.src = buildFrameUrl(seqCfg, index, mobile);
      });
    }

    // Load index range sequentially/batched in strict ascending order
    async function loadRange(startIdx, endIdx, onEachSettled, concurrency = 6) {
      const start = clamp(startIdx, 0, count - 1);
      const end = clamp(endIdx, 0, count - 1);
      let cursor = start;

      async function worker() {
        while (cursor <= end) {
          const idx = cursor++;
          await loadSingle(idx);
          if (onEachSettled) onEachSettled(idx);
        }
      }

      const workers = [];
      const workerCount = Math.min(concurrency, Math.max(1, end - start + 1));
      for (let i = 0; i < workerCount; i += 1) {
        workers.push(worker());
      }
      await Promise.all(workers);
    }

    function getNearestDecoded(targetIdx) {
      if (decoded[targetIdx]) return images[targetIdx];
      for (let offset = 1; offset < count; offset += 1) {
        const prev = targetIdx - offset;
        if (prev >= 0 && decoded[prev]) return images[prev];
        const next = targetIdx + offset;
        if (next < count && decoded[next]) return images[next];
      }
      return null;
    }

    return {
      count,
      mobile,
      decoded,
      loadSingle,
      loadRange,
      getNearestDecoded,
    };
  }

  /* ------------------------------------------------------------------------
     Canvas Renderer (DPR capped at 2, Landscape Cover / Portrait Contain)
     Returns CSS-pixel bounding box of the drawn image for callout anchoring.
     ------------------------------------------------------------------------ */
  function drawStageFrame(canvas, ctx, img) {
    if (!canvas || !ctx) return null;

    const stageW = canvas.clientWidth;
    const stageH = canvas.clientHeight;
    if (!stageW || !stageH) return null;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(stageW * dpr);
    const targetH = Math.round(stageH * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#07080A';
    ctx.fillRect(0, 0, stageW, stageH);

    if (!img || !img.naturalWidth || !img.naturalHeight) {
      return null;
    }

    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const isLandscape = stageW >= stageH;

    // Cover on landscape, contain vertically centered on portrait
    const scale = isLandscape
      ? Math.max(stageW / iw, stageH / ih)
      : Math.min(stageW / iw, stageH / ih);

    const drawW = iw * scale;
    const drawH = ih * scale;
    const drawX = (stageW - drawW) * 0.5;
    const drawY = (stageH - drawH) * 0.5;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    return { x: drawX, y: drawY, width: drawW, height: drawH };
  }

  /* ------------------------------------------------------------------------
     Film Grain Overlay (8Hz jitter on offscreen noise tile)
     ------------------------------------------------------------------------ */
  function initFilmGrain() {
    const grainEl = document.getElementById('film-grain');
    if (!grainEl || prefersReducedMotion) return;

    const tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    const gCtx = tile.getContext('2d');
    const imgData = gCtx.createImageData(128, 128);
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    gCtx.putImageData(imgData, 0, 0);
    grainEl.style.backgroundImage = `url(${tile.toDataURL('image/png')})`;

    window.setInterval(() => {
      const rx = ((Math.random() * 96) - 48) | 0;
      const ry = ((Math.random() * 96) - 48) | 0;
      grainEl.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    }, 125);
  }

  /* ------------------------------------------------------------------------
     Nav Hide / Show on Scroll Direction
     ------------------------------------------------------------------------ */
  function initNav() {
    const nav = document.getElementById('site-nav');
    if (!nav) return;

    let lastY = window.scrollY;
    window.addEventListener(
      'scroll',
      () => {
        const y = window.scrollY;
        if (y > 96 && y > lastY + 4) {
          nav.classList.add('is-hidden');
        } else if (y < lastY - 4 || y <= 96) {
          nav.classList.remove('is-hidden');
        }
        lastY = y;
      },
      { passive: true }
    );
  }

  /* ------------------------------------------------------------------------
     Line-by-Line Mask Reveals (IntersectionObserver)
     ------------------------------------------------------------------------ */
  function initLineReveals() {
    const nodes = document.querySelectorAll('.reveal-lines');
    if (!nodes.length) return;

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !entry.target.closest('.hero-chapter')) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );

    nodes.forEach((n) => {
      if (!n.closest('.hero-chapter')) {
        observer.observe(n);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Section 2 — Statement Word-by-Word Scroll Opacity
     ------------------------------------------------------------------------ */
  function initStatement() {
    const section = document.getElementById('statement');
    const heading = document.getElementById('statement-text');
    if (!section || !heading) return;

    const text = heading.textContent.trim();
    heading.setAttribute('aria-label', text);
    const words = text.split(/\s+/);
    heading.textContent = '';

    const wordSpans = words.map((word, idx) => {
      const span = document.createElement('span');
      span.className = 'statement-word';
      span.textContent = word;
      heading.appendChild(span);
      if (idx < words.length - 1) {
        heading.appendChild(document.createTextNode(' '));
      }
      return span;
    });

    if (prefersReducedMotion) {
      wordSpans.forEach((s) => {
        s.style.opacity = '1';
      });
      return () => {};
    }

    return function updateStatement() {
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      // Progress 0 when section top is at 80% vh, 1 when top reaches 10% vh
      const progress = clamp((vh * 0.8 - rect.top) / (vh * 0.7), 0, 1);
      const total = wordSpans.length;

      for (let i = 0; i < total; i += 1) {
        const start = i / total;
        const spanLen = 1 / total;
        const local = clamp((progress - start) / (spanLen * 1.4), 0, 1);
        wordSpans[i].style.opacity = (0.15 + local * 0.85).toFixed(3);
      }
    };
  }

  /* ------------------------------------------------------------------------
     Section 3 — Dismantle Callouts Builder & Sync
     ------------------------------------------------------------------------ */
  function initDismantleCallouts() {
    const container = document.getElementById('dismantle-callouts');
    const svg = document.getElementById('dismantle-lines');
    if (!container || !svg) return { update: () => {}, layout: () => {} };

    const items = CONFIG.dismantle.callouts.map((cfg) => {
      const dot = document.createElement('span');
      dot.className = 'callout-dot';
      dot.style.left = `${cfg.dot.x}%`;
      dot.style.top = `${cfg.dot.y}%`;

      const node = document.createElement('div');
      node.className = 'callout-node';
      node.style.left = `${cfg.box.x}%`;
      node.style.top = `${cfg.box.y}%`;
      node.innerHTML = `
        <div class="callout-card">
          <div class="mono-hud callout-label">${cfg.label}</div>
          <div class="callout-desc">${cfg.text}</div>
        </div>
      `;

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('class', 'callout-line');

      container.appendChild(dot);
      container.appendChild(node);
      svg.appendChild(line);

      return { cfg, dot, node, line };
    });

    function layout(imageBox) {
      if (!imageBox || prefersReducedMotion) return;
      container.style.left = `${imageBox.x}px`;
      container.style.top = `${imageBox.y}px`;
      container.style.width = `${imageBox.width}px`;
      container.style.height = `${imageBox.height}px`;

      items.forEach(({ cfg, line }) => {
        const x1 = (cfg.dot.x / 100) * imageBox.width;
        const y1 = (cfg.dot.y / 100) * imageBox.height;
        const x2 = (cfg.box.x / 100) * imageBox.width;
        const y2 = (cfg.box.y / 100) * imageBox.height;
        line.setAttribute('x1', x1.toFixed(1));
        line.setAttribute('y1', y1.toFixed(1));
        line.setAttribute('x2', x2.toFixed(1));
        line.setAttribute('y2', y2.toFixed(1));
      });
    }

    function update(progress) {
      items.forEach(({ cfg, dot, node, line }) => {
        const active = progress >= cfg.revealAt;
        dot.classList.toggle('is-visible', active);
        node.classList.toggle('is-visible', active);
        line.classList.toggle('is-visible', active);
      });
    }

    return { layout, update };
  }

  /* ------------------------------------------------------------------------
     Section 4 — Lineup Hover Accordion
     ------------------------------------------------------------------------ */
  function initLineup(onOpenConfigurator) {
    const track = document.getElementById('lineup-track');
    if (!track) return;

    let activeIndex = 0; // GT-E open by default
    const selectedSwatchByModel = {};
    let hoverTimer = null;

    const slides = [];
    const triggers = [];

    CONFIG.lineup.forEach((model, idx) => {
      selectedSwatchByModel[model.id] = 0;

      const article = document.createElement('article');
      article.className = `lineup-slide${idx === 0 ? ' is-open' : ''}`;
      article.dataset.modelId = model.id;
      article.dataset.cursor = idx === 0 ? 'CONFIGURE' : 'OPEN';

      // Trigger button handles opening/expanding & keyboard navigation
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'lineup-trigger';
      trigger.setAttribute('aria-expanded', idx === 0 ? 'true' : 'false');
      trigger.setAttribute('aria-label', `${model.num} NOCTIS ${model.name}`);
      trigger.dataset.cursor = idx === 0 ? 'CONFIGURE' : 'OPEN';
      trigger.innerHTML = `
        <div class="lineup-top">
          <div>
            <div class="mono-hud lineup-num">${model.num}</div>
            <h3 class="display-subtitle lineup-open-name">${model.name}</h3>
          </div>
        </div>
        <span class="mono-hud lineup-closed-name" aria-hidden="true">${model.name}</span>
      `;

      // Media layer
      const media = document.createElement('div');
      media.className = 'lineup-media';
      media.innerHTML = `
        <div class="lineup-floor" aria-hidden="true"></div>
        <img
          class="lineup-img"
          src="${model.image}"
          alt="${model.alt}"
          loading="lazy"
          decoding="async"
        />
      `;

      // Details layer below 72% line
      const details = document.createElement('div');
      details.className = 'lineup-details';

      const tagline = document.createElement('p');
      tagline.className = 'body-copy lineup-detail-line';
      tagline.textContent = model.tagline;

      const specs = document.createElement('div');
      specs.className = 'lineup-specs lineup-detail-line';
      specs.innerHTML = model.specs
        .map(
          (s) => `
          <div class="lineup-spec-item">
            <span class="mono-hud lineup-spec-k">${s.label}</span>
            <span class="mono-hud">${s.value}</span>
          </div>`
        )
        .join('');

      const actions = document.createElement('div');
      actions.className = 'lineup-actions lineup-detail-line';

      const swatchRow = document.createElement('div');
      swatchRow.className = 'swatch-row';
      swatchRow.setAttribute('role', 'group');
      swatchRow.setAttribute('aria-label', `${model.name} finishes`);

      model.swatches.forEach((sw, sIdx) => {
        const swBtn = document.createElement('button');
        swBtn.type = 'button';
        swBtn.className = `swatch-btn${sIdx === 0 ? ' is-active' : ''}`;
        swBtn.style.backgroundColor = sw.hex;
        swBtn.title = sw.name;
        swBtn.setAttribute('aria-label', `${sw.name} finish`);
        swBtn.setAttribute('aria-pressed', sIdx === 0 ? 'true' : 'false');
        swBtn.dataset.cursor = 'VIEW';
        swBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedSwatchByModel[model.id] = sIdx;
          swatchRow.querySelectorAll('.swatch-btn').forEach((b, bIdx) => {
            const active = bIdx === sIdx;
            b.classList.toggle('is-active', active);
            b.setAttribute('aria-pressed', active ? 'true' : 'false');
          });
        });
        swatchRow.appendChild(swBtn);
      });

      const configLink = document.createElement('button');
      configLink.type = 'button';
      configLink.className = 'text-link';
      configLink.textContent = 'Configure →';
      configLink.dataset.cursor = 'CONFIGURE';
      configLink.addEventListener('click', (e) => {
        e.stopPropagation();
        onOpenConfigurator(model.id, selectedSwatchByModel[model.id]);
      });

      actions.appendChild(swatchRow);
      actions.appendChild(configLink);

      details.appendChild(tagline);
      details.appendChild(specs);
      details.appendChild(actions);

      article.appendChild(media);
      article.appendChild(trigger);
      article.appendChild(details);
      track.appendChild(article);

      slides.push(article);
      triggers.push(trigger);

      // Hover accordion on desktop with 80ms debounce
      article.addEventListener('mouseenter', () => {
        if (isMobileViewport()) return;
        window.clearTimeout(hoverTimer);
        hoverTimer = window.setTimeout(() => {
          setActiveSlide(idx);
        }, CONFIG.lineupHoverDebounceMs);
      });

      // Click/Tap handler
      trigger.addEventListener('click', () => {
        if (activeIndex === idx) {
          if (!isMobileViewport()) {
            onOpenConfigurator(model.id, selectedSwatchByModel[model.id]);
          }
          return;
        }
        setActiveSlide(idx);
      });

      // Arrow-key navigation between slides
      trigger.addEventListener('keydown', (e) => {
        const nextKey = isMobileViewport() ? 'ArrowDown' : 'ArrowRight';
        const prevKey = isMobileViewport() ? 'ArrowUp' : 'ArrowLeft';
        if (e.key === nextKey) {
          e.preventDefault();
          const next = (idx + 1) % slides.length;
          setActiveSlide(next);
          triggers[next].focus();
        } else if (e.key === prevKey) {
          e.preventDefault();
          const prev = (idx - 1 + slides.length) % slides.length;
          setActiveSlide(prev);
          triggers[prev].focus();
        }
      });
    });

    track.addEventListener('mouseleave', () => {
      window.clearTimeout(hoverTimer);
    });

    function setActiveSlide(index) {
      if (index === activeIndex) return;
      activeIndex = index;
      slides.forEach((slide, i) => {
        const open = i === index;
        slide.classList.toggle('is-open', open);
        slide.dataset.cursor = open ? 'CONFIGURE' : 'OPEN';
        triggers[i].setAttribute('aria-expanded', open ? 'true' : 'false');
        triggers[i].dataset.cursor = open ? 'CONFIGURE' : 'OPEN';
      });
    }

    // Staggered rise-in reveal on scroll
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      track.classList.add('is-inview');
    } else {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              track.classList.add('is-inview');
              obs.unobserve(track);
            }
          });
        },
        { threshold: 0.12 }
      );
      obs.observe(track);
    }

    // Footer model quick-jump links open the matching slide
    document.querySelectorAll('[data-model-jump]').forEach((link) => {
      link.addEventListener('click', () => {
        const idx = CONFIG.lineup.findIndex((m) => m.id === link.dataset.modelJump);
        if (idx >= 0) setActiveSlide(idx);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Reservation / Configurator Drawer
     ------------------------------------------------------------------------ */
  function initReserveDrawer() {
    const drawer = document.getElementById('reserve-drawer');
    const backdrop = document.getElementById('drawer-backdrop');
    const closeBtn = document.getElementById('close-reserve');
    const openBtn = document.getElementById('open-reserve');
    const modelsGrid = document.getElementById('drawer-models');
    const swatchRow = document.getElementById('drawer-swatches');
    const finishNameEl = document.getElementById('drawer-finish-name');
    const summaryEl = document.getElementById('drawer-summary');
    const form = document.getElementById('reserve-form');
    const emailInput = document.getElementById('reserve-email');
    const statusEl = document.getElementById('drawer-status');

    if (!drawer || !modelsGrid || !swatchRow) return () => {};

    let selectedModel = CONFIG.lineup[0];
    let selectedSwatchIdx = 0;
    let lastFocused = null;

    function renderDrawerState() {
      modelsGrid.innerHTML = '';
      CONFIG.lineup.forEach((m) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `drawer-model-btn mono-hud${m.id === selectedModel.id ? ' is-active' : ''}`;
        btn.textContent = m.name;
        btn.dataset.cursor = 'VIEW';
        btn.addEventListener('click', () => {
          selectedModel = m;
          selectedSwatchIdx = 0;
          statusEl.textContent = '';
          renderDrawerState();
        });
        modelsGrid.appendChild(btn);
      });

      const currentSwatch = selectedModel.swatches[selectedSwatchIdx] || selectedModel.swatches[0];
      finishNameEl.textContent = currentSwatch.name;

      swatchRow.innerHTML = '';
      selectedModel.swatches.forEach((sw, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `swatch-btn${idx === selectedSwatchIdx ? ' is-active' : ''}`;
        btn.style.backgroundColor = sw.hex;
        btn.setAttribute('aria-label', sw.name);
        btn.dataset.cursor = 'VIEW';
        btn.addEventListener('click', () => {
          selectedSwatchIdx = idx;
          statusEl.textContent = '';
          renderDrawerState();
        });
        swatchRow.appendChild(btn);
      });

      const specLine = selectedModel.specs.map((s) => `${s.label} ${s.value}`).join(' · ');
      summaryEl.textContent = `NOCTIS ${selectedModel.name} · ${currentSwatch.name} · ${specLine}`;
    }

    function openDrawer(modelId = 'gt-e', swatchIdx = 0) {
      const found = CONFIG.lineup.find((m) => m.id === modelId);
      selectedModel = found || CONFIG.lineup[0];
      selectedSwatchIdx = clamp(swatchIdx, 0, selectedModel.swatches.length - 1);
      statusEl.textContent = '';
      lastFocused = document.activeElement;
      renderDrawerState();
      drawer.hidden = false;
      closeBtn.focus();
    }

    function closeDrawer() {
      drawer.hidden = true;
      if (lastFocused && typeof lastFocused.focus === 'function') {
        lastFocused.focus();
      }
    }

    if (openBtn) {
      openBtn.addEventListener('click', () => openDrawer('gt-e', 0));
    }
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    if (backdrop) backdrop.addEventListener('click', closeDrawer);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !drawer.hidden) {
        closeDrawer();
      }
    });

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = emailInput.value.trim();
        if (!email || !email.includes('@')) {
          statusEl.textContent = 'ENTER A VALID EMAIL ADDRESS.';
          emailInput.focus();
          return;
        }
        const code = `NOC-${selectedModel.name}-${Math.floor(1000 + Math.random() * 9000)}`;
        statusEl.textContent = `ALLOCATION REGISTERED · REFERENCE ${code}`;
        form.reset();
      });
    }

    return openDrawer;
  }

  /* ------------------------------------------------------------------------
     Desktop Custom Headlight Cursor
     ------------------------------------------------------------------------ */
  function initCustomCursor() {
    if (!isFinePointer || prefersReducedMotion) return null;

    const cursorEl = document.getElementById('cursor');
    const labelEl = document.getElementById('cursor-label');
    if (!cursorEl || !labelEl) return null;

    document.documentElement.classList.add('has-custom-cursor');

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let pressTimer = null;

    window.addEventListener(
      'mousemove',
      (e) => {
        targetX = e.clientX;
        targetY = e.clientY;
        cursorEl.classList.add('is-visible');

        const hit = e.target.closest('[data-cursor], a, button');
        if (hit) {
          let label = hit.dataset.cursor || 'VIEW';
          const slide = hit.closest('.lineup-slide');
          if (slide && !hit.classList.contains('swatch-btn') && !hit.classList.contains('text-link')) {
            label = slide.classList.contains('is-open') ? 'CONFIGURE' : 'OPEN';
          }
          cursorEl.classList.add('is-bar');
          labelEl.textContent = label;
        } else {
          cursorEl.classList.remove('is-bar');
          labelEl.textContent = '';
        }
      },
      { passive: true }
    );

    document.addEventListener('mouseleave', () => {
      cursorEl.classList.remove('is-visible');
    });

    window.addEventListener('mousedown', () => {
      cursorEl.classList.add('is-pressed');
      window.clearTimeout(pressTimer);
      pressTimer = window.setTimeout(() => {
        cursorEl.classList.remove('is-pressed');
      }, 120);
    });

    return function tickCursor() {
      currentX = lerp(currentX, targetX, CONFIG.cursorLerp);
      currentY = lerp(currentY, targetY, CONFIG.cursorLerp);
      cursorEl.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0)`;
    };
  }

  /* ------------------------------------------------------------------------
     Reduced Motion Static Frames Renderer
     ------------------------------------------------------------------------ */
  function renderReducedMotionFallback() {
    const mobile = isMobileViewport();
    const heroContainer = document.getElementById('hero-reduced');
    const dismantleContainer = document.getElementById('dismantle-reduced');

    const heroTexts = [
      { title: 'NOCTIS', sub: 'The city is asleep.' },
      { title: "It doesn't need the city's light.", sub: '' },
      { title: 'It brings its own.', sub: '' },
      { title: 'GT-E', sub: '0–100 KM/H 3.1S · 640 KM RANGE · DUAL MOTOR' },
    ];

    if (heroContainer) {
      CONFIG.hero.reducedMotionFrames.forEach((pct, i) => {
        const idx = Math.round(pct * (CONFIG.hero.frameCount - 1));
        const card = document.createElement('article');
        card.className = 'reduced-chapter-card';
        card.innerHTML = `
          <img class="reduced-chapter-img" src="${buildFrameUrl(CONFIG.hero, idx, mobile)}" alt="NOCTIS GT-E chapter ${i + 1}" />
          <div class="reduced-chapter-caption">
            <h2 class="display-subtitle">${heroTexts[i].title}</h2>
            ${heroTexts[i].sub ? `<p class="body-copy">${heroTexts[i].sub}</p>` : ''}
          </div>
        `;
        heroContainer.appendChild(card);
      });
    }

    if (dismantleContainer) {
      const labels = ['Assembled chassis profile', 'Dismantled architecture'];
      CONFIG.dismantle.reducedMotionFrames.forEach((pct, i) => {
        const idx = Math.round(pct * (CONFIG.dismantle.frameCount - 1));
        const card = document.createElement('article');
        card.className = 'reduced-chapter-card';
        card.innerHTML = `
          <img class="reduced-chapter-img" src="${buildFrameUrl(CONFIG.dismantle, idx, mobile)}" alt="${labels[i]}" />
          <div class="reduced-chapter-caption">
            <p class="mono-hud">${labels[i]}</p>
          </div>
        `;
        dismantleContainer.appendChild(card);
      });
    }
  }

  /* ------------------------------------------------------------------------
     Main Boot & Scrollytelling Orchestration
     ------------------------------------------------------------------------ */
  function boot() {
    initFilmGrain();
    initNav();
    initLineReveals();

    const updateStatement = initStatement();
    const openConfigurator = initReserveDrawer();
    initLineup(openConfigurator);
    const tickCursor = initCustomCursor();

    const preloader = document.getElementById('preloader');
    const preloaderLine = document.getElementById('preloader-line');
    const preloaderCount = document.getElementById('preloader-count');

    function dismissPreloader() {
      if (!preloader) return;
      if (preloaderLine) preloaderLine.style.transform = 'scaleX(1)';
      if (preloaderCount) preloaderCount.textContent = '100';
      preloader.classList.add('is-exiting');
      window.setTimeout(() => {
        preloader.classList.add('is-done');
        document.documentElement.classList.remove('is-preloading');
        window.setTimeout(() => {
          preloader.hidden = true;
        }, 700);
      }, 220);
    }

    if (prefersReducedMotion) {
      renderReducedMotionFallback();
      dismissPreloader();
      return;
    }

    document.documentElement.classList.add('is-preloading');

    const heroSection = document.getElementById('hero');
    const heroCanvas = document.getElementById('hero-canvas');
    const heroCtx = heroCanvas.getContext('2d', { alpha: false });
    const heroProgressBar = document.getElementById('hero-progress');
    const heroChapterNum = document.getElementById('hero-chapter-num');
    const heroSpeedEl = document.getElementById('hero-speed');
    const heroDistEl = document.getElementById('hero-distance');
    const heroChapterEls = Array.from(document.querySelectorAll('.hero-chapter'));

    const dismantleSection = document.getElementById('dismantle');
    const dismantleCanvas = document.getElementById('dismantle-canvas');
    const dismantleCtx = dismantleCanvas.getContext('2d', { alpha: false });
    const dismantleProgressBar = document.getElementById('dismantle-progress');
    const calloutsApi = initDismantleCallouts();

    let activeMobile = isMobileViewport();

    const heroState = {
      target: 0,
      current: 0,
      lastDrawn: -1,
      needsRedraw: true,
      store: null,
    };

    const dismantleState = {
      target: 0,
      current: 0,
      lastDrawn: -1,
      needsRedraw: true,
      store: null,
    };

    function createStores(mobile) {
      heroState.store = createSequenceStore(CONFIG.hero, mobile, (idx) => {
        if (Math.round(heroState.current) === idx || heroState.lastDrawn === -1) {
          heroState.needsRedraw = true;
        }
      });

      dismantleState.store = createSequenceStore(CONFIG.dismantle, mobile, (idx) => {
        if (Math.round(dismantleState.current) === idx || dismantleState.lastDrawn === -1) {
          dismantleState.needsRedraw = true;
        }
      });
    }

    createStores(activeMobile);

    // Preload hero frames 1–40 first, then reveal page & stream remainder in order
    const initialCount = Math.min(CONFIG.preloader.initialHeroFrames, CONFIG.hero.frameCount);
    let settledInitial = 0;

    heroState.store
      .loadRange(
        0,
        initialCount - 1,
        () => {
          settledInitial += 1;
          const pct = clamp(settledInitial / initialCount, 0, 1);
          if (preloaderLine) preloaderLine.style.transform = `scaleX(${pct.toFixed(3)})`;
          if (preloaderCount) preloaderCount.textContent = String(Math.round(pct * 100)).padStart(3, '0');
        },
        CONFIG.preloader.concurrency
      )
      .then(async () => {
        heroState.needsRedraw = true;
        dismissPreloader();

        // Stream remaining hero frames, then dismantle frames in order
        if (initialCount < CONFIG.hero.frameCount) {
          await heroState.store.loadRange(
            initialCount,
            CONFIG.hero.frameCount - 1,
            null,
            CONFIG.preloader.concurrency
          );
        }
        await dismantleState.store.loadRange(
          0,
          CONFIG.dismantle.frameCount - 1,
          null,
          CONFIG.preloader.concurrency
        );
      });

    // Resize listener: redraw & switch mobile/desktop sequence if crossing 768px
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const nowMobile = isMobileViewport();
        if (nowMobile !== activeMobile) {
          activeMobile = nowMobile;
          createStores(activeMobile);
          heroState.store
            .loadRange(0, CONFIG.hero.frameCount - 1, null, CONFIG.preloader.concurrency)
            .then(() => dismantleState.store.loadRange(0, CONFIG.dismantle.frameCount - 1, null, CONFIG.preloader.concurrency));
        }
        heroState.needsRedraw = true;
        dismantleState.needsRedraw = true;
      }, 100);
    });

    function computeProgress(section) {
      const rect = section.getBoundingClientRect();
      const scrollable = Math.max(1, section.offsetHeight - window.innerHeight);
      return clamp(-rect.top / scrollable, 0, 1);
    }

    function updateHeroUI(progress) {
      if (heroProgressBar) {
        heroProgressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
      }

      // Fade canvas to solid black over the last 5%
      if (progress >= CONFIG.hero.fadeOutStart) {
        const fade = clamp((1 - progress) / (1 - CONFIG.hero.fadeOutStart), 0, 1);
        heroCanvas.style.opacity = fade.toFixed(3);
      } else {
        heroCanvas.style.opacity = '1';
      }

      // Telemetry HUD
      if (heroSpeedEl) {
        const speed = Math.round(progress * CONFIG.hero.maxSpeedKmh);
        heroSpeedEl.textContent = String(speed).padStart(3, '0');
      }
      if (heroDistEl) {
        const dist = (progress * CONFIG.hero.maxDistanceKm).toFixed(1);
        heroDistEl.textContent = dist;
      }

      // Chapters driven by scroll progress
      let activeChapterIdx = -1;
      for (let i = 0; i < CONFIG.hero.chapters.length; i += 1) {
        const ch = CONFIG.hero.chapters[i];
        if (progress >= ch.start && progress <= ch.end) {
          activeChapterIdx = i;
          break;
        }
      }

      if (heroChapterNum) {
        let displayChap = 1;
        for (let i = 0; i < CONFIG.hero.chapters.length; i += 1) {
          if (progress >= CONFIG.hero.chapters[i].start) displayChap = i + 1;
        }
        heroChapterNum.textContent = String(displayChap).padStart(2, '0');
      }

      heroChapterEls.forEach((el, idx) => {
        const isActive = idx === activeChapterIdx;
        el.classList.toggle('is-active', isActive);
        el.querySelectorAll('.reveal-lines').forEach((r) => {
          r.classList.toggle('is-visible', isActive);
        });
      });
    }

    // Single requestAnimationFrame loop
    function tick() {
      const heroProgress = computeProgress(heroSection);
      const dismantleProgress = computeProgress(dismantleSection);

      heroState.target = Math.round(heroProgress * (CONFIG.hero.frameCount - 1));
      heroState.current += (heroState.target - heroState.current) * CONFIG.lerp;
      if (Math.abs(heroState.target - heroState.current) < 0.05) {
        heroState.current = heroState.target;
      }
      const heroFrame = Math.round(heroState.current);

      if (heroFrame !== heroState.lastDrawn || heroState.needsRedraw) {
        const img = heroState.store.getNearestDecoded(heroFrame);
        if (img) {
          drawStageFrame(heroCanvas, heroCtx, img);
          heroState.lastDrawn = heroFrame;
          heroState.needsRedraw = false;
        }
      }
      updateHeroUI(heroProgress);

      dismantleState.target = Math.round(dismantleProgress * (CONFIG.dismantle.frameCount - 1));
      dismantleState.current += (dismantleState.target - dismantleState.current) * CONFIG.lerp;
      if (Math.abs(dismantleState.target - dismantleState.current) < 0.05) {
        dismantleState.current = dismantleState.target;
      }
      const dismantleFrame = Math.round(dismantleState.current);

      if (dismantleFrame !== dismantleState.lastDrawn || dismantleState.needsRedraw) {
        const img = dismantleState.store.getNearestDecoded(dismantleFrame);
        if (img) {
          const imgBox = drawStageFrame(dismantleCanvas, dismantleCtx, img);
          calloutsApi.layout(imgBox);
          dismantleState.lastDrawn = dismantleFrame;
          dismantleState.needsRedraw = false;
        }
      }

      if (dismantleProgressBar) {
        dismantleProgressBar.style.transform = `scaleX(${dismantleProgress.toFixed(4)})`;
      }
      calloutsApi.update(dismantleProgress);

      if (updateStatement) updateStatement();
      if (tickCursor) tickCursor();

      window.requestAnimationFrame(tick);
    }

    window.requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
