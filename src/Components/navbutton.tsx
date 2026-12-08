import { useEffect, useRef, useState } from "react";
import { FaBars, FaTimes } from "react-icons/fa";

const LINKS = ["Home", "About", "Events", "Sponsors", "FAQ", "Contact"];

export default function NavLinks() {
  const containerRef = useRef<HTMLDivElement>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [style, setStyle] = useState<{ left: number; width: number } | null>(
    null,
  );
  const [visible, setVisible] = useState(false);

  const handleEnter = (index: number) => {
    const link = linkRefs.current[index];
    const container = containerRef.current;
    if (!link || !container) return;

    const linkRect = link.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();

    setStyle({
      left: linkRect.left - containerRect.left,
      width: linkRect.width,
    });
    setVisible(true);
  };

  const handleLeave = () => {
    setVisible(false);
  };

  return (
    <div
      ref={containerRef}
      className="relative flex gap-[clamp(1.25rem,2.5vw,3rem)] p-5 text-text"
      onMouseLeave={handleLeave}>
      {LINKS.map((label, i) => (
        <a
          key={label}
          ref={(el) => {
            linkRefs.current[i] = el;
          }}
          href={`#${label.toLowerCase()}`}
          onMouseEnter={() => handleEnter(i)}
          className="relative py-1 text-text-h text-base transition-colors">
          {label}
        </a>
      ))}

      {/* sliding underline */}
      <div
        className="absolute bottom-4 h-[2px] bg-accent transition-all duration-300 ease-out origin-center"
        style={{
          left: style?.left ?? 0,
          width: style?.width ?? 0,
          transform: visible ? "scaleX(1)" : "scaleX(0)",
          opacity: visible ? 1 : 0,
        }}
      />
    </div>
  );
}

// Menu button + drop-down list of links for screens too narrow for NavLinks
// (below 1280px). Rendered inside the fixed navbar, so the panel hangs off its
// bottom edge. Hidden entirely on desktop.
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // close on a tap outside the menu, or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    // "contents": the button sits in the navbar's row, while the panel is
    // positioned against the navbar itself (not this wrapper)
    <div ref={wrapRef} className="contents xl:hidden">
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen(!open)}
        className="w-10 h-10 shrink-0 flex items-center justify-center rounded-lg border border-white/30 text-text-h cursor-pointer transition-colors hover:bg-white hover:text-bg">
        {open ? (
          <FaTimes className="w-4 h-4" />
        ) : (
          <FaBars className="w-4 h-4" />
        )}
      </button>

      {/* grid-rows 0fr -> 1fr slides the panel open to its natural height */}
      <div
        id="mobile-menu"
        inert={!open}
        className={`absolute top-full inset-x-0 grid transition-[grid-template-rows,opacity] duration-300 ease-out bg-bg border-white/10 ${
          open ? "grid-rows-[1fr] opacity-100 border-b" : "grid-rows-[0fr] opacity-0"
        }`}>
        <nav className="overflow-hidden">
          <div className="flex flex-col px-4 md:px-[6vw] xl:px-[15vw] py-2">
            {LINKS.map((label) => (
              <a
                key={label}
                href={`#${label.toLowerCase()}`}
                onClick={() => setOpen(false)}
                className="py-3 text-lg text-text-h border-b border-white/5 last:border-b-0 transition-colors hover:text-accent">
                {label}
              </a>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}