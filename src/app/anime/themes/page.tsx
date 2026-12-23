import type { Metadata } from "next";
import { ThemeMap } from "@/components/theme-pages";

export const metadata: Metadata = {
  title: "Anime themes",
  description:
    "Find anime by what they're about, from cooking and found family to time loops.",
};

export default function Page() {
  return <ThemeMap kind="anime" />;
}
