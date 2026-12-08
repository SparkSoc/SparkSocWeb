import { useEffect, useState, type ReactNode } from "react";
import Papa from "papaparse";

// Published-to-web CSV of your Sponsors tab. Columns (row 1):
// name | logoUrl | tier | url | prospectuslink
// prospectuslink: the cell under the header (only the first filled-in cell in
// that column is used). Either:
//   /SparkSoc-Prospectus.pdf  -> a PDF in the site's public/ folder; opens in
//                                 the browser's own PDF viewer (recommended)
//   a Google Drive link        -> opens in Drive's viewer (Drive can't hand the
//                                 file to the browser's viewer, only download it)
const SHEET_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQraEJ5hM1reN8NsvH6CzBxTZQlFHvANx_m5Wn0fWdsV3fLg-TExEW3fSxcHPiXcSftnOr-Q34sG-bk/pub?gid=2085222177&single=true&output=csv";

type SheetRow = Record<string, string | undefined>;

// The sponsor grid and the prospectus button both read this sheet; this makes
// them share one download instead of fetching it twice.
let sheetPromise: Promise<SheetRow[]> | null = null;

function loadSponsorSheet(): Promise<SheetRow[]> {
  if (!sheetPromise) {
    sheetPromise = fetch(SHEET_URL)
      .then((res) => {
        if (!res.ok) throw new Error(res.statusText);
        return res.text();
      })
      .then(
        (csv) =>
          Papa.parse<SheetRow>(csv, {
            header: true,
            skipEmptyLines: true,
            transformHeader: (h) => h.trim(),
          }).data,
      );
    // if the download fails, let the next attempt try again
    sheetPromise.catch(() => {
      sheetPromise = null;
    });
  }
  return sheetPromise;
}

// Any Google Drive file link (…/view?usp=sharing, …/edit, open?id=…) -> Drive's
// PDF viewer. Links that aren't Drive links are used as they are.
function drivePdfUrl(url: string): string {
  const id =
    url.match(/\/file\/d\/([^/?#]+)/)?.[1] ?? url.match(/[?&]id=([^&#]+)/)?.[1];
  return id ? `https://drive.google.com/file/d/${id}/view` : url;
}

// "View Prospectus" button: opens the PDF from the sheet's prospectuslink
// column in a new tab (same browser window). Greyed out until the link has
// loaded (or if it's missing).
export function ProspectusButton({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    loadSponsorSheet()
      .then((rows) => {
        for (const row of rows) {
          // header match ignores capitals, so "prospectusLink" works too
          const key = Object.keys(row).find(
            (k) => k.toLowerCase() === "prospectuslink",
          );
          const link = key ? row[key]?.trim() : "";
          if (link) {
            setHref(drivePdfUrl(link));
            return;
          }
        }
      })
      .catch(() => {}); // stays greyed out
  }, []);

  return (
    <a
      href={href ?? undefined}
      target="_blank"
      rel="noopener noreferrer"
      aria-disabled={!href}
      className={`${className} ${href ? "" : "opacity-50 pointer-events-none"}`}>
      {children}
    </a>
  );
}

interface Sponsor {
  name: string;
  logoUrl: string;
  tier: string;
}

const TIER_ORDER = ["Platinum", "Gold", "Silver"];

interface Sponsor {
  name: string;
  logoUrl: string;
  tier: string;
  url?: string;
}

function SponsorCard({ sponsor }: { sponsor: Sponsor }) {
  const card = (
    <div className="bg-white rounded-3xl border border-white/15 shadow-sm overflow-hidden transition-transform duration-200 hover:-translate-y-1 h-40 flex items-center justify-center p-6">
      <img
        src={sponsor.logoUrl}
        alt={sponsor.name}
        className="max-w-full max-h-full object-contain"
      />
    </div>
  );

  if (!sponsor.url) return card;

  return (
    <a
      href={sponsor.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={sponsor.name}
      className="block">
      {card}
    </a>
  );
}
function TierGroup({ tier, sponsors }: { tier: string; sponsors: Sponsor[] }) {
  if (sponsors.length === 0) return null;

  return (
    <div className="mb-14">
      <p className="text-xl text-text-h font-bold tracking-widest text-text uppercase mb-10 sm:mb-20">
        {tier} Sponsors
      </p>
      {/* flex-wrap + justify-center: a leftover card on the last row is centred */}
      <div className="flex flex-wrap justify-center mt-6 sm:mt-10 gap-6">
        {sponsors.map((sponsor) => (
          // full width on mobile, half (minus half the 1.5rem gap) from sm up
          <div
            key={sponsor.name}
            className="w-full sm:w-[calc((100%-1.5rem)/2)]">
            <SponsorCard sponsor={sponsor} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SponsorsSection() {
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    loadSponsorSheet()
      .then((rows) => {
        setSponsors(
          rows
            .filter((row) => row.name)
            .map((row) => ({
              name: row.name ?? "",
              logoUrl: row.logoUrl ?? "",
              tier: row.tier ?? "",
              url: row.url || undefined,
            })),
        );
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return <p className="text-text mt-10">Loading sponsors…</p>;
  }

  if (error || sponsors.length === 0) {
    return (
      <p className="text-text mt-10">
        Sponsor info unavailable right now — check back soon.
      </p>
    );
  }

  return (
    <div className="mt-10">
      {TIER_ORDER.map((tier) => (
        <TierGroup
          key={tier}
          tier={tier}
          sponsors={sponsors.filter((s) => s.tier === tier)}
        />
      ))}
    </div>
  );
}