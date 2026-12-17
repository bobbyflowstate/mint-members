"use client";

import { LandingContent } from "@/config/content";

interface StatsProps {
  content: LandingContent;
}

export function Stats({ content }: StatsProps) {
  const stats = [
    {
      label: "Burning Man Dates",
      value: content.burningManDates,
      description: "The official event dates",
    },
    {
      label: `${content.campName} Camp Dates`,
      value: content.campDates,
      description: "Includes early arrival for setup and extended time for tear-down",
    },
    {
      label: "Earliest Departure",
      value: content.departureCutoffFormatted,
      description: "Stay through the burn and teardown",
    },
    ...(content.hasReservationFee
      ? [
          {
            label: "Non Refundable Registration Fee",
            value: content.reservationFeeFormatted,
            description: "Secures your spot",
          },
        ]
      : []),
  ];

  const desktopCols = stats.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4";

  return (
    <section className="border-t border-[#d8e0cf]/10 py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="mx-auto max-w-2xl lg:max-w-none">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs sm:text-sm font-medium uppercase tracking-[0.14em] text-[#59be5c]">
                Logistics // {content.year}
              </p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#f1f4ec] sm:text-4xl">
                {content.year} Dates &amp; Details
              </h2>
            </div>
            <p className="max-w-md text-sm sm:text-base leading-6 text-[#a4b09d]">
              Everything you need to know about joining {content.campName}
            </p>
          </div>
          <dl className={`mt-12 grid grid-cols-1 divide-y divide-[#d8e0cf]/12 overflow-hidden rounded-lg border border-[#d8e0cf]/14 bg-[#161c16]/85 sm:grid-cols-2 sm:divide-y-0 ${desktopCols} lg:divide-x`}>
            {stats.map((stat, idx) => (
              <div
                key={stat.label}
                className="flex flex-col justify-start p-7 sm:border-b sm:border-r sm:border-[#d8e0cf]/10 lg:border-b-0 lg:border-r-0"
              >
                <dt className="font-mono text-xs sm:text-[13px] font-medium uppercase tracking-[0.11em] leading-5 text-[#a5b39e]">
                  <span className="mr-2 text-[#e0b36a]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  {stat.label}
                </dt>
                <dd className="mt-3.5 font-display text-2xl font-semibold tracking-tight text-[#f1f4ec]">
                  {stat.value}
                </dd>
                <dd className="mt-2.5 text-sm leading-5 text-[#94a18e]">
                  {stat.description}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
