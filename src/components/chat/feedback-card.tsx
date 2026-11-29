"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AddressForm } from "@/lib/visitor";
import { BotAvatar } from "./message-bubble";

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
      <BotRow>
        תודה רבה! {male ? "שמחתי לעזור, ואתה מוזמן לחזור בכל זמן." : "שמחתי לעזור, ואת מוזמנת לחזור בכל זמן."}
      </BotRow>
    );
  }

  return (
    <BotRow>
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
              "pill flex h-11 w-11 items-center justify-center text-2xl",
              rating === r.value && "bubble-user scale-110 border-[#ffb08d]",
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
              className="composer rounded-2xl px-3 py-2 text-sm outline-none"
            />
          </label>
          <Button type="submit" size="sm" className="send-button self-start px-5">
            שליחה
          </Button>
        </form>
      )}
    </BotRow>
  );
}

/** שורה של העוזרת — אווטאר השמש ובועה, כמו כל תשובה (ר' MessageBubble) */
function BotRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="bubble-in flex w-full items-end justify-start gap-2">
      <BotAvatar />
      <div className="bubble-bot flex max-w-[82%] flex-col gap-3 rounded-[1.25rem] rounded-br-md px-4 py-3 text-[15px] leading-relaxed">
        {children}
      </div>
    </div>
  );
}
