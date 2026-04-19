import json
from typing import Dict, List

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.models import CandidateProfile, WeakStory, PackagedProject

router = APIRouter(prefix="/api/profile", tags=["profile"])

# In-memory store: profile_id -> CandidateProfile
candidate_profiles: Dict[str, CandidateProfile] = {}


class CreateProfileRequest(BaseModel):
    resume_content: str
    target_company: str = ""
    jd_content: str = ""


class UpdateWeaknessesRequest(BaseModel):
    profile_id: str
    weak_stories: List[WeakStory]


class AddPackagedProjectRequest(BaseModel):
    profile_id: str
    weakness_title: str
    original_content: str
    packaged_output: str
    star_summary: str


class MarkReinforceRequest(BaseModel):
    profile_id: str
    weakness_titles: List[str]


@router.post("/create")
async def create_profile(req: CreateProfileRequest):
    profile = CandidateProfile.create(
        resume_content=req.resume_content,
        target_company=req.target_company,
        jd_content=req.jd_content,
    )
    candidate_profiles[profile.profile_id] = profile
    return {"profile_id": profile.profile_id}


@router.get("/{profile_id}")
async def get_profile(profile_id: str):
    profile = candidate_profiles.get(profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile


@router.post("/update-weaknesses")
async def update_weaknesses(req: UpdateWeaknessesRequest):
    profile = candidate_profiles.get(req.profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    profile.weak_stories = req.weak_stories
    return {"ok": True}


@router.post("/add-project")
async def add_packaged_project(req: AddPackagedProjectRequest):
    profile = candidate_profiles.get(req.profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    # Replace if same weakness_title already exists
    profile.packaged_projects = [
        p for p in profile.packaged_projects if p.weakness_title != req.weakness_title
    ]
    profile.packaged_projects.append(PackagedProject(
        weakness_title=req.weakness_title,
        original_content=req.original_content,
        packaged_output=req.packaged_output,
        star_summary=req.star_summary,
    ))
    return {"ok": True}


@router.post("/mark-reinforce")
async def mark_reinforce(req: MarkReinforceRequest):
    profile = candidate_profiles.get(req.profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    for project in profile.packaged_projects:
        if project.weakness_title in req.weakness_titles:
            project.needs_reinforce = True
    return {"ok": True}
