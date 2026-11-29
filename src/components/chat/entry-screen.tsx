"use client";

import { useState } from "react";
import { ArrowLeft, Check, Lock, Mail, Sparkles, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { looksLikeEmail, sanitizeName, type AddressForm } from "@/lib/visitor";

/**
 * כרטיס הכניסה לצ'אט (שינוי אפיון 29.11.2026): שם, מייל, איך לפנות, והסכמה
 * לרשימת התפוצה. אחרי השליחה הצ'אט עצמו כותב את הודעת הפתיחה, בשמה.
 *
 * **עדיין אין חיבור ל-Smoove.** המייל נבדק במבנה בלבד ולא יוצא מהקומפוננטה
 * הזו — לא לשרת ולא לאחסון. השם ואופן הפנייה עוברים לצ'אט.
 */
export function EntryScreen({
  initialName,
  onEnter,
}: {
  /** שם פרטי ידוע מראש — למשל לקוחה שכבר מחוברת */
  initialName?: string;
  onEnter: (name: string, addressForm: AddressForm) => void;
}) {
  const [name, setName] = useState(initialName ?? "");
  const [email, setEmail] = useState("");
  const [form, setForm] = useState<AddressForm | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanName = sanitizeName(name);
  const male = form === "m";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cleanName) return setError("איך קוראים לך? מספיק השם הפרטי.");
    if (!looksLikeEmail(email)) return setError("נראה שכתובת המייל לא שלמה. אפשר לבדוק אותה שוב?");
    if (!form) return setError("רק תבחרי איך נוח לך שאפנה — את או אתה.");
    if (!consent) return setError("כדי להמשיך צריך לאשר את ההצטרפות לרשימת התפוצה.");
    setError(null);
    onEnter(cleanName, form);
  }

  return (
    <div className="mx-auto my-6 w-full max-w-md px-4 sm:my-10">
      <form
        onSubmit={submit}
        noValidate
        className="entry-pop overflow-hidden rounded-3xl border bg-card shadow-lg"
      >
        {/* כותרת חיה: מתחלפת לשם ברגע שמקלידים אותו */}
        <div className="brand-header flex flex-col items-center gap-3 bg-card px-6 pb-6 pt-7 text-center">
          <div className="relative">
            <span className="absolute inset-0 animate-ping rounded-full bg-accent/40" aria-hidden />
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-md">
              <Sparkles className="h-7 w-7" aria-hidden />
            </span>
          </div>
          <h2 className="text-2xl font-bold" aria-live="polite">
            {cleanName ? `נעים להכיר, ${cleanName}!` : "היי, נעים להכיר!"}
          </h2>
          <p className="max-w-xs text-sm opacity-90">
            אני העוזרת הדיגיטלית של רחלי. פנסיה, חיסכון והשקעות — בשפה פשוטה, ובלי שאלות טיפשיות.
          </p>
        </div>

        <div className="flex flex-col gap-4 p-6">
          <Field icon={<User className="h-4 w-4" aria-hidden />} label="איך קוראים לך?">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="given-name"
              maxLength={30}
              placeholder="השם הפרטי"
              autoFocus
              className="w-full bg-transparent outline-none placeholder:text-muted-foreground"
            />
          </Field>

          <Field icon={<Mail className="h-4 w-4" aria-hidden />} label="המייל שלך">
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              inputMode="email"
              placeholder="name@example.com"
              className="w-full bg-transparent text-right outline-none placeholder:text-muted-foreground"
            />
          </Field>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">איך נוח לך שאפנה?</legend>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-muted p-1" role="radiogroup">
              {(
                [
                  ["f", "את"],
                  ["m", "אתה"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={form === value}
                  onClick={() => setForm(value)}
                  className={cn(
                    "rounded-xl py-2 text-sm font-medium transition-all",
                    form === value
                      ? "brand-fill bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-background/60",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <button
            type="button"
            role="checkbox"
            aria-checked={consent}
            onClick={() => setConsent((c) => !c)}
            className={cn(
              "flex items-start gap-3 rounded-2xl border p-3 text-right text-sm transition-all",
              consent ? "border-primary bg-primary/5" : "hover:bg-muted/60",
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all",
                consent ? "brand-fill border-primary bg-primary text-primary-foreground" : "bg-background",
              )}
              aria-hidden
            >
              {consent && <Check className="h-3.5 w-3.5" />}
            </span>
            <span>
              {male ? "אני מצטרף" : "אני מצטרפת"} לרשימת התפוצה של רחלי — מיילים קצרים עם הסברים פשוטים על
              פנסיה וחיסכון, שיעזרו לי להבין ולבחור נכון.{" "}
              <span className="text-muted-foreground">אפשר להסיר את עצמי בכל רגע, בלחיצה אחת.</span>
            </span>
          </button>

          {error && (
            <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="brand-fill group flex items-center justify-center gap-2 rounded-2xl bg-primary py-3 text-base font-semibold text-primary-foreground shadow-md transition-all hover:shadow-lg active:scale-[0.98]"
          >
            {male ? "יאללה, בוא נתחיל" : "יאללה, בואי נתחיל"}
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" aria-hidden />
          </button>

          <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="h-3 w-3" aria-hidden />
            השיחה לא נשמרת ולא מועברת לרחלי
          </p>
        </div>
      </form>
    </div>
  );
}

function Field({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      <span className="flex items-center gap-2 rounded-2xl border bg-background px-3 py-2.5 font-normal transition-all focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
        <span className="text-muted-foreground">{icon}</span>
        {children}
      </span>
    </label>
  );
}
