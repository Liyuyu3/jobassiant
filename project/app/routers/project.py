import json
import re

from fastapi import APIRouter
from sse_starlette.sse import EventSourceResponse

from app.models import ProjectOptimizeRequest, PackagedProject
from app.prompts.project import build_project_prompt
from app.services.llm import chat_completion_stream, build_content_with_images, LLMError
from app.routers.profile import candidate_profiles

router = APIRouter(prefix="/api/project", tags=["project"])


def _extract_star_summary(text: str) -> str:
    """Extract the 3-minute summary section from packaged project output."""
    # Look for section 五 (the 3-min summary)
    pattern = r"(?:#{1,3}\s*[📝五5]+[^\n]*3[^\n]*\n)([\s\S]*?)(?=#{1,3}|\Z)"
    match = re.search(pattern, text)
    if match:
        return match.group(1).strip()
    # Fallback: return last 800 chars as approximation
    return text[-800:].strip() if len(text) > 800 else text.strip()


@router.post("/optimize")
async def optimize_project(req: ProjectOptimizeRequest):
    messages = build_project_prompt(
        project_content=req.project_content,
        additional_context=req.additional_context,
    )

    if req.images:
        images = [img.dict() for img in req.images]
        last_msg = messages[-1]
        last_msg["content"] = build_content_with_images(last_msg["content"], images)

    profile_id = req.profile_id
    weakness_title = req.weakness_title or "未命名项目"

    async def generate():
        full_text = ""
        try:
            async for token in chat_completion_stream(messages, temperature=0.6, max_tokens=8192):
                full_text += token
                yield {"data": token}
            yield {"event": "done", "data": "[DONE]"}
        except LLMError as e:
            yield {"event": "error", "data": str(e)}
            return

        if not profile_id or profile_id not in candidate_profiles:
            return

        star_summary = _extract_star_summary(full_text)
        profile = candidate_profiles[profile_id]

        # Replace existing entry with same weakness_title
        profile.packaged_projects = [
            p for p in profile.packaged_projects if p.weakness_title != weakness_title
        ]
        profile.packaged_projects.append(PackagedProject(
            weakness_title=weakness_title,
            original_content=req.project_content,
            packaged_output=full_text,
            star_summary=star_summary,
        ))

        payload = json.dumps({
            "profile_id": profile_id,
            "weakness_title": weakness_title,
            "star_summary": star_summary,
        }, ensure_ascii=False)
        yield {"event": "profile", "data": payload}

    return EventSourceResponse(generate())
