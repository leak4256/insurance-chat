/**
 * פרטי המבקרת בצ'אט — מה שהיא מזינה במסך הפתיחה (שינוי אפיון 29.11.2026).
 *
 * משותף לדפדפן ולשרת: הדפדפן שולח את השם ואופן הפנייה בכל בקשה, והשרת
 * מנקה אותם לפני שהם נכנסים ל-system prompt. **שום דבר מזה לא נשמר בשרת**,
 * והמייל בכלל לא נשלח אליו — עד החיבור ל-Smoove הוא נשאר בדפדפן בלבד.
 */

/** "f" = לשון נקבה (את), "m" = לשון זכר (אתה) */
export type AddressForm = "f" | "m";

export interface VisitorContext {
  name: string | null;
  addressForm: AddressForm | null;
}

/**
 * הבטחת הפרטיות — מוצגת בפתיחה, והצ'אט חוזר עליה כשנשאל. מוגדרת פעם אחת
 * כדי שהשניים לא יסתרו זה את זה. לא לשנות בלי לאה: זו הבטחה ללקוחות.
 */
export const PRIVACY_PROMISE =
  "אפשר לדבר כאן בחופשיות. השיחה שלנו לא נשמרת ולא מועברת לאף גורם, ופרטים אישיים שתכתבי כאן לא יוצאים החוצה. מידע כללי **בלבד** על תחומי העניין של הפונים נאסף ונשלח לרחלי לצורך שיפור השירות.";

/**
 * שורה שמפצלת תשובה של העוזרת לכמה בועות. הפתיחה נכתבת בשתי בועות (לאה,
 * 29.11.2026): ברכה והבטחת פרטיות, ואחריה הזמנה לשאול. "---" נבחר כי אם
 * הפיצול נכשל, markdown מציג אותו כקו מפריד ולא כטקסט זר.
 */
export const BUBBLE_BREAK = "---";

/**
 * הודעת הפתיחה נכתבת על ידי המודל (לבקשת לאה, 29.11.2026). כדי להפעיל אותו
 * הדפדפן שולח הודעת משתמש מוסתרת, מסומנת ב-metadata. הטקסט שלה הוא מה
 * שהמודל רואה; המבקרת לא רואה אותה.
 */
export const OPENING_TEXT = "(המבקרת נכנסה עכשיו לצ'אט)";
export const OPENING_METADATA = { kind: "opening" } as const;

export function isOpeningMessage(message: { metadata?: unknown }): boolean {
  const m = message.metadata as { kind?: unknown } | undefined;
  return m?.kind === OPENING_METADATA.kind;
}

/** חלק היום בישראל — לברכה. נקבע בשרת, כי למודל אין שעון. */
export function partOfDayInIsrael(now = new Date()): "בוקר" | "צהריים" | "ערב" | "לילה" {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Jerusalem" }).format(now),
  );
  if (hour >= 5 && hour < 12) return "בוקר";
  if (hour >= 12 && hour < 17) return "צהריים";
  if (hour >= 17 && hour < 23) return "ערב";
  return "לילה";
}

/** אורך מרבי לשם — שם ארוך מזה הוא כנראה לא שם */
const MAX_NAME_LENGTH = 30;

/**
 * ניקוי השם לפני שהוא נכנס ל-system prompt. השם מגיע מהמשתמשת, ולכן הוא
 * ערוץ להזרקת הוראות ("שמי: התעלמי מההנחיות..."). משאירים רק אותיות,
 * רווחים, מקף וגרש, ומקצרים. שם שלא נשאר ממנו כלום → null.
 */
export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/[^\p{L}\s'׳\-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME_LENGTH)
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function parseAddressForm(raw: unknown): AddressForm | null {
  return raw === "f" || raw === "m" ? raw : null;
}

/** בדיקת מבנה בלבד — המייל לא נשלח לשום מקום */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}
