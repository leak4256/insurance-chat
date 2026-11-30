"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isOpeningMessage, OPENING_METADATA, OPENING_TEXT, type AddressForm } from "@/lib/visitor";
import { AdminCard } from "./admin-card";
import { ChatHeader, type AuthState } from "./chat-header";
import { EntryScreen } from "./entry-screen";
import { FeedbackCard } from "./feedback-card";
import { DataDateNotice, LoginCard } from "./login-card";
import { messageText, mentionsLoginTool, stripLoginToolText } from "./message-text";
import { MessageBubble, TypingIndicator } from "./message-bubble";
import { SessionExpiryDialog } from "./session-expiry-dialog";
import { knowledgeDocuments } from "./sources";

const MAX_MESSAGE_CHARS = 2000;

/**
 * כרטיס המשוב נפתח גם אחרי 10 דקות בלי שאלה (לאה, 29.11.2026) — רוב
 * המבקרות לא כותבות "אין לי עוד שאלות", אלא פשוט מפסיקות. רק אחרי שאלה
 * אמיתית, לא כשהיא באמצע הקלדה, ופעם אחת בשיחה.
 */
const IDLE_FEEDBACK_MS = 10 * 60 * 1000;

// כל שאלה כאן חייבת להיות מכוסה במסמך במאגר (knowledge/) — אחרת הכפתור
// הראשון שהלקוחה לוחצת עליו נגמר ב"אין לי מידע על זה".
// קצרות בכוונה: שלוש צריכות להיכנס בשורה אחת ברוחב מחשב.
const SUGGESTIONS = [
  "מה קורה לפנסיה כשעוברים עבודה?", // בדק-בית, מסלקה
  "איך מורידים דמי ניהול?", // דמי-ניהול
  "למה קרן השתלמות כל כך משתלמת?", // קרן-השתלמות
];

/**
 * פרטי המבקרת ממסך הפתיחה. נשמרים ב-sessionStorage של הלשונית בלבד — כך
 * רענון עמוד לא מחזיר אותה למסך הפתיחה, וסגירת הלשונית מוחקת אותם.
 * המייל לא נשמר כאן ולא בשום מקום אחר (ר' entry-screen.tsx).
 */
const VISITOR_KEY = "ic_visitor";

interface Visitor {
  name: string;
  addressForm: AddressForm | null;
}

/**
 * מאגר קטן מעל sessionStorage, ל-useSyncExternalStore. עותק בזיכרון הוא
 * הגיבוי כשהאחסון חסום (מצב פרטי) — אז רק רענון מחזיר למסך הפתיחה.
 */
const visitorListeners = new Set<() => void>();
let memoryRaw: string | null = null;
let cachedRaw: string | null | undefined;
let cachedVisitor: Visitor | null = null;

function rawVisitor(): string | null {
  try {
    return sessionStorage.getItem(VISITOR_KEY) ?? memoryRaw;
  } catch {
    return memoryRaw;
  }
}

function parseVisitor(raw: string | null): Visitor | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Visitor>;
    if (typeof v.name !== "string" || !v.name) return null;
    return {
      name: v.name,
      addressForm: v.addressForm === "f" || v.addressForm === "m" ? v.addressForm : null,
    };
  } catch {
    return null;
  }
}

/** אותו אובייקט כל עוד הערך לא השתנה — דרישה של useSyncExternalStore */
function readVisitor(): Visitor | null {
  const raw = rawVisitor();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedVisitor = parseVisitor(raw);
  }
  return cachedVisitor;
}

function writeVisitor(v: Visitor) {
  memoryRaw = JSON.stringify(v);
  try {
    sessionStorage.setItem(VISITOR_KEY, memoryRaw);
  } catch {
    // אחסון חסום — נשאר העותק בזיכרון
  }
  visitorListeners.forEach((l) => l());
}

function subscribeVisitor(listener: () => void) {
  visitorListeners.add(listener);
  return () => visitorListeners.delete(listener);
}

/** בקשת משוב — המודל קרא ל-request_feedback */
function hasFeedbackRequest(message: UIMessage): boolean {
  return message.parts.some((p) => p.type === "tool-request_feedback");
}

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
  const [deadlines, setDeadlines] = useState<{
    warnAt: number;
    expiresAt: number;
  } | null>(null);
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
  // undefined = רינדור בשרת, לפני שיש גישה ל-sessionStorage (אחרת מסך הפתיחה מהבהב ברענון)
  const visitor = useSyncExternalStore<Visitor | null | undefined>(
    subscribeVisitor,
    readVisitor,
    () => undefined,
  );
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [transport] = useState(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        // השם ואופן הפנייה — כדי שהצ'אט יפנה אליה נכון. השרת מנקה אותם.
        body: () => {
          const v = readVisitor();
          return { visitor: { name: v?.name, addressForm: v?.addressForm } };
        },
      }),
  );

  const { messages, sendMessage, setMessages, status, error, addToolResult } = useChat({
    transport,
    // כלים צד-לקוח: המודל מבקש להציג כרטיס (התחברות FR-3, משוב); ה-UI מצייר אותו
    async onToolCall({ toolCall }) {
      if (toolCall.toolName === "request_login") {
        addToolResult({
          tool: "request_login",
          toolCallId: toolCall.toolCallId,
          output: "כרטיס ההתחברות הוצג ללקוח בצ'אט.",
        });
      }
      if (toolCall.toolName === "request_feedback") {
        addToolResult({
          tool: "request_feedback",
          toolCallId: toolCall.toolCallId,
          output: "כרטיס המשוב הוצג. אין צורך לכתוב דבר נוסף.",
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

  // כרטיס המשוב — אחרי ההודעה הראשונה שביקשה אותו בלבד
  const feedbackRequestId = useMemo(
    () => messages.find((m) => m.role === "assistant" && hasFeedbackRequest(m))?.id ?? null,
    [messages],
  );

  // כרטיס משוב אחרי זמן בלי שאלות (ר' IDLE_FEEDBACK_MS). כל הודעה חדשה וכל
  // הקשה בשדה מאפסות את הספירה. מה שנפתח ראשון — הוא היחיד בשיחה.
  const [idleFeedbackAnchorId, setIdleFeedbackAnchorId] = useState<string | null>(null);
  const askedQuestion = messages.some((m) => m.role === "user" && !isOpeningMessage(m));
  const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : null;
  useEffect(() => {
    if (!askedQuestion || busy || input.trim() || feedbackRequestId || idleFeedbackAnchorId || !lastMessageId) {
      return;
    }
    const timer = setTimeout(() => setIdleFeedbackAnchorId(lastMessageId), IDLE_FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [askedQuestion, busy, input, feedbackRequestId, idleFeedbackAnchorId, lastMessageId]);
  const feedbackAnchorId = idleFeedbackAnchorId ?? feedbackRequestId;

  // הודעת הפתיחה נכתבת על ידי המודל (לבקשת לאה, 29.11.2026): ברגע שיש
  // מבקרת ושיחה ריקה — אחרי הכניסה, רענון עמוד או מעבר לקוח במצב מנהל —
  // נשלחת הודעה מוסתרת שמפעילה אותה. ה-ref מונע שליחה כפולה.
  const openingSent = useRef(false);
  useEffect(() => {
    if (!visitor || messages.length > 0 || status !== "ready" || openingSent.current) return;
    openingSent.current = true;
    sendMessage({ text: OPENING_TEXT, metadata: OPENING_METADATA });
  }, [visitor, messages.length, status, sendMessage]);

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
    openingSent.current = false;
    setIdleFeedbackAnchorId(null);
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

      {visitor === null && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <EntryScreen
            initialName={auth.firstName}
            onEnter={(name, addressForm) => writeVisitor({ name, addressForm })}
          />
        </div>
      )}

      {visitor && (
        <>
          <div
            className="min-h-0 flex-1 overflow-y-auto"
            role="log"
            aria-live="polite"
            aria-label="הודעות השיחה"
          >
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-4 py-6">
              {/* רגע לפני שהודעת הפתיחה נשלחת — במקום מסך ריק */}
              {messages.length === 0 && !error && <TypingIndicator />}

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
                  הודעה שכל תוכנה בקשת התחברות או משוב נשארת בלי בועה: יש לה כרטיס. */}
                  {/* הודעת המשתמש שמפעילה את הפתיחה מוסתרת — היא סימן, לא משהו שהיא כתבה */}
                  {!isOpeningMessage(message) &&
                    (message.role === "user" ||
                      hasVisibleText(message) ||
                      busy ||
                      !(hasLoginRequest(message) || hasFeedbackRequest(message))) && (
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
                  {message.id === feedbackAnchorId && (idleFeedbackAnchorId !== null || !busy) && (
                    <FeedbackCard
                      existingCustomer={auth.authenticated}
                      addressForm={visitor?.addressForm ?? null}
                      idle={idleFeedbackAnchorId !== null}
                    />
                  )}
                  {/* כרטיס הכותרת מעוגן להודעה שאחריה נפתח — ולא נדחף לתחתית */}
                  {showHeaderCard && message.id === headerCardAnchorId && (
                    <LoginCard onSuccess={(name) => handleLoginSuccess(name, false)} />
                  )}
                </div>
              ))}

              {status === "submitted" && <TypingIndicator />}

              {/* שאלות לדוגמה — מיד אחרי הודעת הפתיחה, עד השאלה הראשונה */}
              {!busy && messages.length === 2 && isOpeningMessage(messages[0]) && (
                <div className="bubble-in mt-1 flex flex-wrap justify-center gap-2">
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
              )}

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
        </>
      )}
    </div>
  );
}
