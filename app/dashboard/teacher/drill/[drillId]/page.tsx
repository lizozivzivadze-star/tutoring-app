"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import LoadingBar from "@/components/loading-bar";
import DrillReview, { type DrillData } from "@/components/drill-review";

// მოსწავლის რენდომ/ქრეშ ტესტის განხილვა (არქივიდან)
export default function StaffDrillReviewPage() {
  const { drillId } = useParams<{ drillId: string }>();
  const [data, setData] = useState<DrillData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch(`/api/drills/${drillId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setError(true));
  }, [drillId]);

  if (error) return <p className="text-sm text-danger text-center py-8">ტესტი ვერ მოიძებნა.</p>;
  if (!data) return <LoadingBar />;
  return <DrillReview data={data} backHref="/dashboard/teacher" backLabel="დაშბორდზე დაბრუნება" inset={false} />;
}
