import { useEffect, useRef, useState } from "react";
import NavLinks, { MobileMenu } from "./Components/navbutton";
import gridSvg from "./assets/grid.svg";
import componentsSvg from "./assets/components.svg";
import TeamSection from "./Components/teamSection";
import SponsorsSection, { ProspectusButton } from "./Components/sponsorsSection";
import Footer from "./Components/footer";
import EventsSection from "./Components/eventSection";
import SocialSection from "./Components/socialSection";
import FaqSection from "./Components/faqSection";

// grid.svg / components.svg share the same 1600x900 viewBox (16x9 cells @ 100px).
// Fixed to the sheet's real pixel dimensions so cells stay true size, and
// repeated in both directions across ONE continuous element spanning the
// whole page's content height — not per-section — so there's no seam and no
// restart point.
const tiledLayerStyle = {
  backgroundSize: "1600px 900px",
  backgroundRepeat: "repeat",
  backgroundPosition: "top left",
} as const;

// radius of the circle around the cursor where the components show through
const SPOTLIGHT_RADIUS = 180;
const SPOTLIGHT_OPACITY = "0.15";
// size of one tile of the components pattern (matches tiledLayerStyle)
const TILE_W = 1600;
const TILE_H = 900;
// always-positive remainder, for cursor positions left of / above the page origin
const mod = (n: number, m: number) => ((n % m) + m) % m;

// Phones and tablets have no cursor to follow, so instead a few highlights
// drift around the screen on their own, fading in and out like a slow wave.
// Decided by whether there's a mouse/trackpad, not by screen size: a
// touchscreen laptop still has a trackpad, so it keeps the cursor spotlight.
function startsInWaveMode() {
  if (typeof window === "undefined") return false;
  const mq = (q: string) => window.matchMedia(q).matches;
  // no input on the device can hover (no mouse/trackpad at all)
  if (!mq("(any-hover: hover)")) return true;
  // touch-first phone that also has a stylus/odd pointer: still a phone
  return mq("(hover: none)") && Math.max(screen.width, screen.height) < 1024;
}
const WAVE_COUNT = 3; // how many drifting highlights on touch screens
const WAVE_FPS = 30; // the motion is slow, so 30fps looks smooth and saves battery

// A random, smooth path for one highlight: two overlapping sine waves per
// axis (so it never repeats a simple loop) plus a slow fade in and out.
function randomWavePath() {
  const r = (min: number, max: number) => min + Math.random() * (max - min);
  return {
    ax: r(0.25, 0.35), bx: r(0.08, 0.15), fx1: r(0.12, 0.22), fx2: r(0.25, 0.4),
    ay: r(0.25, 0.35), by: r(0.08, 0.15), fy1: r(0.1, 0.2), fy2: r(0.22, 0.38),
    fo: r(0.35, 0.6), // fade speed
    px1: r(0, 6.28), px2: r(0, 6.28), py1: r(0, 6.28), py2: r(0, 6.28), po: r(0, 6.28),
  };
}

function App() {
  // one wrapper spans hero -> contact; the spotlight is positioned relative to
  // ITS top, so it stays correct across scroll and section boundaries.
  const contentRef = useRef<HTMLDivElement>(null);
  // spotlight 0 follows the cursor on desktop; on touch screens all of them drift
  const spotlightRefs = useRef<(HTMLDivElement | null)[]>([]);
  const patternRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pointer = useRef<{ x: number; y: number } | null>(null); // viewport coords
  const frame = useRef(0);
  // true = drifting highlights (no mouse); false = follow the cursor
  const [waveMode, setWaveMode] = useState(startsInWaveMode);

  // Performance: the spotlight is a small 360px circle that moves with a
  // transform, rather than a mask over a page-sized layer. Moving that mask made
  // the browser repaint the whole page on every mouse move, which is what lagged
  // on slower laptops. Inside the circle, the pattern is one tile plus a margin,
  // shifted back by a transform so it stays lined up with the page. Transforms
  // only, so nothing is repainted.
  // (x, y) is the circle's centre relative to the content wrapper.
  const moveSpotlight = (i: number, x: number, y: number, opacity: string) => {
    const el = spotlightRefs.current[i];
    const pattern = patternRefs.current[i];
    if (!el || !pattern) return;
    const left = x - SPOTLIGHT_RADIUS;
    const top = y - SPOTLIGHT_RADIUS;
    el.style.opacity = opacity;
    el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    pattern.style.transform = `translate3d(${-mod(left, TILE_W)}px, ${-mod(top, TILE_H)}px, 0)`;
  };

  // desktop: put spotlight 0 under the cursor, at most once per frame
  const placeSpotlight = () => {
    frame.current = 0;
    const wrap = contentRef.current;
    if (!wrap) return;
    if (!pointer.current) {
      const el = spotlightRefs.current[0];
      if (el) el.style.opacity = "0";
      return;
    }
    const rect = wrap.getBoundingClientRect();
    moveSpotlight(
      0,
      pointer.current.x - rect.left,
      pointer.current.y - rect.top,
      SPOTLIGHT_OPACITY,
    );
  };

  const scheduleSpotlight = () => {
    if (!frame.current) frame.current = requestAnimationFrame(placeSpotlight);
  };

  // Pointer events say what moved: a real mouse/trackpad/pen, or a finger.
  // Fingers are ignored, so a tap never leaves a spotlight stuck on screen.
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    // a mouse turned up (e.g. plugged into a tablet): switch to following it
    if (waveMode) setWaveMode(false);
    pointer.current = { x: e.clientX, y: e.clientY };
    scheduleSpotlight();
  };

  // no mouse: drift the highlights around the visible part of the page
  useEffect(() => {
    if (!waveMode) return;
    const paths = Array.from({ length: WAVE_COUNT }, randomWavePath);
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const peak = Number(SPOTLIGHT_OPACITY);

    const draw = (t: number) => {
      const wrap = contentRef.current;
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      const w = window.innerWidth;
      const h = window.innerHeight;
      paths.forEach((p, i) => {
        // position in the viewport, then converted to wrapper coordinates
        const x = w * (0.5 + p.ax * Math.sin(p.fx1 * t + p.px1) + p.bx * Math.sin(p.fx2 * t + p.px2));
        const y = h * (0.5 + p.ay * Math.sin(p.fy1 * t + p.py1) + p.by * Math.sin(p.fy2 * t + p.py2));
        const glow = 0.5 + 0.5 * Math.sin(p.fo * t + p.po); // 0..1
        moveSpotlight(i, x - rect.left, y - rect.top, (peak * glow).toFixed(3));
      });
    };

    // people who've asked their phone for less motion get still highlights,
    // kept on screen as they scroll
    if (reduceMotion) {
      const still = () => draw(4);
      still();
      window.addEventListener("scroll", still, { passive: true });
      return () => window.removeEventListener("scroll", still);
    }

    let raf = 0;
    let last = 0;
    const start = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / WAVE_FPS - 2) return;
      last = now;
      draw((now - start) / 1000);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [waveMode]);

  const onPointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    pointer.current = null;
    scheduleSpotlight();
  };

  // keep the spotlight under the cursor while the page scrolls beneath it
  useEffect(() => {
    const onScroll = () => {
      if (pointer.current) scheduleSpotlight();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  return (
    <div className="flex w-full">
      <div className="flex-1 min-w-0">
        {/* Responsive: below 1280px (xl) the centred links don't fit, so they
            become a menu button; logo, padding and "Join Us" shrink on phones.
            From xl up everything is exactly the desktop layout. */}
        <div
          id="navbar"
          className="w-full fixed top-0 left-0 z-10 flex justify-between items-center px-4 md:px-[6vw] xl:px-[15vw] backdrop-blur-2xl py-3 border-b border-white/10"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_160%_at_50%_50%,rgba(250,204,21,0.08),transparent_75%)]"
          />
          <div className="flex flex-row">
            <div className="flex flex-row justify-center">
              <img
                className="h-10 sm:h-13"
                src="\Logo-CircleOutlined-Yellow.png"
              ></img>
            </div>
          </div>
          <div className="hidden xl:block absolute left-1/2 -translate-x-1/2">
            <NavLinks></NavLinks>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="https://clubs.usu.edu.au/SparkSoc/club_signup"
              target="_blank"
              className="cursor-pointer relative flex gap-12 text-base px-5 pb-1.5 pt-1 sm:text-lg sm:px-9 sm:pb-2 sm:pt-1.5 text-text-h border-1 duration-200 border-white/30 rounded-lg transition-colors hover:bg-white hover:text-bg"
            >
              Join Us
            </a>
            <MobileMenu />
          </div>
        </div>

        {/* one continuous relative wrapper for hero -> contact, height = sum
            of its children, so the absolute layers below span the whole thing */}
        <div
          ref={contentRef}
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
          className="relative w-full bg-bg"
        >
          {/* accent glow, only near the very top */}
          <div
            className="pointer-events-none absolute top-0 inset-x-0 h-[420px]"
            style={{
              background:
                "radial-gradient(ellipse 1600px 500px at 50% -30%, var(--color-accent, theme(colors.accent)) 0%, transparent 70%)",
              opacity: 0.2,
            }}
          />

          {/* always-visible grid, one continuous layer for the whole page */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: `url(${gridSvg})`,
              ...tiledLayerStyle,
              opacity: 0.05,
            }}
          />

          {/* components, revealed only near the cursor. overflow-clip stops the
              circle widening the page when the cursor is near the right edge. */}
          <div className="pointer-events-none absolute inset-0 overflow-clip">
            {/* one spotlight with a mouse (follows the cursor); WAVE_COUNT
                without one (drift on their own) */}
            {Array.from({ length: waveMode ? WAVE_COUNT : 1 }, (_, i) => (
              <div
                key={i}
                ref={(el) => {
                  spotlightRefs.current[i] = el;
                }}
                className="absolute top-0 left-0 overflow-hidden will-change-transform"
                style={{
                  width: SPOTLIGHT_RADIUS * 2,
                  height: SPOTLIGHT_RADIUS * 2,
                  opacity: 0,
                  WebkitMaskImage: `radial-gradient(circle ${SPOTLIGHT_RADIUS}px at center, black 0%, transparent 100%)`,
                  maskImage: `radial-gradient(circle ${SPOTLIGHT_RADIUS}px at center, black 0%, transparent 100%)`,
                }}
              >
                <div
                  ref={(el) => {
                    patternRefs.current[i] = el;
                  }}
                  className="absolute top-0 left-0 will-change-transform"
                  style={{
                    width: TILE_W + SPOTLIGHT_RADIUS * 2,
                    height: TILE_H + SPOTLIGHT_RADIUS * 2,
                    backgroundImage: `url(${componentsSvg})`,
                    ...tiledLayerStyle,
                  }}
                />
              </div>
            ))}
          </div>

          {/* HERO */}
          <div
            id="home"
            className="relative w-full h-[100svh] xl:h-[100vh] flex items-center justify-center text-center px-4"
          >
            <div className="relative max-w-3xl">
              <p className="text-base xl:text-sm font-semibold text-text tracking-wide uppercase mb-10">
                The University of Sydney Electrical Engineering Society
              </p>
              <div className="text-[4rem] xl:text-[5.5vw] font-weight-900 text-text-h mb-6 mt-8 sm:mt-14">
                SparkSoc
              </div>
              <div className="grid grid-cols-2 gap-3 w-full max-w-md mx-auto xl:flex xl:max-w-none xl:mx-0 xl:items-center xl:justify-center xl:gap-4 mt-12 sm:mt-20">
                <a
                  href="#about"
                  className="last:col-span-2 text-[1.125rem] xl:text-[1.2vw] px-4 xl:px-6 py-3.5 xl:py-3 rounded-lg border border-white/10 bg-bg text-text-h font-semibold hover:bg-code-bg hover:-translate-y-0.5 transition-transform"
                >
                  About
                </a>
                <a
                  href="#events"
                  className="last:col-span-2 text-[1.125rem] xl:text-[1.2vw] px-4 xl:px-6 py-3.5 xl:py-3 rounded-lg border border-white/10 bg-bg text-text-h font-semibold hover:bg-code-bg hover:-translate-y-0.5 transition-transform"
                >
                  Events
                </a>
                <a
                  href="#sponsors"
                  className="last:col-span-2 text-[1.125rem] xl:text-[1.2vw] px-4 xl:px-6 py-3.5 xl:py-3 rounded-lg border border-white/10 bg-bg text-text-h font-semibold hover:bg-code-bg hover:-translate-y-0.5 transition-all"
                >
                  Sponsors
                </a>
                <a
                  href="#faq"
                  className="last:col-span-2 text-[1.125rem] xl:text-[1.2vw] px-4 xl:px-6 py-3.5 xl:py-3 rounded-lg border border-white/10 bg-bg text-text-h font-semibold hover:bg-code-bg hover:-translate-y-0.5 transition-transform"
                >
                  FAQ
                </a>
                <a
                  href="#contact"
                  className="last:col-span-2 text-[1.125rem] xl:text-[1.2vw] px-4 xl:px-6 py-3.5 xl:py-3 rounded-lg border border-white/10 bg-bg text-text-h font-semibold hover:bg-code-bg hover:-translate-y-0.5 transition-transform"
                >
                  Contact
                </a>
              </div>
            </div>
          </div>

          {/* ABOUT */}
          <div
            id="about"
            className="relative w-full flex items-center justify-center text-center px-4 scroll-mt-16"
          >
            <div className="relative bg-bg-secondary w-full mx-0 md:mx-[6vw] xl:mx-[15vw] border-1 border-white/10 rounded-3xl sm:rounded-4xl p-5 sm:p-8 md:p-10 xl:p-15">
              <div className="text-text-h text-4xl">About Us</div>
              <div className="text-xl xl:text-lg text-text-h text-left max-xl:text-justify max-xl:hyphens-auto font-normal mt-6">
                Founded in 2005, the University of Sydney Electrical Engineering
                Society (SparkSoc) is a not-for-profit student organisation. We
                hold social events, support students academically and connect
                students with employers. We have a strong history and reputation
                within the broader engineering community, and we are proud to be
                a part of the University of Sydney.
              </div>
              <div className="w-full border-b-1 mt-10">
                <div className="text-text text-2xl text-left">
                  2026 Executive Team
                </div>
              </div>
              <TeamSection></TeamSection>

              <div className="w-full border-b-1 mt-10">
                <div className="text-text text-2xl text-left">Our Mission</div>
              </div>
              <div className="text-xl xl:text-lg text-text-h text-left max-xl:text-justify max-xl:hyphens-auto font-normal mt-2">
                To foster a vibrant and inclusive community for Electrical Engineering students at the University of Sydney, providing opportunities for personal growth, professional development, and meaningful connections within the field.
              </div>
              <div className="w-full border-b-1 mt-10">
                <div className="text-text text-2xl text-left">Our Members</div>
              </div>
              <SocialSection></SocialSection>
            </div>
          </div>
          <div className="h-24 sm:h-32 xl:h-50"></div>

          {/* EVENTS */}
          <div
            id="events"
            className="relative w-full flex items-center justify-center text-center px-4 scroll-mt-16"
          >
            <div className="relative min-w-0 bg-bg-secondary w-full mx-0 md:mx-[6vw] xl:mx-[15vw] border-1 border-white/10 rounded-3xl sm:rounded-4xl p-5 sm:p-8 md:p-10 xl:p-15">
              <div className="text-text-h text-4xl mb-8 sm:mb-10">Events</div>
              <EventsSection></EventsSection>
            </div>
          </div>

          <div className="h-24 sm:h-32 xl:h-50"></div>

          {/* SPONSORS */}
          <div
            id="sponsors"
            className="relative w-full flex items-center justify-center text-center px-4 scroll-mt-16"
          >
            <div className="relative bg-bg-secondary w-full mx-0 md:mx-[6vw] xl:mx-[15vw] border-1 border-white/10 rounded-3xl sm:rounded-4xl p-5 sm:p-8 md:p-10 xl:p-15">
              <div className="text-text-h text-4xl">Sponsors</div>
              <SponsorsSection></SponsorsSection>
              <div className="w-full border-b-1 mt-10">
                <div className="text-text text-2xl text-left">
                  Our sponsorship methodology
                </div>
              </div>
              <div className="text-xl xl:text-lg text-text-h text-left max-xl:text-justify max-xl:hyphens-auto font-normal mt-2">
                We act as a medium between sponsors and students, providing a platform for our industry partners to invest in the next generation of engineers, whilst exposing our members to the best opportunities in the field and delivering further value to their university experience.
              </div>
              <div className="w-full flex flex-col xl:flex-row gap-4 xl:gap-6 justify-center mt-8 xl:mt-0">
              {/* opens the PDF linked under "prospectuslink" in the Sponsors sheet */}
              <ProspectusButton className="flex items-center justify-center gap-2 w-full xl:mt-10 text-2xl text-text-h border border-white/30 rounded-lg py-3 transition-colors duration-200 hover:bg-white hover:text-bg">
                View Prospectus
              </ProspectusButton>
              {/* opens the visitor's email app with a new message to us; the
                  subject is pre-filled (delete "?subject=..." to leave it blank) */}
              <a
                href="mailto:sponsorship@sparksoc.com?subject=Sponsorship%20enquiry"
                className="flex items-center justify-center gap-2 w-full xl:mt-10 text-2xl text-text-h border border-white/30 rounded-lg py-3 transition-colors duration-200 hover:bg-white hover:text-bg"
              >
                Sponsor Us
              </a>
              </div>
            </div>
          </div>

          <div className="h-24 sm:h-32 xl:h-50"></div>

          {/* FAQ */}
          <div
            id="faq"
            className="relative w-full flex items-center justify-center text-center px-4 scroll-mt-16"
          >
            <div className="relative min-w-0 bg-bg-secondary w-full mx-0 md:mx-[6vw] xl:mx-[15vw] border-1 border-white/10 rounded-3xl sm:rounded-4xl p-5 sm:p-8 md:p-10 xl:p-15">
              <div className="text-text-h text-4xl">
                Frequently Asked Questions
              </div>
              <FaqSection></FaqSection>
            </div>
          </div>

          <div className="h-24 sm:h-32 xl:h-50"></div>
        </div>
        <div id="contact">
          <Footer></Footer>
        </div>
      </div>
    </div>
  );
}

export default App;