"use client";

import dynamic from "next/dynamic";

// The workspace uses localStorage, window sizes and the Supabase session,
// so render it only in the browser.
const Workspace = dynamic(() => import("@/components/Workspace"), { ssr: false });

export default function Page() {
  return <Workspace />;
}
