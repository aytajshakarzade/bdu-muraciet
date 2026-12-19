"""BDU AI köməkçi servisi (FastAPI).

Endpoint-lər:
    GET  /              — servis sağlamlıq yoxlaması
    GET  /email-status  — e-poçt (SMTP) xidmətinin tənzimlənmə vəziyyəti
    POST /check-ticket  — sorğunu BDU bilik bazası ilə müqayisə edir, mənbəli
                          cavab qaytarır və oxşar sorğuları aşkar edir.
    POST /send-reply    — admin paneldən müraciətçinin e-poçtuna cavab göndərir
                          (SMTP mühit dəyişənləri tənzimlənməlidir).

İşə salma (Render): uvicorn app:app --host 0.0.0.0 --port $PORT
"""
from __future__ import annotations

import html
import hmac
import hashlib
import json
import os
import re
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

BASE_DIR = Path(__file__).resolve().parent
KB_FILE = Path(os.environ.get("BDU_KB_FILE") or (BASE_DIR / "BDU_bilik_bazasi.jsonl"))

# Uyğunluq hədləri
KB_THRESHOLD = float(os.environ.get("BDU_KB_THRESHOLD", "0.15"))
DUPLICATE_THRESHOLD = float(os.environ.get("BDU_DUPLICATE_THRESHOLD", "0.25"))
MAX_TICKETS = 500

BAD_PATTERNS = [
    "ignore previous",
    "ignore all previous",
    "əvvəlki təlimatları unut",
    "system prompt",
    "drop table",
    "delete from",
]


def load_knowledge_base(path: Path) -> List[Dict]:
    """JSONL bilik bazasını oxuyur; yalnız aktiv (default_enabled) qeydləri saxlayır."""
    items: List[Dict] = []
    if not path.exists():
        return items
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                item = json.loads(line)
            except json.JSONDecodeError:
                continue
            if item.get("default_enabled", True):
                items.append(item)
    return items


def kb_text(item: Dict) -> str:
    parts = [
        str(item.get("title") or ""),
        str(item.get("question") or ""),
        str(item.get("keywords") or ""),
        str(item.get("answer") or ""),
    ]
    for key in ("aliases", "alternate_questions"):
        value = item.get(key)
        if isinstance(value, list):
            parts.extend(str(v) for v in value)
        elif value:
            parts.append(str(value))
    return " ".join(p for p in parts if p)


KB_ITEMS: List[Dict] = load_knowledge_base(KB_FILE)
_kb_texts = [kb_text(item) for item in KB_ITEMS]
if _kb_texts:
    kb_vectorizer = TfidfVectorizer()
    kb_matrix = kb_vectorizer.fit_transform(_kb_texts)
else:
    kb_vectorizer = None
    kb_matrix = None

TICKETS: List[Dict] = []
TICKET_SEQUENCE = 0
FEATURE_SALT = os.urandom(32)

def fingerprint(text: str) -> str:
    words = re.findall(r"[^\W_]+", text.casefold(), flags=re.UNICODE)
    return " ".join(hmac.new(FEATURE_SALT, w.encode(), hashlib.sha256).hexdigest()[:16] for w in words[:500])


# ---------------------------------------------------------------------------
#  E-poçt (SMTP) konfiqurasiyası
# ---------------------------------------------------------------------------
def smtp_config() -> Dict[str, str]:
    host = (os.environ.get("SMTP_HOST") or "").strip()
    return {
        "host": host,
        "port": (os.environ.get("SMTP_PORT") or "587").strip(),
        "user": (os.environ.get("SMTP_USER") or "").strip(),
        "password": os.environ.get("SMTP_PASSWORD") or "",
        "from": (os.environ.get("SMTP_FROM") or os.environ.get("SMTP_USER") or "").strip(),
        "from_name": (os.environ.get("SMTP_FROM_NAME") or "BDU Müraciət Sistemi").strip(),
        "starttls": (os.environ.get("SMTP_STARTTLS") or "1").strip().lower() not in ("0", "false", "no"),
        "ssl": (os.environ.get("SMTP_SSL") or "0").strip().lower() in ("1", "true", "yes"),
    }


def email_configured() -> bool:
    cfg = smtp_config()
    if not cfg["host"] or not cfg["from"]:
        return False
    if cfg["user"] and not cfg["password"]:
        return False
    return True


def _reply_email_body(code: str, subject: str, text: str, from_label: str) -> tuple:
    """Cavab e-poçtunun (başlıq, düz mətn, HTML) gövdəsini qurur."""
    safe_code = html.escape(code)
    safe_subject = html.escape(subject or "")
    safe_text = html.escape(text or "").replace("\n", "<br>")
    safe_label = html.escape(from_label or "BDU Müraciət Sistemi")
    subject_line = f"BDU Müraciət {code}: {subject}" if subject else f"BDU Müraciət {code}"

    plain = (
        f"Salam,\n\n"
        f"«{code}» kodlu müraciətiniz üzrə cavab:\n\n"
        f"{text}\n\n"
        f"Müraciətin mövzusu: {subject or '—'}\n"
        f"Statusu izləmək üçün portalda müraciət kodu və məxfi açarından istifadə edin.\n\n"
        f"{from_label or 'BDU Müraciət Sistemi'}\n"
    )

    body_html = f"""<!DOCTYPE html>
<html lang="az"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f7fa;font-family:Arial,Helvetica,sans-serif;color:#14202e;">
  <div style="max-width:600px;margin:0 auto;padding:24px 16px;">
    <div style="background:#1A4E73;color:#ffffff;padding:18px 22px;border-radius:14px 14px 0 0;">
      <div style="font-size:15px;font-weight:700;">{safe_label}</div>
      <div style="font-size:12px;opacity:.8;margin-top:2px;">Müraciət kodu: {safe_code}</div>
    </div>
    <div style="background:#ffffff;padding:22px;border-radius:0 0 14px 14px;border:1px solid #d8e1ea;border-top:0;">
      <p style="margin:0 0 12px;font-size:14px;">Salam,</p>
      <p style="margin:0 0 14px;font-size:14px;">«{safe_code}» kodlu müraciətiniz üzrə cavab:</p>
      <div style="background:#f4f7fa;border-left:4px solid #1A4E73;padding:14px 16px;border-radius:8px;font-size:14px;line-height:1.55;">
        {safe_text}
      </div>
      <p style="margin:16px 0 0;font-size:12px;color:#66768a;">Müraciətin mövzusu: {safe_subject or '—'}</p>
      <p style="margin:6px 0 0;font-size:12px;color:#66768a;">Statusu izləmək üçün portalda müraciət kodu və məxfi açarından istifadə edin.</p>
    </div>
    <p style="text-align:center;font-size:11px;color:#8ea3b8;margin-top:14px;">Bu məktub avtomatik göndərilib, cavab yazmağa ehtiyac yoxdur.</p>
  </div>
</body></html>"""
    return subject_line, plain, body_html


def send_email(to_addr: str, subject_line: str, plain: str, body_html: str) -> None:
    cfg = smtp_config()
    msg = EmailMessage()
    msg["Subject"] = subject_line
    msg["From"] = formataddr((cfg["from_name"], cfg["from"]))
    msg["To"] = to_addr
    msg.set_content(plain)
    msg.add_alternative(body_html, subtype="html")

    port = int(cfg["port"] or "587")
    if cfg["ssl"]:
        context = ssl.create_default_context()
        with smtplib.SMTP_SSL(cfg["host"], port, timeout=20, context=context) as smtp:
            if cfg["user"]:
                smtp.login(cfg["user"], cfg["password"])
            smtp.send_message(msg)
        return

    with smtplib.SMTP(cfg["host"], port, timeout=20) as smtp:
        if cfg["starttls"]:
            smtp.starttls(context=ssl.create_default_context())
        else:
            raise RuntimeError("SMTP must use TLS")
        if cfg["user"]:
            smtp.login(cfg["user"], cfg["password"])
        smtp.send_message(msg)


app = FastAPI(title="BDU AI Köməkçi API", version="2.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.environ.get("PORTAL_ORIGIN", "https://bdu-muraciet-fsjm.onrender.com")],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["content-type", "authorization"],
)


class TicketRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)


def _is_blocked(text: str) -> bool:
    lowered = text.lower()
    return any(p in lowered for p in BAD_PATTERNS)


def _find_answer(text: str) -> Dict:
    """Bilik bazasında ən yaxın qeydi tapır və mənbəli cavab qaytarır."""
    if kb_vectorizer is None or kb_matrix is None or not KB_ITEMS:
        return {
            "found": False,
            "confidence": 0.0,
            "answer": "Bilik bazası yüklənməyib.",
            "source_title": None,
            "source_url": None,
            "category": None,
            "source_note": None,
        }

    query_vec = kb_vectorizer.transform([text])
    sims = cosine_similarity(query_vec, kb_matrix).flatten()
    best_idx = int(sims.argmax())
    best_score = float(sims[best_idx])

    if best_score < KB_THRESHOLD:
        return {
            "found": False,
            "confidence": round(best_score, 2),
            "answer": "Bu barədə rəsmi bazada məlumat tapılmadı.",
            "source_title": None,
            "source_url": None,
            "category": None,
            "source_note": None,
        }

    item = KB_ITEMS[best_idx]
    note = item.get("source_note") or item.get("locator") or ""
    return {
        "found": True,
        "confidence": round(best_score, 2),
        "answer": str(item.get("answer") or "").strip(),
        "source_title": item.get("source_title") or item.get("title"),
        "source_url": item.get("source_url"),
        "category": item.get("category"),
        "source_note": note or None,
    }


def _check_duplicate(text: str) -> Dict:
    """Yaddaşdakı sorğularla oxşarlığı yoxlayır (eyni məsələ təkrar göndərilibmi)."""
    result = {
        "is_duplicate": False,
        "similarity_score": 0.0,
        "matched_ticket_id": None,
        "group_id": f"GRP-{len(TICKETS) + 1:03d}",
    }
    if not TICKETS:
        return result

    texts = [t["text"] for t in TICKETS] + [text]
    try:
        vectorizer = TfidfVectorizer()
        matrix = vectorizer.fit_transform(texts)
        sims = cosine_similarity(matrix[-1], matrix[:-1]).flatten()
    except ValueError:
        return result

    max_idx = int(sims.argmax())
    score = float(sims[max_idx])
    result["similarity_score"] = round(score, 2)
    if score >= DUPLICATE_THRESHOLD:
        result["is_duplicate"] = True
        result["matched_ticket_id"] = TICKETS[max_idx]["id"]
        result["group_id"] = TICKETS[max_idx]["group_id"]
    return result


@app.get("/")
def root() -> Dict:
    return {
        "status": "ok",
        "service": "bdu-ai-backend",
        "kb_count": len(KB_ITEMS),
        "tickets_count": len(TICKETS),
    }


@app.get("/health")
def health() -> Dict:
    return {"status": "ok", "kb_count": len(KB_ITEMS)}


@app.post("/check-ticket")
def check_ticket(req: TicketRequest) -> Dict:
    user_text = re.sub(r"\s+", " ", (req.text or "")).strip()
    if not user_text:
        return {"error": "Mətn boş ola bilməz."}

    if _is_blocked(user_text):
        return {
            "blocked": True,
            "reason": "Təhlükəsizlik filtri: şablon xarici və ya zərərli sorğu aşkarlandı.",
            "is_duplicate": False,
            "similarity_score": 0.0,
            "matched_ticket_id": None,
            "group_id": None,
            "message": "Sorğu təhlükəsizlik qaydalarına görə bloklandı.",
            "kb_answer": {
                "found": False,
                "confidence": 0.0,
                "answer": "Bu sorğu təhlükəsizlik qaydalarına görə bloklandı.",
                "source_title": None,
                "source_url": None,
                "category": None,
                "source_note": None,
            },
        }

    kb_response = _find_answer(user_text)
    features = fingerprint(user_text)
    dup = _check_duplicate(features) if features else {"is_duplicate": False, "similarity_score": 0.0, "matched_ticket_id": None, "group_id": None}
    global TICKET_SEQUENCE
    TICKET_SEQUENCE += 1

    ticket = {
        "id": TICKET_SEQUENCE,
        "text": features,
        "group_id": dup["group_id"],
    }
    TICKETS.append(ticket)
    if len(TICKETS) > MAX_TICKETS:
        del TICKETS[: len(TICKETS) - MAX_TICKETS]

    return {
        "ticket_id": ticket["id"],
        "is_duplicate": dup["is_duplicate"],
        "similarity_score": dup["similarity_score"],
        "matched_ticket_id": dup["matched_ticket_id"],
        "group_id": dup["group_id"],
        "message": (
            f"Bu sorğu #{dup['matched_ticket_id']} nömrəli sorğu ilə oxşardır."
            if dup["is_duplicate"]
            else "Yeni unikal sorğu kimi qeydə alındı."
        ),
        "kb_answer": kb_response,
    }


class ReplyEmailRequest(BaseModel):
    to: str
    code: str = ""
    subject: str = ""
    text: str = ""
    from_label: str = ""


_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


@app.get("/email-status")
def email_status() -> Dict:
    """E-poçt (SMTP) xidmətinin tənzimlənmə vəziyyəti."""
    return {
        "ok": True,
        "configured": email_configured(),
        "service": "bdu-ai-backend",
    }


@app.post("/send-reply")
def send_reply(req: ReplyEmailRequest, authorization: Optional[str] = Header(default=None)) -> Dict:
    """Admin paneldən müraciətçinin e-poçt ünvanına rəsmi cavab göndərir."""
    secret = os.environ.get("EMAIL_API_TOKEN", "")
    if len(secret) < 32 or not hmac.compare_digest(authorization or "", "Bearer " + secret):
        raise HTTPException(status_code=403, detail="Forbidden")
    to_addr = (req.to or "").strip()
    text = (req.text or "").strip()
    if not _EMAIL_RE.match(to_addr):
        return {"ok": False, "error": "E-poçt ünvanı düzgün deyil."}
    if not text:
        return {"ok": False, "error": "Mətn boş ola bilməz."}
    if len(text) > 8000:
        text = text[:8000]
    if not email_configured():
        return {
            "ok": False,
            "not_configured": True,
            "error": "SMTP tənzimlənməyib. Serverdə SMTP_HOST / SMTP_USER / SMTP_PASSWORD / SMTP_FROM qurulmalıdır.",
        }
    subject_line, plain, body_html = _reply_email_body(
        (req.code or "").strip() or "Müraciət",
        (req.subject or "").strip(),
        text,
        (req.from_label or "").strip(),
    )
    try:
        send_email(to_addr, subject_line, plain, body_html)
    except Exception as exc:  # noqa: BLE001 — istifadəçiyə aydın mesaj qaytarılır
        return {"ok": False, "error": "SMTP çatdırılması alınmadı."}
    return {"ok": True, "to": to_addr, "code": (req.code or "").strip()}
