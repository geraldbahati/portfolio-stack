import {
  bioBgOpacity,
  bioCtaProgress,
  bioImageProgress,
  getBioCharOpacity,
  heroScale,
  pinProgress,
  remap,
  TIMELINE,
} from "./timeline";

export function canUseCssScrollTimeline() {
  return (
    typeof CSS !== "undefined" &&
    (CSS.supports("animation-timeline: scroll(root block)") ||
      CSS.supports("animation-timeline", "scroll()"))
  );
}

function fallbackRenderer(root: HTMLElement) {
  const heroScaleEl = root.querySelector<HTMLElement>("[data-hero-scale]");
  const bioImage = root.querySelector<HTMLElement>("[data-bio-image]");
  const bioBg = root.querySelector<HTMLElement>("[data-bio-bg]");
  const bioCta = root.querySelector<HTMLElement>("[data-bio-cta]");
  const total = Number.parseInt(
    root.querySelector("[data-bio-section]")?.getAttribute("data-total-chars") || "0",
    10,
  );
  const chars = Array.from(root.querySelectorAll<HTMLElement>("[data-char-index]"), (el) => ({
    el,
    index: Number.parseInt(el.dataset.charIndex || "0", 10),
    opacity: Number.NaN,
  }));

  let lastProgress = Number.NaN;
  let lastReduce = false;

  return (progress: number, reduce: boolean) => {
    if (progress === lastProgress && reduce === lastReduce) {
      return;
    }
    lastProgress = progress;
    lastReduce = reduce;

    const effective = reduce ? 1 : progress;
    const textProgress = reduce ? 1 : remap(progress, TIMELINE.text.start, TIMELINE.text.end);
    const imageProgress = reduce ? 1 : bioImageProgress(progress);

    if (heroScaleEl) {
      heroScaleEl.style.transform = `scale(${heroScale(effective)}) translateZ(0)`;
    }

    if (bioImage) {
      bioImage.style.transform = `translateY(${100 - imageProgress * 100}px) scale(${0.6 + imageProgress * 0.4}) translateZ(0)`;
      bioImage.style.opacity = String(Math.min(1, imageProgress / 0.2));
    }

    if (bioBg) {
      bioBg.style.opacity = String(bioBgOpacity(effective));
    }

    if (bioCta) {
      const ctaProgress = bioCtaProgress(textProgress);
      bioCta.style.opacity = String(ctaProgress);
      bioCta.style.transform = `translateY(${20 - ctaProgress * 20}px)`;
    }

    for (const char of chars) {
      const opacity = getBioCharOpacity(textProgress, char.index, total);
      if (opacity !== char.opacity) {
        char.opacity = opacity;
        char.el.style.opacity = String(opacity);
      }
    }
  };
}

export function initScrollFallback(root: HTMLElement) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches || canUseCssScrollTimeline()) {
    return;
  }

  const render = fallbackRenderer(root);
  let rafId = 0;
  let rootTop = 0;
  let pinDistance = 0;
  let measured = false;

  const update = () => {
    rafId = 0;
    if (!measured) {
      rootTop = window.scrollY + root.getBoundingClientRect().top;
      pinDistance = root.offsetHeight / 2;
      measured = true;
    }
    render(pinProgress(window.scrollY - rootTop, pinDistance), reducedMotion.matches);
  };
  const schedule = () => {
    if (rafId === 0) {
      rafId = requestAnimationFrame(update);
    }
  };

  new ResizeObserver(() => {
    measured = false;
    schedule();
  }).observe(root);

  new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) {
      window.addEventListener("scroll", schedule, { passive: true });
      schedule();
      return;
    }
    window.removeEventListener("scroll", schedule);
    cancelAnimationFrame(rafId);
    update();
  }).observe(root);

  reducedMotion.addEventListener("change", schedule);
}
