import time
from typing import List, Optional
from pydantic import BaseModel


class ImageData(BaseModel):
    base64: str
    media_type: str


class WeakStory(BaseModel):
    title: str          # 薄弱经历标题（简历中的段落名）
    reason: str         # 为什么薄弱
    suggestion: str     # 建议如何补强


class PackagedProject(BaseModel):
    weakness_title: str      # 关联的薄弱经历标题
    original_content: str    # 用户输入的原始项目素材
    packaged_output: str     # 项目包装的完整输出
    star_summary: str        # 3分钟精华版（用于写回简历）
    needs_reinforce: bool = False   # 面试中被标记为需补强


class CandidateProfile(BaseModel):
    profile_id: str
    resume_content: str = ""
    target_company: str = ""
    jd_content: str = ""
    weak_stories: List[WeakStory] = []
    packaged_projects: List[PackagedProject] = []
    created_at: float = 0.0

    @classmethod
    def create(cls, resume_content: str, target_company: str = "", jd_content: str = "") -> "CandidateProfile":
        import uuid
        return cls(
            profile_id=str(uuid.uuid4()),
            resume_content=resume_content,
            target_company=target_company,
            jd_content=jd_content,
            created_at=time.time(),
        )


class InterviewStartRequest(BaseModel):
    company: str = "bytedance"
    jd_requirements: str = ""
    resume_content: str = ""
    stress_mode: bool = False
    profile_id: Optional[str] = None
    images: Optional[List[ImageData]] = None


class InterviewChatRequest(BaseModel):
    session_id: str
    message: str
    images: Optional[List[ImageData]] = None


class InterviewEndRequest(BaseModel):
    session_id: str


class ResumeOptimizeRequest(BaseModel):
    resume_content: str
    target_company: str = ""
    jd_content: str = ""
    profile_id: Optional[str] = None
    images: Optional[List[ImageData]] = None


class ProjectOptimizeRequest(BaseModel):
    project_content: str
    additional_context: str = ""
    weakness_title: str = ""
    profile_id: Optional[str] = None
    images: Optional[List[ImageData]] = None
