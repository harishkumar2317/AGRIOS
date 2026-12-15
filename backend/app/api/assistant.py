"""Multi-agent AI farm assistant.

Orchestrates specialist agents (crop health, weather, irrigation, fertilizer,
market, finance) over real AgriOS data. Uses Gemini for natural-language
synthesis when GEMINI_API_KEY is configured; otherwise falls back to a
deterministic rules engine that is still grounded in real data.

The response always names which agents ran and which data they used.
"""
from __future__ import annotations

import json
import logging
import re
import uuid
from datetime import datetime, date
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.entities import (
    AIConversation, AgentResult, Crop, DiseaseScan, Farm,
    FertilizerPlan, IrrigationLog, SoilRecord,
)
from app.services.weather_service import get_current, get_forecast
from app.services.market_service import get_prices as get_market_prices, get_compare as compare_markets
from app.services.finance_service import summary as finance_summary

log = logging.getLogger("agrios.assistant")
router = APIRouter(prefix='/assistant')

# ---------- intent detection ----------

_INTENTS = {
    "crop_health": [r" disease| pest| leaf| blight| spot| wilt| rot| infection| crop health| scan| yellow| brown|பூச்சி|நோய்|இலை"],
    "weather": [r" weather| rain| forecast| temperature| wind| humidity| storm| climate|வானிலை|மழை|வெப்ப"],
    "irrigation": [r" irrigat| water| moisture| drip| sprinkler| தண்ண|நீர்ப்பாசன|ஈரப்பத"],
    "fertilizer": [r" fertiliz| nutrient| npk| urea| dap| manure| soil ph| nitrogen| phosphorus| potassium|உரம்|தழைச்சத்து"],
    "market": [r" price| market| sell| mandi| rate| விலை|சந்தை|விற்"],
    "finance": [r" expense| income| profit| loss| cost| spend| money| revenue| sale|செலவு|வருமான|லாப"],
}

def _detect_intents(message: str) -> list[str]:
    m = " " + message.lower()
    hits = [name for name, pats in _INTENTS.items() if any(re.search(p, m) for p in pats)]
    return hits or ["general"]


def _default_farm(db: Session, farm_id: Optional[int]) -> Optional[Farm]:
    if farm_id is not None:
        return db.query(Farm).filter(Farm.id == farm_id).first()
    return db.query(Farm).filter(Farm.is_default == True).first() or db.query(Farm).order_by(Farm.id.asc()).first()  # noqa: E712


# ---------- specialist agents (real data) ----------

def _agent_crop_health(db: Session, farm: Farm) -> dict:
    scans = (
        db.query(DiseaseScan).filter(DiseaseScan.farm_id == farm.id)
        .order_by(desc(DiseaseScan.created_at)).limit(5).all()
    )
    crops = db.query(Crop).filter(Crop.farm_id == farm.id).all()
    bad = [s for s in scans if s.is_healthy is False]
    latest = scans[0] if scans else None
    summary_parts = []
    if latest:
        summary_parts.append(f"Latest scan: {latest.prediction} ({round((latest.confidence or 0)*100)}% confidence).")
    if bad:
        summary_parts.append(f"{len(bad)} of the last {len(scans)} scans flagged an issue.")
    healthy_counts = {}
    for c in crops:
        k = (c.health_status or "unknown").lower()
        healthy_counts[k] = healthy_counts.get(k, 0) + 1
    if healthy_counts:
        summary_parts.append("Crop health: " + ", ".join(f"{v} {k}" for k, v in healthy_counts.items()) + ".")
    if not summary_parts:
        summary_parts.append("No disease scans recorded yet for this farm.")
    return {
        "name": "crop_health_agent",
        "status": "ok",
        "summary": " ".join(summary_parts),
        "data": {
            "latest_scan": {
                "prediction": latest.prediction, "confidence": latest.confidence,
                "is_healthy": latest.is_healthy, "created_at": latest.created_at.isoformat() if latest and latest.created_at else None,
            } if latest else None,
            "health_counts": healthy_counts,
            "scan_count": len(scans),
        },
        "refs": [{"label": "Disease scans", "value": f"{len(scans)} recent scans", "source": "disease_scans table"}],
    }


def _agent_weather(db: Session, farm: Farm) -> dict:
    try:
        current_obj = get_current(db, farm)
        current = current_obj.model_dump() if hasattr(current_obj, 'model_dump') else dict(current_obj)
        fc_obj = get_forecast(db, farm, days=3)
        fc = fc_obj.model_dump() if hasattr(fc_obj, 'model_dump') else dict(fc_obj)
        today_raw = (fc.get('days') or [{}])[0]
        today = today_raw.model_dump() if hasattr(today_raw, 'model_dump') else (dict(today_raw) if not isinstance(today_raw, dict) else today_raw)
        summary = (
            f"{current.get('temperature_c')}°C, {current.get('weather_description')}. "
            f"Humidity {current.get('humidity_percent')}%, rain probability today {today.get('precipitation_probability_max', 'n/a')}%."
        )
        return {
            "name": "weather_agent", "status": "ok", "summary": summary,
            "data": {"current": current, "today_forecast": today, "source": current.get("source"), "is_live": current.get("is_live")},
            "refs": [{"label": "Current weather", "value": f"{current.get('temperature_c')}°C", "source": current.get("source", "Open-Meteo")}],
        }
    except Exception as exc:
        return {"name": "weather_agent", "status": "unavailable", "summary": f"Weather data unavailable ({exc})", "data": {}, "refs": []}


def _agent_irrigation(db: Session, farm: Farm) -> dict:
    soil = db.query(SoilRecord).filter(SoilRecord.farm_id == farm.id).order_by(desc(SoilRecord.recorded_on)).first()
    last = db.query(IrrigationLog).filter(IrrigationLog.farm_id == farm.id).order_by(desc(IrrigationLog.created_at)).first()
    parts = []
    if soil and soil.moisture_percent is not None:
        parts.append(f"Latest soil moisture {soil.moisture_percent}% ({soil.moisture_source or 'recorded'}, {soil.recorded_on}).")
    else:
        parts.append("No soil moisture record found.")
    if last:
        parts.append(f"Last irrigation recommendation: {last.recommendation} ({last.created_at.date() if last.created_at else ''}).")
    return {
        "name": "irrigation_agent", "status": "ok", "summary": " ".join(parts),
        "data": {"soil_moisture_percent": soil.moisture_percent if soil else None, "moisture_source": soil.moisture_source if soil else None, "last_recommendation": last.recommendation if last else None},
        "refs": [{"label": "Soil moisture", "value": f"{soil.moisture_percent}%" if soil and soil.moisture_percent is not None else "not recorded", "source": f"Soil record {soil.recorded_on}" if soil else "no record"}],
    }


def _agent_fertilizer(db: Session, farm: Farm) -> dict:
    plan = db.query(FertilizerPlan).filter(FertilizerPlan.farm_id == farm.id).order_by(desc(FertilizerPlan.created_at)).first()
    soil = db.query(SoilRecord).filter(SoilRecord.farm_id == farm.id).order_by(desc(SoilRecord.recorded_on)).first()
    parts = []
    if soil:
        parts.append(f"Latest soil: pH {soil.ph}, N {soil.nitrogen}, P {soil.phosphorus}, K {soil.potassium} (kg/ha).")
    if plan:
        parts.append(f"Latest plan: {plan.crop_name} ({plan.growth_stage}) — {plan.source[:60]}...")
    if not parts:
        parts.append("No soil record or fertilizer plan found. Add a soil test to get a recommendation.")
    return {
        "name": "fertilizer_agent", "status": "ok", "summary": " ".join(parts),
        "data": {"latest_plan": {"crop_name": plan.crop_name, "growth_stage": plan.growth_stage, "created_at": plan.created_at.isoformat() if plan and plan.created_at else None} if plan else None,
                 "soil": {"ph": soil.ph, "nitrogen": soil.nitrogen, "phosphorus": soil.phosphorus, "potassium": soil.potassium} if soil else None},
        "refs": [{"label": "Soil test", "value": f"pH {soil.ph}" if soil and soil.ph is not None else "not recorded", "source": f"Soil record {soil.recorded_on}" if soil else "no record"}],
    }


def _agent_market(db: Session, farm: Farm, message: str) -> dict:
    # try to pick a commodity mentioned in message or from farm crops
    commodity = None
    for name in ["tomato", "onion", "brinjal", "chilli", "rice", "banana", "cotton", "groundnut", "maize"]:
        if name in message.lower():
            commodity = name.capitalize()
            break
    if not commodity:
        crop = db.query(Crop).filter(Crop.farm_id == farm.id).first()
        commodity = crop.name.split()[0] if crop else "Tomato"
    try:
        prices_obj = get_market_prices(db, commodity=commodity, state="Tamil Nadu", days=30)
        prices = prices_obj.model_dump() if hasattr(prices_obj, 'model_dump') else prices_obj
        s = prices.get("summary") or {}
        if hasattr(s, 'model_dump'): s = s.model_dump()
        summary = f"{commodity} in Tamil Nadu: avg modal ₹{s.get('avg_modal_price')}/qtl ({s.get('min_price')}–{s.get('max_price')}). Change {s.get('price_change_percent')}%."
        if prices.get("is_sample"):
            summary += " (sample data — configure DATAGOVIN_API_KEY for live prices.)"
        return {
            "name": "market_agent", "status": "ok", "summary": summary,
            "data": {"commodity": commodity, "summary": s, "is_sample": prices.get("is_sample"), "source": prices.get("source")},
            "refs": [{"label": f"{commodity} price", "value": f"₹{s.get('avg_modal_price')}/qtl avg", "source": prices.get("source", "market_prices")}],
        }
    except Exception as exc:
        return {"name": "market_agent", "status": "unavailable", "summary": f"Market data unavailable ({exc})", "data": {}, "refs": []}


def _agent_finance(db: Session, farm: Farm) -> dict:
    try:
        s_obj = finance_summary(db, farm_id=farm.id); s = s_obj.model_dump() if hasattr(s_obj,'model_dump') else s_obj
        summary = f"Total income ₹{s['total_income']:.0f}, expenses ₹{s['total_expenses']:.0f}, net profit ₹{s['net_profit']:.0f}."
        return {
            "name": "finance_agent", "status": "ok", "summary": summary,
            "data": {"total_income": s["total_income"], "total_expenses": s["total_expenses"], "net_profit": s["net_profit"]},
            "refs": [{"label": "Farm finance", "value": f"Net ₹{s['net_profit']:.0f}", "source": "expenses/sales/harvests records"}],
        }
    except Exception as exc:
        return {"name": "finance_agent", "status": "unavailable", "summary": f"Finance data unavailable ({exc})", "data": {}, "refs": []}


# ---------- synthesis ----------

def _agent_general(db: Session, farm: Farm) -> dict:
    crops = db.query(Crop).filter(Crop.farm_id == farm.id).count()
    return {
        "name": "farm_overview_agent",
        "status": "ok",
        "summary": f"Farm '{farm.name}' has {crops} crop(s) on record. Ask about weather, irrigation, fertilizer, disease, market prices, or finance for grounded advice.",
        "data": {"farm": farm.name, "crop_count": crops},
        "data_refs": [{"type": "farm", "id": farm.id}],
        "suggestions": [
            {"label": "Check weather", "href": "/weather"},
            {"label": "Open irrigation", "href": "/irrigation"},
            {"label": "View market prices", "href": "/market"},
        ],
    }


AGENT_BUILDERS = {
    "crop_health": lambda farm, body, db: _agent_crop_health(db, farm),
    "weather": lambda farm, body, db: _agent_weather(db, farm),
    "irrigation": lambda farm, body, db: _agent_irrigation(db, farm),
    "fertilizer": lambda farm, body, db: _agent_fertilizer(db, farm),
    "market": lambda farm, body, db: _agent_market(db, farm, (body.get("message") or "")),
    "finance": lambda farm, body, db: _agent_finance(db, farm),
    "general": lambda farm, body, db: _agent_general(db, farm),
}


def _gemini_reply(message: str, agent_blocks: list[dict], language: str) -> Optional[str]:
    key = (settings.gemini_api_key or "").strip()
    if not key:
        return None
    try:
        from google import genai
        client = genai.Client(api_key=key)
        context = json.dumps([{k: v for k, v in a.items() if k != "data"} for a in agent_blocks], ensure_ascii=False)
        prompt = (
            "You are AgriOS, an agricultural assistant for Indian farmers. "
            "Answer the user's question using ONLY the agent data below. Be practical, honest, and safe. "
            "If data is missing or sample, say so. Never invent sensor readings or prices. "
            "Always recommend confirming pesticide/fertilizer doses with a local agronomist. "
            f"Reply in {'Tamil' if language == 'ta' else 'English'}.\n\n"
            f"Agent data:\n{context}\n\nUser question: {message}"
        )
        resp = client.models.generate_content(model=getattr(settings, "gemini_model", "gemini-2.0-flash"), contents=prompt)
        text = getattr(resp, "text", None) or ""
        return text.strip() or None
    except Exception as exc:
        log.warning("Gemini call failed, falling back to rules: %s", exc)
        return None


def _rules_reply(message: str, agent_blocks: list[dict], language: str) -> str:
    lines = []
    for a in agent_blocks:
        if a.get("status") == "ok":
            lines.append(f"• {a['name'].replace('_', ' ').title()}: {a['summary']}")
        elif a.get("status") == "unavailable":
            lines.append(f"• {a['name'].replace('_', ' ').title()}: {a['summary']}")
    if not lines:
        lines.append("I couldn't find relevant farm data for this question. Try adding crops, soil records, or asking about weather/market/finance.")
    lines.append("")
    lines.append("Note: This answer is based on your AgriOS farm records and live/cached services. Confirm any chemical or irrigation action with a local agronomist/extension officer.")
    return "\n".join(lines)



# ---------- endpoints ----------

def _json_safe(value):
    from datetime import datetime as _dt, date as _d
    import decimal
    if isinstance(value, (_dt, _d)):
        return value.isoformat()
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, dict):
        return {str(k): _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_json_safe(v) for v in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)


def _build_reply(farm: Farm, body: dict, db: Session) -> dict:
    message = (body.get("message") or "").strip()
    if not message:
        raise HTTPException(status_code=400, detail="message is required")
    language = (body.get("language") or "en").lower()
    session_id = body.get("session_id") or uuid.uuid4().hex
    intents = _detect_intents(message)
    agent_blocks = []
    for intent in intents:
        try:
            block = AGENT_BUILDERS[intent](farm, body, db)
        except Exception as e:
            log.exception("agent %s failed", intent)
            block = {"name": intent + "_agent", "status": "error", "summary": f"Agent error: {e}", "data": {}, "data_refs": [], "suggestions": []}
        agent_blocks.append(block)

    gemini_text = _gemini_reply(message, agent_blocks, language)
    if gemini_text:
        reply, engine = gemini_text, "gemini"
    else:
        reply, engine = _rules_reply(message, agent_blocks, language), "rules" 

    data_refs = []
    for a in agent_blocks:
        data_refs.extend(a.get("data_refs", []))
    seen = set(); deduped = []
    for r in data_refs:
        k = str(r.get("type")) + ":" + str(r.get("id"))
        if k in seen:
            continue
        seen.add(k); deduped.append(r)
    data_refs = _json_safe(deduped[:8])

    suggestions = []
    for a in agent_blocks:
        for sg in a.get("suggestions", []):
            if isinstance(sg, dict):
                sg = {**sg, "href": sg.get("href") or _intent_href(intent)}
            if sg not in suggestions:
                suggestions.append(sg)
    # normalize suggestions to objects with href/label
    norm_suggestions = []
    for sg in suggestions[:5]:
        if isinstance(sg, dict):
            norm_suggestions.append({"label": sg.get("label") or "Open", "href": sg.get("href") or "/dashboard", "reason": sg.get("reason")})
        else:
            norm_suggestions.append({"label": str(sg), "href": "/dashboard"})

    agents_used = _json_safe([{"name": a["name"], "status": a.get("status", "ok"), "summary": a.get("summary")} for a in agent_blocks])
    agent_payloads = _json_safe(agent_blocks)
    intent_names = _json_safe(intents)
    safe_agent_name_list = [a.get("name") for a in agent_blocks]

    now = datetime.utcnow()
    conv_user = AIConversation(
        session_id=session_id, farm_id=farm.id if farm.id else None,
        role="user", message=message, language=language,
        intent=",".join([str(i) for i in intents]), agents_used=safe_agent_name_list,
        data_references=data_refs, engine=engine,
    )
    conv_assistant = AIConversation(
        session_id=session_id, farm_id=farm.id if farm.id else None,
        role="assistant", message=reply, language=language,
        intent=",".join([str(i) for i in intents]), agents_used=safe_agent_name_list,
        data_references=data_refs, engine=engine,
    )
    db.add(conv_user)
    db.add(conv_assistant)
    db.flush()
    for a, payload in zip(agent_blocks, agent_payloads):
        payload_data = payload.get("data") if isinstance(payload, dict) else payload
        db.add(AgentResult(conversation_id=conv_assistant.id, session_id=session_id, agent_name=a.get("name","agent"), status=a.get("status","ok"), payload=_json_safe({"summary": a.get("summary"), "data": payload_data})))
    db.commit()
    db.refresh(conv_assistant)

    return {
        "session_id": session_id,
        "reply": reply,
        "engine": engine,
        "language": language,
        "intents": intent_names,
        "data_references": data_refs,
        "agents_used": agents_used,
        "suggested_actions": norm_suggestions,
        "requires_human_confirmation": True,
        "created_at": conv_assistant.created_at.isoformat() if conv_assistant.created_at else now.isoformat(),
        "safety_note": "Guidance is advisory. Confirm with a local agronomist/officer before field action. Any physical irrigation/chemical action requires human confirmation.",
    }


def _intent_href(intent: str) -> str:
    return {
        "weather": "/weather", "market": "/market", "finance": "/finance",
        "irrigation": "/irrigation", "fertilizer": "/fertilizer", "disease": "/disease",
    }.get(intent, "/dashboard")


@router.post("/chat")
def chat(body: dict[str, Any], db: Session = Depends(get_db)) -> dict:
    farm_id = body.get("farm_id")
    farm = _default_farm(db, farm_id)
    if not farm:
        raise HTTPException(status_code=404, detail="No farm found. Create/select a farm first.")
    return _build_reply(farm, body, db)


@router.get("/sessions")
def sessions(farm_id: Optional[int] = None, limit: int = 20, db: Session = Depends(get_db)):
    q = db.query(AIConversation).filter(AIConversation.role == "assistant")
    if farm_id:
        q = q.filter(AIConversation.farm_id == farm_id)
    rows = q.order_by(AIConversation.created_at.desc()).limit(200).all()
    seen = {}
    for r in rows:
        if r.session_id in seen:
            continue
        seen[r.session_id] = {
            "session_id": r.session_id,
            "farm_id": r.farm_id,
            "last_message": (r.message or "")[:140],
            "engine": r.engine,
            "updated_at": r.created_at.isoformat() if r.created_at else None,
        }
    out = list(seen.values())
    out.sort(key=lambda x: x.get("updated_at") or "", reverse=True)
    return out[: max(1, min(limit, 100))]


@router.get("/history/{session_id}")
def history(session_id: str, db: Session = Depends(get_db)):
    rows = (
        db.query(AIConversation)
        .filter(AIConversation.session_id == session_id)
        .order_by(AIConversation.created_at.asc())
        .limit(200)
        .all()
    )
    return [
        {
            "id": r.id,
            "session_id": r.session_id,
            "role": r.role,
            "message": r.message,
            "language": r.language,
            "intent": r.intent,
            "engine": r.engine,
            "data_references": _json_safe(r.data_references or []),
            "agents_used": _json_safe(r.agents_used or []),
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.delete("/sessions/{session_id}")
def delete_session(session_id: str, db: Session = Depends(get_db)):
    db.query(AgentResult).filter(AgentResult.session_id == session_id).delete(synchronize_session=False)
    db.query(AIConversation).filter(AIConversation.session_id == session_id).delete(synchronize_session=False)
    db.commit()
    return {"ok": True}


@router.post("/action-plan")
def action_plan(body: dict[str, Any], db: Session = Depends(get_db)) -> dict:
    farm_id = body.get("farm_id")
    farm = _default_farm(db, farm_id)
    if not farm:
        raise HTTPException(status_code=404, detail="No farm found")
    crops = db.query(Crop).filter(Crop.farm_id == farm.id).all()
    actions = []
    for c in crops[:5]:
        actions.append(f"Check {c.name} ({getattr(c,'growth_stage',None) or 'active'}) for water stress and pests.")
    actions.append("Review weather forecast before irrigation or spraying.")
    actions.append("Log expenses/sales in Farm Finance.")
    return {
        "farm_id": farm.id,
        "generated_at": datetime.utcnow().isoformat(),
        "source": "rule_engine",
        "actions": actions,
        "requires_human_confirmation": True,
    }
