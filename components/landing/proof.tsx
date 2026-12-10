import { ProofStats } from "@/components/landing/proof/proof-stats";

// Paper "Landing v1" › 2 Proof. Server shell; the live numbers are a 'use client' leaf.
export function Proof() {
  return (
    <section
      id="proof"
      aria-label="snip in numbers"
      className="flex justify-center bg-white px-6 py-24 md:px-12 md:py-30"
    >
      <div className="w-full max-w-260">
        <ProofStats />
      </div>
    </section>
  );
}
