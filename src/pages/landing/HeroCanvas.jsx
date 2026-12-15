import React, { useEffect, useRef } from 'react';

const TOTAL_FRAMES = 300;

// Format frame index to 3-digit string "001", "002", etc.
const getFramePath = (index) => {
  const padded = String(index + 1).padStart(3, '0');
  return `/animation/ezgif-frame-${padded}.jpg`;
};

export default function HeroCanvas({ onScrollProgress }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const framesRef = useRef([]);
  const loadedCountRef = useRef(0);
  const animFrameIdRef = useRef(null);
  const currentFrameRef = useRef(0);
  const mousePosRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });

  // 1. Preload frames in chunks without blocking UI thread
  useEffect(() => {
    let isCancelled = false;
    const frames = new Array(TOTAL_FRAMES);
    framesRef.current = frames;

    // Load initial 25 frames immediately for instant playback
    const INITIAL_BURST = 25;

    const loadSingleFrame = (index) => {
      return new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = getFramePath(index);
        img.onload = () => {
          if (!isCancelled) {
            frames[index] = img;
            loadedCountRef.current += 1;
          }
          resolve(img);
        };
        img.onerror = () => resolve(null);
      });
    };

    (async () => {
      // Fast load first batch
      const initialPromises = [];
      for (let i = 0; i < INITIAL_BURST; i++) {
        initialPromises.push(loadSingleFrame(i));
      }
      await Promise.all(initialPromises);

      // Remaining frames loaded smoothly in background
      const BATCH_SIZE = 8;
      for (let i = INITIAL_BURST; i < TOTAL_FRAMES; i += BATCH_SIZE) {
        if (isCancelled) break;
        const batch = [];
        for (let j = i; j < Math.min(i + BATCH_SIZE, TOTAL_FRAMES); j++) {
          batch.push(loadSingleFrame(j));
        }
        await Promise.all(batch);
        await new Promise((r) => setTimeout(r, 16));
      }
    })();

    return () => {
      isCancelled = true;
    };
  }, []);

  // 2. Mouse tracking with RAF throttle
  useEffect(() => {
    let rafId = null;
    const handleMouseMove = (e) => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        const { innerWidth, innerHeight } = window;
        mousePosRef.current.targetX = (e.clientX / innerWidth) * 2 - 1;
        mousePosRef.current.targetY = (e.clientY / innerHeight) * 2 - 1;
        rafId = null;
      });
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  // 3. Optimized autonomous animation loop & canvas rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });

    const resizeCanvas = () => {
      // Cap DPR to 1.5 for buttery 60fps canvas performance
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    let lastTime = performance.now();
    let scrollVelocity = 0;
    let lastScrollY = window.scrollY;

    const render = (now) => {
      const delta = Math.min((now - lastTime) / 1000, 0.1); // cap max delta to avoid frame skips
      lastTime = now;

      // Track scroll delta
      const currentScrollY = window.scrollY;
      const scrollDiff = Math.abs(currentScrollY - lastScrollY);
      scrollVelocity = scrollVelocity * 0.85 + scrollDiff * 0.15;
      lastScrollY = currentScrollY;

      // Smooth mouse interpolation (lerp)
      const mouse = mousePosRef.current;
      mouse.x += (mouse.targetX - mouse.x) * 0.08;
      mouse.y += (mouse.targetY - mouse.y) * 0.08;

      // Continuous progression at clean 24-28fps animation cadence
      const baseAdvance = delta * 24;
      const scrollBoost = Math.min(scrollVelocity * 0.3, 6);
      currentFrameRef.current = (currentFrameRef.current + baseAdvance + scrollBoost) % TOTAL_FRAMES;

      const frameIdx = Math.floor(currentFrameRef.current);

      // Find frame or nearest loaded frame
      let img = framesRef.current[frameIdx];
      if (!img) {
        for (let offset = 1; offset < 35; offset++) {
          const prev = (frameIdx - offset + TOTAL_FRAMES) % TOTAL_FRAMES;
          if (framesRef.current[prev]) {
            img = framesRef.current[prev];
            break;
          }
        }
      }

      if (img && img.naturalWidth) {
        const cw = canvas.width;
        const ch = canvas.height;
        const iw = img.naturalWidth;
        const ih = img.naturalHeight;

        // "Cover" aspect ratio calculation
        const canvasRatio = cw / ch;
        const imgRatio = iw / ih;
        let dw, dh, dx, dy;

        if (canvasRatio > imgRatio) {
          dw = cw;
          dh = cw / imgRatio;
          dx = 0;
          dy = (ch - dh) / 2;
        } else {
          dh = ch;
          dw = ch * imgRatio;
          dx = (cw - dw) / 2;
          dy = 0;
        }

        // Scroll zoom transition effect
        const heroScrollProgress = Math.min(Math.max(currentScrollY / (window.innerHeight * 0.8), 0), 1);
        if (onScrollProgress) {
          onScrollProgress(heroScrollProgress);
        }

        const zoomScale = 1.02 + heroScrollProgress * 0.1;
        const parallaxOffsetX = mouse.x * 18;
        const parallaxOffsetY = mouse.y * 14;

        ctx.save();
        ctx.clearRect(0, 0, cw, ch);

        // Center zoom & mouse parallax transform
        ctx.translate(cw / 2 + parallaxOffsetX, ch / 2 + parallaxOffsetY);
        ctx.scale(zoomScale, zoomScale);
        ctx.translate(-cw / 2, -ch / 2);

        ctx.drawImage(img, dx, dy, dw, dh);

        // Subtle dark vignette to enhance readability of typography
        const gradient = ctx.createRadialGradient(
          cw * 0.4,
          ch * 0.45,
          ch * 0.2,
          cw / 2,
          ch / 2,
          Math.max(cw, ch) * 0.8
        );
        gradient.addColorStop(0, 'rgba(5, 7, 10, 0.2)');
        gradient.addColorStop(0.5, 'rgba(5, 7, 10, 0.45)');
        gradient.addColorStop(1, `rgba(5, 7, 10, ${0.85 + heroScrollProgress * 0.15})`);

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, cw, ch);

        // Subtle bottom fade into next section
        const bottomFade = ctx.createLinearGradient(0, ch * 0.75, 0, ch);
        bottomFade.addColorStop(0, 'rgba(5, 7, 10, 0)');
        bottomFade.addColorStop(1, 'rgba(5, 7, 10, 0.98)');
        ctx.fillStyle = bottomFade;
        ctx.fillRect(0, ch * 0.75, cw, ch * 0.25);

        // Robust bottom-right corner overlay to hide Gemini watermark completely
        const cornerGrad = ctx.createRadialGradient(
          cw, ch, 0,
          cw, ch, ch * 0.32
        );
        cornerGrad.addColorStop(0, 'rgba(5, 7, 10, 1)');
        cornerGrad.addColorStop(0.4, 'rgba(5, 7, 10, 0.92)');
        cornerGrad.addColorStop(0.8, 'rgba(5, 7, 10, 0.5)');
        cornerGrad.addColorStop(1, 'rgba(5, 7, 10, 0)');
        ctx.fillStyle = cornerGrad;
        ctx.fillRect(cw * 0.65, ch * 0.65, cw * 0.35, ch * 0.35);

        ctx.restore();
      }

      animFrameIdRef.current = requestAnimationFrame(render);
    };

    animFrameIdRef.current = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
      }
    };
  }, [onScrollProgress]);

  return (
    <div ref={containerRef} className="hero-canvas-wrapper">
      <canvas ref={canvasRef} className="hero-canvas" />
    </div>
  );
}
