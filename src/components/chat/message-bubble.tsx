import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { Sun } from "lucide-react";
import type { UIMessage } from "ai";
import { sourceHref } from "@/lib/utils";
import { BUBBLE_BREAK } from "@/lib/visitor";
import {
  citesKnowledgeDocument,
  mentionsLoginTool,
  messageText,
  sourceLine,
  stripGeneralDisclaimer,
  stripLoginToolText,
  stripSourceLine,
} from "./message-text";
import { extractSources, SourceChips } from "./sources";

/** מה הצ'אט עושה כרגע, לפי הכלי שנמצא בריצה */
function pendingLabel(message: UIMessage): string | null {
  const running = (type: string) =>
    message.parts.some(
      (p) =>
        p.type === type &&
        "state" in p &&
        (p.state === "input-streaming" || p.state === "input-available"),
    );
  if (running("tool-search_knowledge")) return "מחפש במאגר הידע…";
  if (running("tool-search_public_sources")) return "מחפש באתרים הרשמיים…";
  if (running("tool-open_public_document")) return "קורא את המסמך הרשמי…";
  return null;
}

/**
 * בקשת התחברות (כלי או אזכור בטקסט) או בקשת משוב. להודעה כזו יש כרטיס,
 * ולא חסרה תשובה — גם כשאין בה טקסט.
 */
function requestsLogin(message: UIMessage): boolean {
  return (
    message.parts.some((p) => p.type === "tool-request_login" || p.type === "tool-request_feedback") ||
    mentionsLoginTool(messageText(message))
  );
}

/**
 * תשובה שהסתיימה בלי שום טקסט.
 *
 * קורה כששרשרת הכלים מיצתה את תקרת השלבים — נצפה 08.11.2026 בשאלה על שינוי
 * 2013, אחרי חיפוש חי שנכשל ב-HTTP 418. `prepareStep` שמנטרל כלים בשלב
 * האחרון מקטין את הסיכוי אבל אינו מבטל אותו, ובלי המשפט הזה הלקוחה רואה את
 * השאלה שלה ו**שום דבר אחריה** — בלי בועה ובלי שגיאה.
 */
const EMPTY_ANSWER_FALLBACK =
  "לא הצלחתי להפיק תשובה לשאלה הזו. אפשר לנסח אותה מחדש, או לשאול אותי משהו אחר.";

/**
 * קישורים בתשובה (מסמכים רשמיים מהחיפוש החי) נפתחים בלשונית חדשה,
 * וקובצי PDF עוברים דרך /api/source כדי שייפתחו לצפייה ולא יירדו למחשב.
 */
const markdownComponents = {
  a: ({ href, children }: { href?: string; children?: ReactNode }) => (
    <a
      href={href ? sourceHref(href) : href}
      target="_blank"
      rel="noopener noreferrer nofollow"
    >
      {children}
    </a>
  ),
};

export function MessageBubble({
  message,
  knownDocuments = [],
  streaming = false,
}: {
  message: UIMessage;
  /** מסמכי השיחה לאימות שורת ה"מקור:" (ר' knowledgeDocuments ב-sources.tsx) */
  knownDocuments?: string[];
  /** ההודעה עדיין נכתבת — התגיות מחכות לסיום, יחד עם שורת המקור שמאמתת אותן */
  streaming?: boolean;
}) {
  const isUser = message.role === "user";
  // האזכור בטקסט מוסר מההצגה; הכרטיס עצמו נפתח ב-chat.tsx (ר' message-text.ts)
  const assistantText = stripLoginToolText(messageText(message));
  // שורת ה"מקור:" לא מוצגת בטקסט — המסמכים מוצגים כתגיות תחת "מקורות:" (ר'
  // stripSourceLine). האימות והתגיות עדיין נשענים עליה, ולכן היא נבדקת על
  // `assistantText` לפני ההסרה.
  // תגיות מסמכי המאגר רק כשהתשובה באמת מצטטת מסמך. בזמן ההזרמה שורת ה"מקור:"
  // עוד לא נכתבה, ולכן התגיות מופיעות עם סיום התשובה — יחד עם הציטוט עצמו.
  const sources = isUser
    ? []
    : extractSources(message, {
        knowledgeCited: !streaming && citesKnowledgeDocument(assistantText, knownDocuments),
      });
  // שורת ההבהרה ("ההסבר כאן כללי…") רק לתשובה בלי מקור (ר' stripGeneralDisclaimer)
  const hasSource = streaming ? sourceLine(assistantText) != null : sources.length > 0;
  const text = isUser
    ? messageText(message)
    : stripGeneralDisclaimer(stripSourceLine(assistantText), hasSource);

  if (isUser) {
    return (
      <div className="bubble-in flex w-full items-end justify-end gap-2">
        <div className="bubble-user max-w-[82%] rounded-[1.25rem] rounded-bl-md px-4 py-2.5 text-[15px] font-medium leading-relaxed">
          <p className="whitespace-pre-wrap break-words">{text}</p>
        </div>
      </div>
    );
  }

  // תשובה אחת יכולה להיות כמה בועות (ר' BUBBLE_BREAK) — התגיות בבועה האחרונה
  const chunks = splitBubbles(text);
  return (
    <div className="flex w-full flex-col gap-2">
      {chunks.map((chunk, i) => (
        <div key={i} className="bubble-in flex w-full items-end justify-start gap-2">
          <BotAvatar />
          <div className="bubble-bot max-w-[82%] rounded-[1.25rem] rounded-br-md px-4 py-2.5 text-[15px] leading-relaxed">
            {i === 0 && !text && pendingLabel(message) && (
              <p className="text-muted-foreground">{pendingLabel(message)}</p>
            )}
            {i === 0 && !text && !streaming && !pendingLabel(message) && !requestsLogin(message) && (
              <p>{EMPTY_ANSWER_FALLBACK}</p>
            )}
            <div className="chat-markdown">
              <ReactMarkdown components={markdownComponents}>{chunk}</ReactMarkdown>
            </div>
            {i === chunks.length - 1 && <SourceChips sources={sources} />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** פיצול לפי שורה שכל תוכנה BUBBLE_BREAK. חלקים ריקים נזרקים, אבל תמיד נשארת בועה אחת. */
function splitBubbles(text: string): string[] {
  const lines = text.split("\n");
  const chunks: string[] = [];
  let current: string[] = [];
  for (const line of lines) {
    if (line.trim() === BUBBLE_BREAK) {
      chunks.push(current.join("\n"));
      current = [];
    } else {
      current.push(line);
    }
  }
  chunks.push(current.join("\n"));
  const nonEmpty = chunks.map((c) => c.trim()).filter(Boolean);
  return nonEmpty.length > 0 ? nonEmpty : [text];
}

/** עיגול הזריחה עם השמש — מופיע ליד כל תשובה של העוזרת */
export function BotAvatar() {
  return (
    <span className="bot-avatar flex h-8 w-8 shrink-0 items-center justify-center rounded-full" aria-hidden>
      <Sun className="h-4 w-4" />
    </span>
  );
}

export function TypingIndicator() {
  return (
    <div className="bubble-in flex w-full items-end justify-start gap-2" aria-label="העוזרת מקלידה">
      <BotAvatar />
      <div className="bubble-bot rounded-[1.25rem] rounded-br-md px-4 py-3.5">
        <span className="flex gap-1">
          <span className="typing-dot h-2 w-2 rounded-full bg-primary/60" />
          <span className="typing-dot h-2 w-2 rounded-full bg-primary/60" />
          <span className="typing-dot h-2 w-2 rounded-full bg-primary/60" />
        </span>
      </div>
    </div>
  );
}
