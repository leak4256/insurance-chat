"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AddressForm } from "@/lib/visitor";

/**
 * כרטיס משוב בסוף השיחה (שינוי אפיון 29.11.2026): חמישה סמיילים והערה
 * אופציונלית. נפתח כשהמודל קורא ל-request_feedback.
 *
 * **עדיין לא נשמר בשום מקום.** השמירה בטבלה אנונימית ב-Supabase
 * (`chat_feedback`: ציון, הערה, סטטוס, בלי שם ומייל) היא שלב מאוחר יותר,
 * לפי האפיון. עד אז הבחירה רק משנה את שאלת ההמשך.
 */

const RATINGS = [
  { value: 1, emoji: "😞", label: "לא עזר בכלל" },
  { value: 2, emoji: "🙁", label: "עזר מעט" },
  { value: 3, emoji: "😐", label: "בסדר" },
  { value: 4, emoji: "🙂", label: "עזר" },
  { value: 5, emoji: "😍", label: "עזר מאוד" },
] as const;

const MAX_COMMENT_CHARS = 500;

/** שאלת ההמשך לפי הציון ולפי אם היא לקוחה קיימת */
function followUpQuestion(rating: number, existingCustomer: boolean, male: boolean): string {
  // הדוברת היא העוזרת ("שמחה"); רק הפנייה אל המשתמש/ת משתנה
  if (rating < 4) return "תודה על הכנות. איך היית רוצה שנשפר?";
  if (!existingCustomer) return "שמחה לשמוע! רוצה להוסיף משהו?";
  return `שמחה לשמוע! למי ${male ? "היית ממליץ" : "היית ממליצה"} על הצ'אט הזה?`;
}

export function FeedbackCard({
  existingCustomer,
  addressForm,
}: {
  existingCustomer: boolean;
  addressForm: AddressForm | null;
}) {
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const male = addressForm === "m";

  if (sent) {
    return (
      <div className="max-w-[85%] self-start rounded-2xl rounded-tr-md border bg-card px-4 py-3 text-sm shadow-sm">
        תודה רבה! {male ? "שמחתי לעזור, ואתה מוזמן לחזור בכל זמן." : "שמחתי לעזור, ואת מוזמנת לחזור בכל זמן."}
      </div>
    );
  }

  return (
    <div className="flex max-w-[85%] flex-col gap-3 self-start rounded-2xl rounded-tr-md border bg-card px-4 py-3 text-sm shadow-sm">
      {/* פתיח קבוע: המודל לא תמיד כותב משפט סיום לפני הכרטיס */}
      <p className="font-medium">שמחתי לעזור! איך הייתה השיחה?</p>
      <div className="flex gap-1.5" role="radiogroup" aria-label="דירוג השיחה">
        {RATINGS.map((r) => (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={rating === r.value}
            aria-label={r.label}
            title={r.label}
            onClick={() => setRating(r.value)}
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full border text-2xl transition",
              rating === r.value ? "border-primary bg-primary/10 scale-110" : "hover:bg-muted",
            )}
          >
            {r.emoji}
          </button>
        ))}
      </div>

      {rating !== null && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setSent(true);
          }}
        >
          <label className="flex flex-col gap-1.5">
            {followUpQuestion(rating, existingCustomer, male)}
            <span className="text-xs text-muted-foreground">לא חובה. בלי פרטים אישיים, בבקשה.</span>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={MAX_COMMENT_CHARS}
              rows={3}
              className="rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <Button type="submit" size="sm" className="self-start">
            שליחה
          </Button>
        </form>
      )}
    </div>
  );
}
