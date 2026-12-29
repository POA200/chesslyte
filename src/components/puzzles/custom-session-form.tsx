"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PUZZLE_CATEGORY_DEFINITIONS } from "@/modules/puzzles/categories";
import {
  PUZZLE_DIFFICULTIES,
  PUZZLE_DIFFICULTY_LABELS,
} from "@/modules/puzzles/types";

const ANY = "any";

export function CustomSessionForm() {
  const router = useRouter();
  const [theme, setTheme] = useState<string>(ANY);
  const [difficulty, setDifficulty] = useState<string>(ANY);
  const [ratingMin, setRatingMin] = useState("");
  const [ratingMax, setRatingMax] = useState("");
  const [count, setCount] = useState("10");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const min = ratingMin.trim() ? Number(ratingMin) : null;
    const max = ratingMax.trim() ? Number(ratingMax) : null;
    if (min !== null && (!Number.isFinite(min) || min < 0 || min > 4000)) {
      setError("Minimum rating must be between 0 and 4000.");
      return;
    }
    if (max !== null && (!Number.isFinite(max) || max < 0 || max > 4000)) {
      setError("Maximum rating must be between 0 and 4000.");
      return;
    }
    if (min !== null && max !== null && min > max) {
      setError("Minimum rating cannot be above maximum rating.");
      return;
    }
    setError(null);
    const params = new URLSearchParams();
    params.set("mode", "custom");
    if (theme !== ANY) params.set("theme", theme);
    if (difficulty !== ANY) params.set("difficulty", difficulty);
    if (min !== null) params.set("ratingMin", String(Math.round(min)));
    if (max !== null) params.set("ratingMax", String(Math.round(max)));
    params.set("count", count);
    router.push(`/puzzles/train?${params.toString()}`);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="custom-theme" className="text-xs">
            Theme
          </Label>
          <Select value={theme} onValueChange={setTheme}>
            <SelectTrigger id="custom-theme" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any theme</SelectItem>
              {PUZZLE_CATEGORY_DEFINITIONS.map((category) => (
                <SelectItem key={category.id} value={category.id}>
                  {category.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="custom-difficulty" className="text-xs">
            Difficulty
          </Label>
          <Select value={difficulty} onValueChange={setDifficulty}>
            <SelectTrigger id="custom-difficulty" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any difficulty</SelectItem>
              {PUZZLE_DIFFICULTIES.map((value) => (
                <SelectItem key={value} value={value}>
                  {PUZZLE_DIFFICULTY_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="custom-rating-min" className="text-xs">
            Min rating (optional)
          </Label>
          <Input
            id="custom-rating-min"
            inputMode="numeric"
            placeholder="e.g. 1000"
            value={ratingMin}
            onChange={(event) => setRatingMin(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="custom-rating-max" className="text-xs">
            Max rating (optional)
          </Label>
          <Input
            id="custom-rating-max"
            inputMode="numeric"
            placeholder="e.g. 1600"
            value={ratingMax}
            onChange={(event) => setRatingMax(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="custom-count" className="text-xs">
            Puzzles in session
          </Label>
          <Select value={count} onValueChange={setCount}>
            <SelectTrigger id="custom-count" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["5", "10", "20", "50"].map((value) => (
                <SelectItem key={value} value={value}>
                  {value} puzzles
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="sm">
        <Play className="size-4" aria-hidden="true" />
        Start custom session
      </Button>
    </form>
  );
}
