import json

from fastapi import APIRouter
from sse_starlette.sse import EventSourceResponse

from app.models import ResumeOptimizeRequest
from app.prompts.resume import build_resume_prompt, build_weakness_extraction_prompt
from app.services.llm import chat_completion_stream, chat_completion, build_content_with_images, LLMError
from app.routers.profile import candidate_profiles
from app.models import CandidateProfile, WeakStory

router = APIRouter(prefix="/api/resume", tags=["resume"])


@router.post("/optimize")
async def optimize_resume(req: ResumeOptimizeRequest):
    messages = build_resume_prompt(
        resume_content=req.resume_content,
        target_company=req.target_company,
        jd_content=req.jd_content,
    )

    if req.images:
        images = [img.dict() for img in req.images]
        last_msg = messages[-1]
        last_msg["content"] = build_content_with_images(last_msg["content"], images)

    # Create or retrieve profile
    profile_id = req.profile_id
    if not profile_id:
        profile = CandidateProfile.create(
            resume_content=req.resume_content,
            target_company=req.target_company,
            jd_content=req.jd_content,
        )
        candidate_profiles[profile.profile_id] = profile
        profile_id = profile.profile_id
    else:
        profile = candidate_profiles.get(profile_id)
        if profile:
            profile.resume_content = req.resume_content
            profile.target_company = req.target_company
            profile.jd_content = req.jd_content

    async def generate():
        full_text = ""
        try:
            async for token in chat_completion_stream(messages, temperature=0.5):
                full_text += token
                yield {"data": token}
            yield {"event": "done", "data": "[DONE]"}
        except LLMError as e:
            yield {"event": "error", "data": str(e)}
            return

        # After streaming, extract weaknesses via a separate LLM call
        try:
            extraction_messages = build_weakness_extraction_prompt(full_text)
            raw = await chat_completion(extraction_messages, temperature=0.2)
            # Parse JSON from LLM response
            start = raw.find("[")
            end = raw.rfind("]") + 1
            if start >= 0 and end > start:
                items = json.loads(raw[start:end])
                weak_stories = [
                    WeakStory(
                        title=item.get("title", "未命名经历"),
                        reason=item.get("reason", ""),
                        suggestion=item.get("suggestion", ""),
                    )
                    for item in items if isinstance(item, dict)
                ]
                if profile_id in candidate_profiles:
                    candidate_profiles[profile_id].weak_stories = weak_stories
                payload = json.dumps({
                    "profile_id": profile_id,
                    "weak_stories": [w.dict() for w in weak_stories],
                }, ensure_ascii=False)
                yield {"event": "profile", "data": payload}
        except Exception:
            # Weakness extraction failure is non-fatal; still emit profile_id
            yield {"event": "profile", "data": json.dumps({"profile_id": profile_id, "weak_stories": []}, ensure_ascii=False)}

    return EventSourceResponse(generate())
