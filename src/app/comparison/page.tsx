import React, { Suspense } from 'react';
import { Metadata } from 'next';
import { ComparisonBenchmark } from '@/components/ComparisonBenchmark';

export const metadata: Metadata = {
  title: 'Benchmark Comparison | Routinly Fall 2026',
  description:
    'Interactive multi-version benchmark comparison across Official V5.1 and Routinly v1.5–v2.0.',
};

export default function ComparisonPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 dark:bg-[#080d1a] flex items-center justify-center font-mono text-xs text-slate-400">
          Loading comparison…
        </div>
      }
    >
      <ComparisonBenchmark />
    </Suspense>
  );
}
