import { Construction } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { findModule, MODULE_SLUGS } from "@/lib/nav";

export function generateStaticParams() {
  return MODULE_SLUGS.map((module) => ({ module }));
}

export async function generateMetadata({ params }: PageProps<"/[module]">): Promise<Metadata> {
  const { module } = await params;
  return { title: findModule(module)?.label ?? "Not found" };
}

export default function ModulePage({ params }: PageProps<"/[module]">) {
  return (
    <Suspense>
      <ModuleBody params={params} />
    </Suspense>
  );
}

async function ModuleBody({ params }: { params: PageProps<"/[module]">["params"] }) {
  const { module } = await params;
  const item = findModule(module);
  if (!item) notFound();
  const Icon = item.icon;

  return (
    <>
      <header>
        <p className="eyebrow">Module</p>
        <h1 className="mt-1.5 flex items-center gap-3 text-[32px] leading-10 font-semibold tracking-tight">
          <Icon className="size-7 text-ink-2" strokeWidth={1.75} />
          {item.label}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-ink-2">{item.summary}</p>
      </header>
      <section className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong bg-surface p-8">
        <Badge tone="info">Planned · Milestone {item.milestone}</Badge>
        <div className="flex items-center gap-2 text-sm font-medium">
          <Construction className="size-4 text-warning" />
          This module is not built yet.
        </div>
        <p className="max-w-xl text-[13px] text-ink-2">
          No records are shown here, so nothing on this page should be read as company data. See
          DEVELOPMENT_ROADMAP.md for scope and order.
        </p>
        <Link href="/" className={buttonVariants({ variant: "secondary" })}>
          Back to Command Centre
        </Link>
      </section>
    </>
  );
}
