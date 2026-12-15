import Link from "next/link";
import { FarmDetail } from "@/components/farms/farm-detail";

/**
 * /farms/[id] — server page: only resolves the route param here, all data
 * fetching happens in the client component (cacheComponents: no server fetch).
 */
export default async function FarmDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const farmId = Number(id);

  if (!Number.isInteger(farmId) || farmId <= 0) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm font-medium">That farm id does not look valid.</p>
        <Link
          href="/farms"
          className="rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Back to farms
        </Link>
      </div>
    );
  }

  return <FarmDetail farmId={farmId} />;
}
