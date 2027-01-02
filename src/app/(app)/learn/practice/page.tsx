import type { Metadata } from "next";
import { BotPractice } from "@/components/practice/bot-practice";

export const metadata: Metadata = {
  title: "Practice",
  description:
    "Play chess bots rated from 400 to 2800 Elo and jump into focused training drills.",
};

export default function PracticePage() {
  return <BotPractice />;
}
