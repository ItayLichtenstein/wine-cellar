import { BackLink } from "@/components/back-link";
import { MeaningUnits } from "@/components/meaning-units";
import Link from "@/components/link";
import { pageTitle } from "@/i18n/metadata";
import { getEnglishSite, getT } from "@/i18n/server";

export const generateMetadata = pageTitle((t) => t.titles.privacy);

// Plain language on purpose: what we keep, why, who sees it, what we never do.
// It also carries the notice the Israeli Privacy Protection Law asks for when
// collecting data (section 11, as amended in 2025): purpose, that giving it is
// voluntary and what happens if not, who receives it, the right to see and
// correct it, and who runs the site (by project name, no private names).
// On the English address it also carries what GDPR and UK GDPR ask for (article 13,
// and the UK complaints rule of June 2026). The gaps no text can close: ADR 0021, update 5.
// Keep this page in sync with docs/product-spec.md ("עמוד פרטיות").
export default async function PrivacyPage() {
  const p = (await getT()).privacy;
  const abroad = await getEnglishSite();
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-10 leading-relaxed">
      <header className="flex flex-col gap-2">
        <BackLink href="/" label={p.back} />
        <h1 className="text-3xl font-bold">{p.title}</h1>
        <p className="text-muted">
          <MeaningUnits text={p.intro} />
        </p>
      </header>

      <Section title={p.keptTitle}>
        <List items={p.kept} />
      </Section>

      <Section title={p.purposeTitle}>
        <List items={p.purpose} />
      </Section>
      <Section title={p.whoTitle}>
        <ul className="list-disc ps-5">
          {p.who.map(([who, what]) => (
            <li key={who}>
              <strong>{who}</strong>
              {what}
            </li>
          ))}
        </ul>
      </Section>

      <Section title={p.neverTitle}>
        <List items={p.never} />
      </Section>

      <Section title={p.whereTitle}>
        <p>{abroad ? p.abroadWhere : p.where}</p>
      </Section>

      <Section title={p.cookiesTitle}>
        <List items={abroad ? [p.cookies[0], p.abroadCookie, p.cookies[2]] : p.cookies} />
      </Section>
      <Section title={p.controlTitle}>
        <List items={p.control} />
      </Section>

      {abroad && (
        <Section title={p.abroadTitle}>
          <List items={p.abroad} />
        </Section>
      )}

      <Section title={p.operatorTitle}>
        <p>{p.operator}</p>
      </Section>
      <Section title={p.contactTitle}>
        <p>
          <span className="inline-block">{p.contact}</span>{" "}
          <a href="mailto:thewinecellarapp@gmail.com" dir="ltr" className="underline underline-offset-2">
            thewinecellarapp@gmail.com
          </a>
        </p>
      </Section>

      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/terms" className="underline underline-offset-2">
          {p.termsLink}
        </Link>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc ps-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
