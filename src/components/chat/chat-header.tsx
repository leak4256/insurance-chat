import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { brand } from "@/lib/brand";
import { LogIn, LogOut, ShieldCheck, Sun, UserCog } from "lucide-react";

/**
 * כותרת הצ'אט (FR-10): כל עוד המשתמש לא מזוהה — כפתור התחברות עם כיתוב מזמין;
 * אחרי הזדהות — תג "מחובר/ת" + ניתוק. אפשר לכבות עם NEXT_PUBLIC_AUTH_ENABLED=false.
 */
const AUTH_ENABLED = process.env.NEXT_PUBLIC_AUTH_ENABLED !== "false";

export interface AuthState {
  authenticated: boolean;
  firstName?: string;
  /** מנהל/ת מחובר/ת במצב בדיקות (יכול/ה לבחור לקוח) */
  admin?: boolean;
  /** ה-session הנוכחי הוא לקוח שנבחר על ידי מנהל */
  viaAdmin?: boolean;
}

export function ChatHeader({
  auth,
  onLoginClick,
  onLogout,
  showAdminEntry = false,
  onAdminClick,
}: {
  auth: AuthState;
  onLoginClick?: () => void;
  onLogout?: () => void;
  /** כפתור כניסת מנהל — רק כשהדף נפתח עם ?admin */
  showAdminEntry?: boolean;
  onAdminClick?: () => void;
}) {
  return (
    <header className="chat-header-glass sticky top-0 z-10">
      <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-3">
        <div className="flex items-center gap-3">
          {brand.logo ? (
            <Image
              src={brand.logo.src}
              alt={brand.logo.alt}
              width={brand.logo.width}
              height={brand.logo.height}
              className="h-12 w-auto object-contain"
              loading="eager"
            />
          ) : (
            <div className="bot-avatar flex h-11 w-11 items-center justify-center rounded-full">
              <Sun className="h-5 w-5" aria-hidden />
            </div>
          )}
          <div>
            <h1 className="text-lg font-bold leading-tight tracking-tight">{brand.name}</h1>
            <p className="text-xs text-muted-foreground">תשובות על פנסיה והשקעות, בפשטות ואמינות</p>
          </div>
        </div>
        {auth.admin ? (
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1 bg-amber-100 text-amber-900">
              <UserCog className="h-3.5 w-3.5" aria-hidden />
              {auth.viaAdmin && auth.firstName ? `מנהל · צופה ב-${auth.firstName}` : "מנהל"}
            </Badge>
            <Button variant="outline" size="sm" onClick={onAdminClick}>
              {auth.viaAdmin ? "החלפת לקוח" : "בחירת לקוח"}
            </Button>
            <Button variant="ghost" size="sm" onClick={onLogout} aria-label="ניתוק">
              <LogOut aria-hidden />
              ניתוק
            </Button>
          </div>
        ) : !AUTH_ENABLED ? (
          <Badge variant="secondary">שאלות כלליות</Badge>
        ) : auth.authenticated ? (
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1 text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              {auth.firstName ? `מחובר/ת · ${auth.firstName}` : "מחובר/ת"}
            </Badge>
            <Button variant="ghost" size="sm" onClick={onLogout} aria-label="ניתוק">
              <LogOut aria-hidden />
              ניתוק
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onLoginClick}>
              <LogIn aria-hidden />
              התחבר/י למענה על פרטים אישיים
            </Button>
            {showAdminEntry && (
              <Button variant="ghost" size="sm" onClick={onAdminClick} aria-label="כניסת מנהל">
                <UserCog aria-hidden />
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="mx-auto w-full max-w-2xl px-4">
        <div className="sunrise-line" aria-hidden />
      </div>
    </header>
  );
}
