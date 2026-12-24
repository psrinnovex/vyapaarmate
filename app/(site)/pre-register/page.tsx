import type { Metadata } from "next";
import { cityWords } from "@/features/cities";
import { platformFacts } from "@/features/platform";
import { createMetadata } from "@/lib/seo";
import Screen from "@/screens/site/W29-pre-register";
import { platformForPage } from "@/server/platform-page";

export async function generateMetadata(): Promise<Metadata> {
  await platformForPage();
  const { launch, served } = platformFacts();
  return createMetadata({
    title: "Pre-register",
    description: `VyapaarMate is ${launch.open ? "open" : "opening soon"} in ${cityWords(served)}. Shops and customers can pre-register free and hear from us when it opens in their area.`,
    path: "/pre-register"
  });
}

export default async function Page() {
  await platformForPage();
  return <Screen />;
}
