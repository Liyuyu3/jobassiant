import json
import re
import uuid
from typing import Dict, List

from fastapi import APIRouter, HTTPException
from sse_starlette.sse import EventSourceResponse

from app.models import InterviewStartRequest, InterviewChatRequest, InterviewEndRequest
from app.prompts.interview import (
    build_interview_system_prompt,
    INTERVIEW_FOLLOWUP_PROMPT,
    INTERVIEW_SUMMARY_PROMPT,
    COMPANY_PROFILES,
)
from app.services.llm import chat_completion_stream, build_content_with_images, LLMError
from app.routers.profile import candidate_profiles

router = APIRouter(prefix="/api/interview", tags=["interview"])

interview_sessions: Dict[str, List[dict]] = {}
# Maps session_id -> profile_id for post-interview marking
session_profiles: Dict[str, str] = {}


@router.get("/companies")
async def get_companies():
    return [
        {"id": k, "name": v["name"], "focus": v["focus"]}
        for k, v in COMPANY_PROFILES.items()
    ]


def _build_profile_context(profile_id: str) -> str:
    """Build extra system context from profile's packaged projects and weak stories."""
    profile = candidate_profiles.get(profile_id)
    if not profile:
        return ""

    parts = []

    if profile.packaged_projects:
        parts.append("## 候选人已包装的结构化项目（请基于这些内容提问，比原始简历更深入）")
        for p in profile.packaged_projects:
            parts.append(f"\n### 项目：{p.weakness_title}\n{p.star_summary}")

    if profile.weak_stories:
        weak_titles = "、".join(w.title for w in profile.weak_stories)
        reasons = "\n".join(f"- {w.title}：{w.reason}" for w in profile.weak_stories)
        parts.append(
            f"\n## 重点追问的薄弱经历（简历优化分析已识别以下经历准备不足，请在面试中重点深挖）\n"
            f"{reasons}\n\n"
            f"对于以上经历，请至少追问4层深度，不要轻易放过表面答案。"
        )

    return "\n\n".join(parts)


def _extract_weak_story_titles_from_report(report_text: str, profile_id: str) -> List[str]:
    """Parse interview report to find stories that couldn't withstand probing."""
    profile = candidate_profiles.get(profile_id)
    if not profile:
        return []

    known_titles = [p.weakness_title for p in profile.packaged_projects]
    if not known_titles:
        return []

    # Find the "经不起追问" section
    section_match = re.search(
        r"经不起追问[^\n]*\n([\s\S]*?)(?=###|\Z)", report_text
    )
    if not section_match:
        return []

    section = section_match.group(1)
    matched = [title for title in known_titles if title in section]
    return matched


@router.post("/start")
async def start_interview(req: InterviewStartRequest):
    session_id = str(uuid.uuid4())

    resume_text = req.resume_content
    images_for_system = None

    # Load from profile if provided
    profile_id = req.profile_id
    if profile_id and profile_id in candidate_profiles:
        profile = candidate_profiles[profile_id]
        if not resume_text:
            resume_text = profile.resume_content
        session_profiles[session_id] = profile_id

    if req.images:
        resume_text = (resume_text or "") + "\n\n（候选人还提供了图片形式的简历/项目信息，请参考图片内容）"
        images_for_system = [img.dict() for img in req.images]

    system_prompt = build_interview_system_prompt(
        company=req.company,
        jd_requirements=req.jd_requirements,
        resume_content=resume_text,
        stress_mode=req.stress_mode,
    )

    # Inject profile context (structured projects + weak stories)
    if profile_id:
        extra = _build_profile_context(profile_id)
        if extra:
            system_prompt = system_prompt + "\n\n" + extra

    messages = [{"role": "system", "content": system_prompt}]

    if images_for_system:
        content = build_content_with_images(
            "请开始面试。以下是候选人提供的图片资料，请先阅读理解。",
            images_for_system,
        )
        messages.append({"role": "user", "content": content})

    interview_sessions[session_id] = messages

    async def generate():
        yield {"event": "session", "data": session_id}
        try:
            full_response = ""
            async for token in chat_completion_stream(messages):
                full_response += token
                yield {"data": token}
            messages.append({"role": "assistant", "content": full_response})
            yield {"event": "done", "data": "[DONE]"}
        except LLMError as e:
            yield {"event": "error", "data": str(e)}

    return EventSourceResponse(generate())


@router.post("/chat")
async def chat_interview(req: InterviewChatRequest):
    messages = interview_sessions.get(req.session_id)
    if not messages:
        raise HTTPException(status_code=404, detail="面试会话不存在")

    images = [img.dict() for img in req.images] if req.images else None
    content = build_content_with_images(req.message, images)
    messages.append({"role": "user", "content": content})
    messages.append({"role": "system", "content": INTERVIEW_FOLLOWUP_PROMPT})

    async def generate():
        try:
            full_response = ""
            async for token in chat_completion_stream(messages):
                full_response += token
                yield {"data": token}
            messages.pop()
            messages.append({"role": "assistant", "content": full_response})
            yield {"event": "done", "data": "[DONE]"}
        except LLMError as e:
            messages.pop()
            messages.pop()
            yield {"event": "error", "data": str(e)}

    return EventSourceResponse(generate())


@router.post("/end")
async def end_interview(req: InterviewEndRequest):
    messages = interview_sessions.get(req.session_id)
    if not messages:
        raise HTTPException(status_code=404, detail="面试会话不存在")

    messages.append({"role": "user", "content": "面试结束了，请给我一份详细的评估报告。"})
    messages.append({"role": "system", "content": INTERVIEW_SUMMARY_PROMPT})

    profile_id = session_profiles.get(req.session_id)

    async def generate():
        full_response = ""
        try:
            async for token in chat_completion_stream(messages, temperature=0.5):
                full_response += token
                yield {"data": token}
            yield {"event": "done", "data": "[DONE]"}
        except LLMError as e:
            messages.pop()
            messages.pop()
            yield {"event": "error", "data": str(e)}
            return

        # Mark weak stories back to profile
        if profile_id and profile_id in candidate_profiles:
            weak_titles = _extract_weak_story_titles_from_report(full_response, profile_id)
            if weak_titles:
                for project in candidate_profiles[profile_id].packaged_projects:
                    if project.weakness_title in weak_titles:
                        project.needs_reinforce = True
                payload = json.dumps({
                    "profile_id": profile_id,
                    "needs_reinforce": weak_titles,
                }, ensure_ascii=False)
                yield {"event": "reinforce", "data": payload}

        if req.session_id in interview_sessions:
            del interview_sessions[req.session_id]
        if req.session_id in session_profiles:
            del session_profiles[req.session_id]

    return EventSourceResponse(generate())
