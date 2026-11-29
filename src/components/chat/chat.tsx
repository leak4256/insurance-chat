"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brand } from "@/lib/brand";
import { AdminCard } from "./admin-card";
import { ChatHeader, type AuthState } from "./chat-header";
import { DataDateNotice, LoginCard } from "./login-card";
import { messageText, mentionsLoginTool, stripLoginToolText } from "./message-text";
import { BotAvatar, MessageBubble, TypingIndicator } from "./message-bubble";
import { SessionExpiryDialog } from "./session-expiry-dialog";
import { knowledgeDocuments } from "./sources";

const MAX_MESSAGE_CHARS = 2000;

// כל שאלה כאן חייבת להיות מכוסה במסמך במאגר (knowledge/) — אחרת הכפתור
// הראשון שהלקוחה לוחצת עליו נגמר ב"אין לי מידע על זה".
// קצרות בכוונה: שלוש צריכות להיכנס בשורה אחת ברוחב מחשב.
const SUGGESTIONS = [
  "מה קורה לפנסיה כשעוברים עבודה?", // בדק-בית, מסלקה
  "איך מורידים דמי ניהול?", // דמי-ניהול
  "למה קרן השתלמות כל כך משתלמת?", // קרן-השתלמות
];

function hasVisibleText(message: UIMessage): boolean {
  // אחרי ניקוי אזכור הכלי — הודעה שכולה "request_login" לא תצייר בועה ריקה
  return stripLoginToolText(messageText(message)).length > 0;
}

/**
 * בקשת התחברות — קריאה לכלי, או אזכור שלו בטקסט כשהמודל כתב את שמו במקום
 * לקרוא לו. בשני המקרים הלקוחה מקבלת את כרטיס ההתחברות.
 */
function hasLoginRequest(message: UIMessage): boolean {
  if (message.parts.some((p) => p.type === "tool-request_login")) return true;
  return message.role === "assistant" && mentionsLoginTool(messageText(message));
}

export function Chat() {
  const [auth, setAuth] = useState<AuthState>({ authenticated: false });
  // מתי נפתחת הודעת הניתוק ומתי הניתוק בפועל (epoch ms מקומי); null = לא מחוברים
  const [deadlines, setDeadlines] = useState<{ warnAt: number; expiresAt: number } | null>(null);
  const [headerCardOpen, setHeaderCardOpen] = useState(false);
  // מזהה ההודעה שאחריה נפתח כרטיס הכותרת — מעגן אותו במקומו בשיחה,
  // אחרת גם אישור "התחברתם בהצלחה" היה נדחף אחרי כל הודעה חדשה.
  // null = נפתח לפני שהייתה הודעה כלשהי → מוצג בראש השיחה.
  const [headerCardAnchorId, setHeaderCardAnchorId] = useState<string | null>(null);
  const [adminCardOpen, setAdminCardOpen] = useState(false);
  // התחברות דרך כרטיס ההתחברות בתצוגה הזו — אז הודעת תאריך הנתונים כבר בכרטיס
  const [loggedInHere, setLoggedInHere] = useState(false);
  // כפתור כניסת המנהל מוסתר מלקוחות — מופיע רק בכתובת עם ?admin
  const [showAdminEntry, setShowAdminEntry] = useState(false);
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { messages, sendMessage, setMessages, status, error, addToolResult } = useChat({
    // כלי צד-לקוח (FR-3): המודל מבקש להציג את כרטיס ההתחברות; ה-UI מצייר אותו
    async onToolCall({ toolCall }) {
      if (toolCall.toolName === "request_login") {
        addToolResult({
          tool: "request_login",
          toolCallId: toolCall.toolCallId,
          output: "כרטיס ההתחברות הוצג ללקוח בצ'אט.",
        });
      }
    },
  });

  const busy = status === "submitted" || status === "streaming";

  // מצב ההזדהות נטען מהשרת (cookie httpOnly — לדפדפן אין גישה ישירה).
  // כולל הזמנים עד הודעת הניתוק — כך ההתחברות (והספירה) שורדות רענון עמוד.
  function applySession(d: {
    authenticated?: boolean;
    firstName?: string;
    admin?: boolean;
    viaAdmin?: boolean;
    warnInMs?: number;
    expiresInMs?: number;
  }) {
    // admin/viaAdmin חסרים בתשובת ההארכה — אז נשמר המצב הקיים
    if (!d.authenticated) {
      setAuth((a) => ({ authenticated: false, admin: d.admin ?? a.admin }));
      setDeadlines(null);
      return;
    }
    setAuth((a) => ({
      authenticated: true,
      firstName: d.firstName,
      admin: d.admin ?? a.admin,
      viaAdmin: d.viaAdmin ?? a.viaAdmin,
    }));
    const now = Date.now();
    setDeadlines(
      typeof d.warnInMs === "number" && typeof d.expiresInMs === "number"
        ? { warnAt: now + d.warnInMs, expiresAt: now + d.expiresInMs }
        : null,
    );
  }

  useEffect(() => {
    const adminEntry = new URLSearchParams(window.location.search).has("admin");
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d) => {
        setShowAdminEntry(adminEntry || !!d.admin);
        applySession(d);
      })
      .catch(() => setShowAdminEntry(adminEntry));
  }, []);

  // כל הודעה מאומתת מאריכה את ה-session בשרת (Set-Cookie בתשובת הצ'אט) —
  // בסיום התשובה טוענים את הזמנים מחדש, כדי שהודעת הניתוק תזוז יחד איתו
  const wasBusy = useRef(false);
  useEffect(() => {
    if (busy) {
      wasBusy.current = true;
      return;
    }
    if (!wasBusy.current) return;
    wasBusy.current = false;
    if (!auth.authenticated) return;
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then(applySession)
      .catch(() => {});
  }, [busy, auth.authenticated]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status, headerCardOpen, adminCardOpen]);

  // כרטיס ההתחברות מוצג רק אחרי ההודעה האחרונה שביקשה אותו
  const lastLoginRequestId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (hasLoginRequest(messages[i])) return messages[i].id;
    }
    return null;
  }, [messages]);

  // כרטיס הכותרת מוצג רק כשאין כבר כרטיס שנפתח מתוך השיחה (מניעת כפילות)
  const showHeaderCard = headerCardOpen && lastLoginRequestId === null;

  // המסמכים שחזרו מכלים בשיחה — לאימות שורת ה"מקור:" בכל בועה
  const knownDocuments = useMemo(() => knowledgeDocuments(messages), [messages]);
  // ההודעה שנכתבת כרגע: האימות עליה מחכה לסיום ההזרמה
  const streamingId = busy && messages.length > 0 ? messages[messages.length - 1].id : null;

  function submit(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    sendMessage({ text: trimmed });
    setInput("");
    inputRef.current?.focus();
  }

  function handleLoginSuccess(firstName: string, fromTool: boolean) {
    setLoggedInHere(true);
    setAuth({ authenticated: true, firstName });
    // הזמנים של ההתחברות החדשה מגיעים מהשרת (אותו מקור אמת כמו אחרי רענון)
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then(applySession)
      .catch(() => {});
    // המשך שיחה טבעי (אפיון 12): אחרי הזדהות שנפתחה משאלה אישית —
    // הודעה קצרה שמחזירה את המודל לשאלה שנשארה פתוחה
    if (fromTool) sendMessage({ text: "התחברתי ✅" });
  }

  function openHeaderCard() {
    setHeaderCardAnchorId(messages.length > 0 ? messages[messages.length - 1].id : null);
    setHeaderCardOpen(true);
  }

  function handleAdminSelected(firstName: string) {
    // שיחה חדשה לכל לקוח — אחרת ההיסטוריה (ונתוני הלקוח הקודם שבה) נשלחת למודל
    setMessages([]);
    setLoggedInHere(false);
    setAuth({ authenticated: true, firstName, admin: true, viaAdmin: true });
    // הזמנים להודעת הניתוק — מהשרת, כמו אחרי התחברות רגילה
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then(applySession)
      .catch(() => {});
    setAdminCardOpen(false);
    setHeaderCardOpen(false);
    setHeaderCardAnchorId(null);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setLoggedInHere(false);
    setAuth({ authenticated: false });
    setDeadlines(null);
    setAdminCardOpen(false);
    setHeaderCardOpen(false);
    setHeaderCardAnchorId(null);
  }

  // ביטול הניתוק: השרת מנפיק session חדש לשעתיים
  async function handleExtendSession(): Promise<boolean> {
    try {
      const res = await fetch("/api/auth/extend", { method: "POST" });
      if (res.status === 401) {
        // ה-session כבר פג — אין מה להאריך
        applySession({ authenticated: false });
        return false;
      }
      if (!res.ok) return false;
      applySession(await res.json());
      return true;
    } catch {
      return false;
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ChatHeader
        auth={auth}
        onLoginClick={openHeaderCard}
        onLogout={handleLogout}
        showAdminEntry={showAdminEntry}
        onAdminClick={() => setAdminCardOpen(true)}
      />

      {auth.authenticated && deadlines && (
        <SessionExpiryDialog
          warnAt={deadlines.warnAt}
          expiresAt={deadlines.expiresAt}
          onExtend={handleExtendSession}
          onExpired={handleLogout}
          onLogout={handleLogout}
        />
      )}

      <div className="min-h-0 flex-1 overflow-y-auto" role="log" aria-live="polite" aria-label="הודעות השיחה">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-4 py-6">
          {messages.length === 0 && (
            <div className="flex flex-col gap-3">
              <div className="bubble-in flex w-full items-end justify-start gap-2">
                <BotAvatar />
                <div className="bubble-bot max-w-[82%] rounded-[1.25rem] rounded-br-md px-4 py-2.5 text-[15px] leading-relaxed">
                  היי, נעים מאוד! ☀️
                  <br />
                  אני {brand.name}.
                </div>
              </div>
              <div className="bubble-in flex w-full justify-start ps-10" style={{ animationDelay: "0.15s" }}>
                <div className="bubble-bot max-w-[82%] rounded-[1.25rem] px-4 py-2.5 text-[15px] leading-relaxed">
                  אפשר לשאול אותי כל שאלה על פנסיה, חיסכון והשקעות, וגם על החסכונות שלך 💜
                </div>
              </div>
              <div
                className="bubble-in mt-3 flex flex-wrap justify-center gap-2"
                style={{ animationDelay: "0.3s" }}
              >
                {SUGGESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="pill px-4 py-2 text-sm font-medium"
                    onClick={() => submit(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* הודעת תאריך הנתונים — כשהלקוחה כבר מחוברת בלי שהתחברה בתצוגה
              הזו (רענון עמוד, מצב מנהל). אחרי התחברות כאן היא מוצגת בכרטיס
              ההתחברות עצמו. ה-key מרענן את החודש במעבר בין לקוחות במצב מנהל. */}
          {auth.authenticated && !loggedInHere && <DataDateNotice key={auth.firstName ?? ""} />}

          {/* כרטיס כותרת שנפתח לפני ההודעה הראשונה — מעוגן בראש השיחה */}
          {showHeaderCard && headerCardAnchorId === null && (
            <LoginCard onSuccess={(name) => handleLoginSuccess(name, false)} />
          )}

          {messages.map((message) => (
            <div key={message.id} className="flex flex-col gap-3">
              {/* `!hasLoginRequest` מצייר בועה גם לתשובה שהסתיימה ריקה — שם
                  MessageBubble מציג משפט חלופי, כדי שלא יישאר מסך ריק.
                  הודעה שכל תוכנה בקשת התחברות נשארת בלי בועה: יש לה כרטיס. */}
              {(message.role === "user" ||
                hasVisibleText(message) ||
                busy ||
                !hasLoginRequest(message)) && (
                <MessageBubble
                  message={message}
                  knownDocuments={knownDocuments}
                  streaming={message.id === streamingId}
                />
              )}
              {/* הכרטיס נשאר גם אחרי הצלחה — הוא מציג בעצמו אישור "התחברתם בהצלחה" */}
              {message.id === lastLoginRequestId && (
                <LoginCard onSuccess={(name) => handleLoginSuccess(name, true)} />
              )}
              {/* כרטיס הכותרת מעוגן להודעה שאחריה נפתח — ולא נדחף לתחתית */}
              {showHeaderCard && message.id === headerCardAnchorId && (
                <LoginCard onSuccess={(name) => handleLoginSuccess(name, false)} />
              )}
            </div>
          ))}

          {status === "submitted" && <TypingIndicator />}

          {adminCardOpen && (
            <AdminCard
              alreadyAdmin={!!auth.admin}
              onAdminLogin={() => setAuth((a) => ({ ...a, admin: true }))}
              onSelected={handleAdminSelected}
              onCancel={() => setAdminCardOpen(false)}
            />
          )}

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
              משהו השתבש בשליחת ההודעה. נסו שוב בעוד רגע.
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      <div>
        <form
          className="mx-auto flex w-full max-w-2xl items-center gap-2.5 px-4 pt-2 pb-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
        >
          <div className="composer flex h-12 flex-1 items-center rounded-full px-5">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="מה מעניין אותך היום? ✨"
              maxLength={MAX_MESSAGE_CHARS}
              aria-label="הודעה לעוזרת הדיגיטלית"
              autoFocus
              className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
            />
          </div>
          <Button
            type="submit"
            size="icon"
            className="send-button h-12 w-12 shrink-0 [&_svg]:size-5"
            disabled={busy || input.trim().length === 0}
            aria-label="שליחה"
          >
            <ArrowLeft aria-hidden />
          </Button>
        </form>
        <p className="mx-auto max-w-2xl px-4 pb-3 text-center text-[11px] text-muted-foreground">
          התשובות נוצרות על ידי AI ועלולות לכלול טעויות — מידע חשוב כדאי לוודא מול מסמכי הפוליסה או הסוכן/ת.
        </p>
      </div>
    </div>
  );
}
