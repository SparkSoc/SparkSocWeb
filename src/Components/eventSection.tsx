import { useEffect, useRef, useState } from "react";
import Papa from "papaparse";
import { driveImage } from "../utils/drive";
import {
  FaChevronLeft,
  FaChevronRight,
  FaInstagram,
  FaMapMarkerAlt,
  FaRegCalendar,
  FaGoogle,
  FaApple,
} from "react-icons/fa";
import { PiMicrosoftOutlookLogoFill } from "react-icons/pi";

// Published-to-web CSV of your Events tab. Columns (row 1, exact, case-sensitive):
// date | title | starttime | endtime | imageUrl | location | link
// starttime/endtime are 24-hour decimal hours, e.g. 14.5 = 2:30pm
const SHEET_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQraEJ5hM1reN8NsvH6CzBxTZQlFHvANx_m5Wn0fWdsV3fLg-TExEW3fSxcHPiXcSftnOr-Q34sG-bk/pub?gid=1304207908&single=true&output=csv";

// Static category cards — edit text/images here. Put images in /public/events/
const CATEGORIES = [
  {
    title: "Academic",
    description:
      "Study sessions, exam prep and tutoring to help you get the most out of your degree.",
    image: "/Academic.png",
  },
  {
    title: "Professional",
    description:
      "Industry nights, site visits and networking with engineers and employers.",
    image: "/Professional.png",
  },
  {
    title: "Social",
    description:
      "BBQs, trivia nights and hangouts to meet your fellow engineering students.",
    image: "/Social.png",
  },
];


interface EventItem {
  date?: string;
  title: string;
  starttime?: string;
  endtime?: string;
  imageUrl: string;
  location: string;
  link?: string;
}

// Events are in Sydney; calendar apps convert from this if someone's elsewhere
const TIMEZONE = "Australia/Sydney";
// used for the calendar entry when an event has a start time but no end time
const DEFAULT_DURATION_MINS = 60;

// name of the event once it's in someone's calendar, e.g. "SparkSoc - BBQ"
const calendarTitle = (event: EventItem) => `SparkSoc - ${event.title}`;

// Sheet time -> minutes after midnight. 14.5 -> 870. Also accepts "14:30".
// Returns null if blank or unreadable (e.g. "TBC").
function parseTime(raw?: string): number | null {
  const value = raw?.trim();
  if (!value) return null;

  let totalMins: number;
  if (value.includes(":")) {
    const [h, m] = value.split(":").map(Number);
    totalMins = h * 60 + m;
  } else {
    totalMins = Math.round(Number(value) * 60);
  }
  return Number.isFinite(totalMins) ? totalMins : null;
}

// 24-hour decimal hours -> 12-hour clock: 14.5 -> "2:30pm", 9 -> "9am", 12.25 -> "12:15pm".
// Anything it can't read is shown exactly as typed.
function formatTime(raw?: string): string {
  const parsed = parseTime(raw);
  if (parsed === null) return raw?.trim() ?? "";

  const totalMins = ((parsed % 1440) + 1440) % 1440; // wrap 24 -> 0
  const h24 = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const suffix = h24 < 12 ? "am" : "pm";
  const h12 = h24 % 12 || 12;

  return mins
    ? `${h12}:${String(mins).padStart(2, "0")}${suffix}`
    : `${h12}${suffix}`;
}

// "2:30pm – 4pm", or just the start time if there's no end time
function formatTimeRange(start?: string, end?: string): string {
  const s = formatTime(start);
  const e = formatTime(end);
  return s && e ? `${s} – ${e}` : s;
}

// ---------- Add to calendar ----------

// Sheet date is day/month/year as shown in the sheet ("1/10/2026" = 1 Oct 2026).
// Also accepts "2026-10-01". Returns null if it can't be read.
function parseDate(raw?: string): { y: number; m: number; d: number } | null {
  const value = raw?.trim() ?? "";
  let y: number, m: number, d: number;

  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dmy = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (iso) {
    [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (dmy) {
    [d, m, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
    if (y < 100) y += 2000;
  } else {
    return null;
  }

  // reject things like 31/2/2026
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return { y, m, d };
}

const pad = (n: number) => String(n).padStart(2, "0");

// Date.UTC is only used as a calendar calculator here (it rolls 25:00 over to the
// next day etc.); the result is Sydney local time, tagged with TIMEZONE below.
function stamp(
  date: { y: number; m: number; d: number },
  mins: number,
  withTime: boolean,
) {
  const t = new Date(Date.UTC(date.y, date.m - 1, date.d, 0, mins));
  const day = `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}`;
  return withTime
    ? `${day}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00`
    : day;
}

interface CalendarTimes {
  allDay: boolean;
  start: string; // "20261001T143000" or "20261001" for all-day
  end: string;
  outlookStart: string; // "2026-10-01T04:30:00Z" (UTC) or "2026-10-01" for all-day
  outlookEnd: string;
}

// null -> no usable date, so the button is hidden
function getCalendarTimes(event: EventItem): CalendarTimes | null {
  const date = parseDate(event.date);
  if (!date) return null;

  const startMins = parseTime(event.starttime);
  if (startMins === null) {
    // no start time -> all-day event (end date is exclusive, so the next day)
    const start = stamp(date, 0, false);
    const end = stamp(date, 1440, false);
    return {
      allDay: true,
      start,
      end,
      outlookStart: isoDay(start),
      outlookEnd: isoDay(end),
    };
  }

  let endMins = parseTime(event.endtime) ?? startMins + DEFAULT_DURATION_MINS;
  if (endMins <= startMins) endMins += 1440; // e.g. 20 -> 1 runs past midnight

  return {
    allDay: false,
    start: stamp(date, startMins, true),
    end: stamp(date, endMins, true),
    outlookStart: sydneyToUtcIso(date, startMins),
    outlookEnd: sydneyToUtcIso(date, endMins),
  };
}

// "20261020" -> "2026-10-20"
const isoDay = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;

// Sydney wall-clock time -> UTC, e.g. 1 Oct 2026 2:30pm -> "2026-10-01T04:30:00Z".
// Outlook mishandles "+10:00"-style offsets for work/uni accounts, so it gets UTC.
// The browser's own timezone data handles daylight saving.
function sydneyToUtcIso(date: { y: number; m: number; d: number }, mins: number) {
  const wall = Date.UTC(date.y, date.m - 1, date.d, 0, mins);
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  });
  // how far Sydney's clock is ahead of UTC at a given instant (in ms)
  const offsetAt = (ms: number) => {
    const p = Object.fromEntries(
      fmt.formatToParts(ms).map((x) => [x.type, Number(x.value)]),
    );
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms;
  };
  // second pass corrects the guess if it landed on the other side of a DST switch
  let utc = wall - offsetAt(wall);
  utc = wall - offsetAt(utc);
  return new Date(utc).toISOString().replace(/\.\d+Z$/, "Z");
}

function googleCalendarUrl(event: EventItem, t: CalendarTimes) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: calendarTitle(event),
    dates: `${t.start}/${t.end}`,
    ctz: TIMEZONE,
  });
  if (event.location) params.set("location", event.location);
  if (event.link) params.set("details", event.link);
  return `https://calendar.google.com/calendar/render?${params}`;
}

// Outlook on the web, Microsoft 365 (work/uni accounts, e.g. the USyd student login)
function outlookCalendarUrl(event: EventItem, t: CalendarTimes) {
  const params: Record<string, string> = {
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: calendarTitle(event),
    startdt: t.outlookStart,
    enddt: t.outlookEnd,
    allday: String(t.allDay),
  };
  if (event.location) params.location = event.location;
  if (event.link) params.body = event.link;
  // encodeURIComponent (spaces as %20) — Outlook shows "+" literally in some fields
  const query = Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  return `https://outlook.office.com/calendar/deeplink/compose?${query}`;
}

// Sydney daylight-saving rules, so Apple/Outlook place the event at the right time
const SYDNEY_VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  `TZID:${TIMEZONE}`,
  "BEGIN:STANDARD",
  "DTSTART:19700405T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU",
  "TZOFFSETFROM:+1100",
  "TZOFFSETTO:+1000",
  "TZNAME:AEST",
  "END:STANDARD",
  "BEGIN:DAYLIGHT",
  "DTSTART:19701004T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU",
  "TZOFFSETFROM:+1000",
  "TZOFFSETTO:+1100",
  "TZNAME:AEDT",
  "END:DAYLIGHT",
  "END:VTIMEZONE",
];

// .ics text needs \ , ; and newlines escaped
const icsEscape = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");

// .ics lines must be at most 75 characters; longer ones continue on a line starting with a space
const icsFold = (line: string) => {
  const parts = [line.slice(0, 75)];
  for (let i = 75; i < line.length; i += 74) parts.push(" " + line.slice(i, i + 74));
  return parts.join("\r\n");
};

// .ics file (Apple Calendar, Outlook, and most other calendar apps) as a data: URL
function icsDataUrl(event: EventItem, t: CalendarTimes) {
  const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const when = t.allDay
    ? [`DTSTART;VALUE=DATE:${t.start}`, `DTEND;VALUE=DATE:${t.end}`]
    : [`DTSTART;TZID=${TIMEZONE}:${t.start}`, `DTEND;TZID=${TIMEZONE}:${t.end}`];

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SparkSoc//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(t.allDay ? [] : SYDNEY_VTIMEZONE),
    "BEGIN:VEVENT",
    `UID:${t.start}-${event.title.replace(/[^\w]+/g, "-")}@sparksoc`,
    `DTSTAMP:${now}`,
    ...when,
    `SUMMARY:${icsEscape(calendarTitle(event))}`,
    ...(event.location ? [`LOCATION:${icsEscape(event.location)}`] : []),
    ...(event.link
      ? [`URL:${event.link}`, `DESCRIPTION:${icsEscape(event.link)}`]
      : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return (
    "data:text/calendar;charset=utf-8," +
    encodeURIComponent(lines.map(icsFold).join("\r\n"))
  );
}

// shared look for the card's buttons
const CARD_BUTTON =
  "flex items-center justify-center gap-2 text-base sm:text-sm text-text-h border border-white/30 rounded-lg py-2 px-3 transition-colors duration-200 hover:bg-white hover:text-bg cursor-pointer whitespace-nowrap";

// One "Add to calendar" button that splits into Google / Apple / Outlook.
// The three segments always exist. Closed, they sit flush with invisible borders
// under the "Add to calendar" button. Open, that button fades out while the gaps
// open and the segments' own borders and corners fade in, so it "splits".
function CalendarButton({
  event,
  times,
}: {
  event: EventItem;
  times: CalendarTimes;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const firstOptionRef = useRef<HTMLAnchorElement>(null);

  // close again on a click/tap anywhere else, or Escape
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

  const newTab = { target: "_blank", rel: "noopener noreferrer" };
  const options = [
    {
      label: "Google",
      Icon: FaGoogle,
      link: { href: googleCalendarUrl(event, times), ...newTab },
    },
    {
      label: "Apple",
      Icon: FaApple,
      link: { href: icsDataUrl(event, times), download: `${calendarTitle(event)}.ics` },
    },
    {
      label: "Outlook",
      Icon: PiMicrosoftOutlookLogoFill,
      link: { href: outlookCalendarUrl(event, times), ...newTab },
    },
  ];

  return (
    // @container: labels show only when the card is wide enough for them
    <div ref={wrapRef} className="relative @container">
      <div
        className={`flex transition-[gap] duration-300 ease-out ${open ? "gap-2" : "gap-0"}`}>
        {options.map(({ label, Icon, link }, i) => {
          // closed: inner corners square and borders see-through (the overlay button
          // draws the single outline); open, they round off and fade in
          const closedCorners =
            i === 0
              ? "rounded-r-none"
              : i === options.length - 1
                ? "rounded-l-none"
                : "rounded-none";
          return (
            <a
              key={label}
              ref={i === 0 ? firstOptionRef : undefined}
              {...link}
              draggable={false}
              aria-label={`Add to ${label} Calendar`}
              title={`${label} Calendar`}
              tabIndex={open ? 0 : -1}
              aria-hidden={!open}
              onClick={() => setOpen(false)}
              className={`flex-1 min-w-0 flex items-center justify-center py-2 px-2 text-base sm:text-sm text-text-h border rounded-lg transition-all duration-300 ease-out hover:bg-white hover:text-bg ${
                open
                  ? "border-white/30"
                  : `border-transparent ${closedCorners} pointer-events-none`
              }`}>
              <span
                className={`flex items-center gap-1.5 whitespace-nowrap transition-opacity duration-200 ${
                  open ? "opacity-100 delay-150" : "opacity-0"
                }`}>
                <Icon className="w-4 h-4 shrink-0" />
                <span className="hidden @min-[280px]:inline">{label}</span>
              </span>
            </a>
          );
        })}
      </div>

      <button
        type="button"
        aria-expanded={open}
        tabIndex={open ? -1 : 0}
        onClick={(e) => {
          setOpen(true);
          // opened with the keyboard (detail 0) -> move focus to the first option
          if (e.detail === 0) requestAnimationFrame(() => firstOptionRef.current?.focus());
        }}
        className={`absolute inset-0 flex items-center justify-center gap-2 text-base sm:text-sm text-text-h border border-white/30 rounded-lg cursor-pointer whitespace-nowrap transition-all duration-200 hover:bg-white hover:text-bg ${
          open ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}>
        <FaRegCalendar className="w-4 h-4 shrink-0" />
        <span className="@min-[150px]:hidden">Calendar</span>
        <span className="hidden @min-[150px]:inline">Add to calendar</span>
      </button>
    </div>
  );
}

function CategoryCard({
  title,
  description,
  image,
}: (typeof CATEGORIES)[number]) {
  return (
    <div className="bg-bg-tertiary rounded-3xl border border-white/15 shadow-sm overflow-hidden text-left">
      <img
        src={image}
        alt={title}
        className="w-full h-44 object-cover border-b border-white/15"
      />
      <div className="p-6">
        <h3 className="text-xl text-text-h mb-2">{title}</h3>
        <p className="text-text text-base xl:text-sm max-xl:text-justify max-xl:hyphens-auto font-medium">{description}</p>
      </div>
    </div>
  );
}

function EventCard({ event }: { event: EventItem }) {
  const time = formatTimeRange(event.starttime, event.endtime);
  const calendar = getCalendarTimes(event);

  return (
    // 1 card at a time on phones, 2 on tablets, 3 (filling the full width) on desktop
    <div className="snap-start shrink-0 min-w-0 flex basis-full sm:basis-[calc((100%-1.5rem)/2)] xl:basis-[calc((100%-3rem)/3)]">
      <div className="flex-1 min-w-0 flex flex-col bg-bg-tertiary rounded-3xl border border-white/15 shadow-sm overflow-hidden text-left">
        <img
          src={driveImage(event.imageUrl)}
          alt={event.title}
          draggable={false}
          className="w-full h-44 object-cover"
        />
        <div className="flex flex-col flex-1 p-5">
          {(event.date || time) && (
            // desktop: calendar icon · date · bullet · time on one line.
            // below xl: the time wraps onto its own line (lined up under the
            // date) and the bullet is hidden
            <p className="flex flex-wrap items-center gap-x-2 text-accent text-base sm:text-sm mb-2">
              <FaRegCalendar className="shrink-0" />
              {event.date && (
                <span className="whitespace-nowrap">{event.date}</span>
              )}
              {event.date && time && (
                <span aria-hidden="true" className="max-xl:hidden">
                  •
                </span>
              )}
              {time && (
                <span
                  className={`whitespace-nowrap ${
                    event.date
                      ? "max-xl:basis-full max-xl:pl-[calc(1em+0.5rem)]"
                      : ""
                  }`}>
                  {time}
                </span>
              )}
            </p>
          )}
          <h3 className="text-2xl sm:text-xl text-text-h mb-2">{event.title}</h3>
          <p className="flex items-center gap-2 text-text text-base sm:text-sm">
            <FaMapMarkerAlt className="shrink-0" />
            {event.location}
          </p>

          {(event.link || calendar) && (
            <div className="mt-auto pt-5 flex flex-col gap-2">
              {event.link && (
                <a
                  href={event.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  draggable={false}
                  className={CARD_BUTTON}>
                  <FaInstagram className="w-4 h-4 shrink-0" />
                  View event
                </a>
              )}

              {calendar && <CalendarButton event={event} times={calendar} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EventsCarousel() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, startX: 0, startScroll: 0, moved: 0 });

  useEffect(() => {
    fetch(SHEET_URL)
      .then((res) => res.text())
      .then((csv) => {
        const { data } = Papa.parse<EventItem>(csv, {
          header: true,
          skipEmptyLines: true,
        });
        setEvents(data.filter((row) => row.title));
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, []);

  // distance of one card + gap, read from the DOM so it tracks the responsive width
  const getStep = () => {
    const track = trackRef.current;
    const first = track?.firstElementChild as HTMLElement | null;
    if (!track || !first) return 0;
    // the gap is smaller on phones, so read it rather than hard-coding it
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    // getBoundingClientRect keeps the fractional width; offsetWidth rounds it
    return first.getBoundingClientRect().width + gap;
  };

  const scroll = (dir: 1 | -1) => {
    trackRef.current?.scrollBy({ left: dir * getStep(), behavior: "smooth" });
  };

  // Touch swiping is native (overflow-x + scroll-snap). Mouse needs drag handling.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const track = trackRef.current!;
    drag.current = {
      active: true,
      startX: e.clientX,
      startScroll: track.scrollLeft,
      moved: 0,
    };
    // snap fights manual dragging, so switch it off until release
    track.style.scrollSnapType = "none";
    track.style.scrollBehavior = "auto";
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    const dx = e.clientX - drag.current.startX;
    drag.current.moved = Math.max(drag.current.moved, Math.abs(dx));
    trackRef.current!.scrollLeft = drag.current.startScroll - dx;
  };

  const endDrag = () => {
    if (!drag.current.active) return;
    drag.current.active = false;
    const track = trackRef.current!;
    track.style.scrollSnapType = "";
    track.style.scrollBehavior = "";
    const step = getStep();
    if (step) {
      track.scrollTo({
        left: Math.round(track.scrollLeft / step) * step,
        behavior: "smooth",
      });
    }
  };

  // don't fire the "View event" link if the mouse was dragged
  const onClickCapture = (e: React.MouseEvent) => {
    if (drag.current.moved > 5) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.moved = 0;
    }
  };

  if (loading) return <p className="text-text mt-6">Loading events…</p>;
  if (error || events.length === 0)
    return (
      <p className="text-text mt-6">
        No upcoming events right now — check back soon.
      </p>
    );

  return (
    <div className="relative">
      <div
        ref={trackRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onClickCapture={onClickCapture}
        // -mx-2 px-2 scroll-px-2: an 8px gutter inside the scroll box so sub-pixel
        // snap rounding lands in the gutter instead of clipping a card's border
        className="flex gap-6 overflow-x-auto snap-x snap-mandatory scroll-smooth py-2 -mx-2 px-2 scroll-px-2 cursor-grab active:cursor-grabbing select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {events.map((event, i) => (
          <EventCard key={`${event.title}-${i}`} event={event} />
        ))}
      </div>

      <div className="flex justify-end gap-3 mt-6">
        {[
          { dir: -1 as const, Icon: FaChevronLeft, label: "Previous events" },
          { dir: 1 as const, Icon: FaChevronRight, label: "Next events" },
        ].map(({ dir, Icon, label }) => (
          <button
            key={label}
            onClick={() => scroll(dir)}
            aria-label={label}
            className="w-10 h-10 rounded-full border border-white/15 flex items-center justify-center text-text-h hover:bg-bg-tertiary active:scale-105 transition-colors cursor-pointer">
            <Icon className="w-4 h-4" />
          </button>
        ))}
      </div>
    </div>
  );
}

export default function EventsSection() {
  return (
    <div className="w-full">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {CATEGORIES.map((c) => (
          <CategoryCard key={c.title} {...c} />
        ))}
      </div>

      <div className="w-full border-b-1 mt-10">
        <div className="text-text text-2xl text-left">Upcoming Events</div>
      </div>
      <div className="mt-6">
        <EventsCarousel />
      </div>
    </div>
  );
}