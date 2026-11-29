/**
 * ערכות מיתוג לפי סוכנות. הבחירה ב-NEXT_PUBLIC_BRAND; ערך חסר או לא מוכר → default.
 * כאן רק שם, לוגו וקול (src/ai/brand-voice.ts). העיצוב אחד לכולם — ב-globals.css.
 */
export interface Brand {
  id: string;
  /** שם העוזר/ת בכותרת הצ'אט */
  name: string;
  /** כותרת לשונית הדפדפן */
  title: string;
  /** נתיב ב-public, או null להצגת האייקון הגנרי */
  logo: { src: string; alt: string; width: number; height: number } | null;
}

const BRANDS: Record<string, Brand> = {
  default: {
    id: "default",
    name: "העוזר הדיגיטלי של הסוכנות",
    title: "צ'אט הביטוח של הסוכנות",
    logo: null,
  },
  // "האור" — המיתוג של רחלי טיירי (design/שפה עיצובית סופית + מוצרים פרזנטציה.pdf)
  haor: {
    id: "haor",
    name: "העוזרת הדיגיטלית של רחלי טיירי",
    title: "רחלי טיירי · העוזרת הדיגיטלית",
    // כבוי בינתיים לבקשת לאה — מוצג האייקון הגנרי. להחזרה:
    // logo: { src: "/brand/haor/logo.png", alt: "רחלי טיירי", width: 340, height: 369 },
    logo: null,
  },
};

export const brand: Brand = BRANDS[process.env.NEXT_PUBLIC_BRAND ?? ""] ?? BRANDS.default;
