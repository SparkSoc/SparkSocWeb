import { useEffect, useId, useState } from "react";
import Papa from "papaparse";
import { FaPlus } from "react-icons/fa";

// Published-to-web CSV of your FAQ tab. Columns (row 1, exact, case-sensitive):
// question | answer
// Google Sheet -> File -> Share -> Publish to web -> pick the FAQ tab -> CSV,
// then replace PASTE_FAQ_GID_HERE below (or paste the whole link over this one).
const SHEET_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQraEJ5hM1reN8NsvH6CzBxTZQlFHvANx_m5Wn0fWdsV3fLg-TExEW3fSxcHPiXcSftnOr-Q34sG-bk/pub?gid=1860458125&single=true&output=csv";

interface Faq {
  question: string;
  answer: string;
}

// web links (https://...) and email addresses in an answer become clickable.
// The URL can't end in . , ! ? ) so a full stop after a link isn't swallowed.
const LINK_PATTERN =
  /(https?:\/\/[^\s]*[^\s.,!?)]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;

function AnswerText({ text }: { text: string }) {
  return (
    <>
      {text.split(LINK_PATTERN).map((part, i) => {
        // split() with a capture group puts the matches at the odd indexes
        if (i % 2 === 0) return part;
        const isEmail = !part.startsWith("http");
        return (
          <a
            key={i}
            href={isEmail ? `mailto:${part}` : part}
            target={isEmail ? undefined : "_blank"}
            rel={isEmail ? undefined : "noopener noreferrer"}
            className="text-accent underline underline-offset-2 break-words hover:text-text-h transition-colors">
            {part}
          </a>
        );
      })}
    </>
  );
}

function FaqItem({
  faq,
  open,
  onToggle,
}: {
  faq: Faq;
  open: boolean;
  onToggle: () => void;
}) {
  const id = useId();

  return (
    <div className="border-b border-white/10">
      <h3>
        <button
          type="button"
          id={`${id}-q`}
          aria-expanded={open}
          aria-controls={`${id}-a`}
          onClick={onToggle}
          className="group w-full flex items-center justify-between gap-6 py-5 text-left text-lg text-text-h cursor-pointer">
          <span className="transition-colors group-hover:text-accent">
            {faq.question}
          </span>
          {/* plus rotates into an x when open */}
          <FaPlus
            className={`shrink-0 w-4 h-4 text-accent transition-transform duration-300 ${
              open ? "rotate-45" : ""
            }`}
          />
        </button>
      </h3>

      {/* grid-rows 0fr -> 1fr animates to the answer's natural height */}
      <div
        id={`${id}-a`}
        role="region"
        aria-labelledby={`${id}-q`}
        inert={!open}
        className={`grid transition-[grid-template-rows] duration-300 ease-out ${
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}>
        <div className="overflow-hidden">
          <p
            className={`pb-6 pr-10 text-left max-xl:text-justify max-xl:hyphens-auto text-lg xl:text-base text-text font-normal whitespace-pre-line transition-opacity duration-300 ${
              open ? "opacity-100" : "opacity-0"
            }`}>
            <AnswerText text={faq.answer} />
          </p>
        </div>
      </div>
    </div>
  );
}

export default function FaqSection() {
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  // one question open at a time; null = all closed
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  useEffect(() => {
    fetch(SHEET_URL)
      .then((res) => {
        if (!res.ok) throw new Error(res.statusText);
        return res.text();
      })
      .then((csv) => {
        const { data } = Papa.parse<Faq>(csv, {
          header: true,
          skipEmptyLines: true,
          transformHeader: (h) => h.trim(),
        });
        setFaqs(data.filter((row) => row.question?.trim()));
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, []);

  if (loading) return <p className="text-text mt-10">Loading FAQs…</p>;

  if (error || faqs.length === 0) {
    return (
      <p className="text-text mt-10">
        FAQs unavailable right now — check back soon.
      </p>
    );
  }

  return (
    <div className="mt-10 border-t border-white/10">
      {faqs.map((faq, i) => (
        <FaqItem
          key={`${faq.question}-${i}`}
          faq={faq}
          open={openIndex === i}
          onToggle={() => setOpenIndex(openIndex === i ? null : i)}
        />
      ))}
    </div>
  );
}