// ========== State ==========
let currentPage = 'home';
let selectedCompany = 'bytedance';
let stressMode = false;
let interviewSessionId = null;
let isStreaming = false;

// ===== CandidateProfile State =====
let candidateProfileId = null;        // active profile_id
let candidateWeakStories = [];        // [{title, reason, suggestion}]
let candidatePackagedProjects = [];   // [{weakness_title, star_summary, needs_reinforce}]
let currentProjectWeaknessTitle = ''; // weakness being packaged right now

// Per-field image storage: { fieldId: [{base64, media_type, previewUrl}] }
const fieldImages = {};
// Per-field file text storage: { fieldId: string }
const fieldFileText = {};

const companyColors = {
    bytedance: '#3b82f6', alibaba: '#f97316', kuaishou: '#ef4444',
    tencent: '#22c55e', meituan: '#eab308',
};
const companyEmojis = {
    bytedance: '字节', alibaba: '阿里', kuaishou: '快手',
    tencent: '腾讯', meituan: '美团',
};

// ========== Navigation ==========
function showPage(page) {
    document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
    document.getElementById(`page-${page}`).classList.remove('hidden');
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const navBtn = document.getElementById(`nav-${page}`);
    if (navBtn) navBtn.classList.add('active');
    currentPage = page;
}

// ========== Company Selection ==========
async function loadCompanies() {
    try {
        const res = await fetch('/api/interview/companies');
        const companies = await res.json();
        const grid = document.getElementById('company-grid');
        grid.innerHTML = companies.map(c => `
            <button onclick="selectCompany('${c.id}')" id="company-${c.id}"
                class="company-card ${c.id === selectedCompany ? 'selected' : ''}">
                <div class="company-logo" style="background:${companyColors[c.id] || '#6366f1'}">
                    ${(companyEmojis[c.id] || c.name).slice(0, 2)}
                </div>
                ${c.name}
            </button>
        `).join('');
    } catch {
        const grid = document.getElementById('company-grid');
        grid.innerHTML = ['bytedance', 'alibaba', 'kuaishou', 'tencent', 'meituan'].map(id => `
            <button onclick="selectCompany('${id}')" id="company-${id}"
                class="company-card ${id === selectedCompany ? 'selected' : ''}">
                <div class="company-logo" style="background:${companyColors[id]}">
                    ${companyEmojis[id]}
                </div>
                ${companyEmojis[id]}
            </button>
        `).join('');
    }
}

function selectCompany(id) {
    selectedCompany = id;
    document.querySelectorAll('.company-card').forEach(c => c.classList.remove('selected'));
    document.getElementById(`company-${id}`).classList.add('selected');
}

function toggleStressMode() {
    stressMode = !stressMode;
    document.getElementById('stress-toggle').classList.toggle('stress-active', stressMode);
}

// ========== Image Upload System ==========
function getFieldImages(fieldId) {
    if (!fieldImages[fieldId]) fieldImages[fieldId] = [];
    return fieldImages[fieldId];
}

function triggerImageUpload(fieldId) {
    const input = document.getElementById('hidden-image-input');
    input.dataset.targetField = fieldId;
    input.value = '';
    input.click();
}

function triggerFileUpload(fieldId) {
    const input = document.getElementById('hidden-file-input');
    input.dataset.targetField = fieldId;
    input.value = '';
    input.click();
}

async function handleImageFiles(files, fieldId) {
    const images = getFieldImages(fieldId);
    for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await fetch('/api/upload/image', { method: 'POST', body: formData });
            if (!res.ok) { alert('图片上传失败'); continue; }
            const data = await res.json();
            const previewUrl = URL.createObjectURL(file);
            images.push({ base64: data.base64, media_type: data.media_type, previewUrl });
        } catch (e) {
            alert('图片上传出错: ' + e.message);
        }
    }
    renderImagePreviews(fieldId);
}

async function handleDocFile(file, fieldId) {
    const formData = new FormData();
    formData.append('file', file);
    try {
        const res = await fetch('/api/upload/file', { method: 'POST', body: formData });
        if (!res.ok) {
            const err = await res.json();
            alert(err.detail || '文件解析失败');
            return;
        }
        const data = await res.json();
        fieldFileText[fieldId] = data.text;

        const textarea = document.getElementById(fieldId);
        if (textarea && !textarea.value.trim()) {
            textarea.value = data.text;
        }

        renderFileList(fieldId, data.filename);
    } catch (e) {
        alert('文件上传出错: ' + e.message);
    }
}

function renderImagePreviews(fieldId) {
    const container = document.getElementById(`${fieldId}-previews`);
    if (!container) return;
    const images = getFieldImages(fieldId);
    container.innerHTML = images.map((img, i) => `
        <div class="image-preview-item">
            <img src="${img.previewUrl}" alt="preview">
            <div class="remove-btn" onclick="removeImage('${fieldId}', ${i})">✕</div>
        </div>
    `).join('');
}

function removeImage(fieldId, index) {
    const images = getFieldImages(fieldId);
    if (images[index]?.previewUrl) URL.revokeObjectURL(images[index].previewUrl);
    images.splice(index, 1);
    renderImagePreviews(fieldId);
}

function renderFileList(fieldId, filename) {
    const container = document.getElementById(`${fieldId}-files`);
    if (!container) return;
    const ext = filename.split('.').pop().toUpperCase();
    container.innerHTML = `
        <div class="file-item">
            <div class="file-icon">${ext}</div>
            <div class="file-name">${filename}</div>
            <div class="file-remove" onclick="removeFile('${fieldId}')">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </div>
        </div>
    `;
}

function removeFile(fieldId) {
    delete fieldFileText[fieldId];
    const container = document.getElementById(`${fieldId}-files`);
    if (container) container.innerHTML = '';
}

function collectImages(...fieldIds) {
    const all = [];
    for (const id of fieldIds) {
        for (const img of getFieldImages(id)) {
            all.push({ base64: img.base64, media_type: img.media_type });
        }
    }
    return all.length ? all : null;
}

// ========== Drag & Drop + Paste ==========
function setupDragDrop() {
    document.querySelectorAll('.upload-textarea-wrap').forEach(wrap => {
        const fieldId = wrap.dataset.target;
        wrap.addEventListener('dragover', (e) => {
            e.preventDefault();
            wrap.classList.add('drag-over');
        });
        wrap.addEventListener('dragleave', () => wrap.classList.remove('drag-over'));
        wrap.addEventListener('drop', (e) => {
            e.preventDefault();
            wrap.classList.remove('drag-over');
            const files = e.dataTransfer.files;
            if (!files.length) return;
            const imageFiles = [...files].filter(f => f.type.startsWith('image/'));
            const docFiles = [...files].filter(f => !f.type.startsWith('image/'));
            if (imageFiles.length) handleImageFiles(imageFiles, fieldId);
            if (docFiles.length) handleDocFile(docFiles[0], fieldId);
        });
    });

    // Paste support for all textareas
    document.querySelectorAll('textarea').forEach(textarea => {
        textarea.addEventListener('paste', (e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            const imageItems = [...items].filter(item => item.type.startsWith('image/'));
            if (!imageItems.length) return;

            e.preventDefault();
            const fieldId = textarea.id;
            const files = imageItems.map(item => item.getAsFile()).filter(Boolean);
            handleImageFiles(files, fieldId);
        });
    });

    // Chat input paste
    const chatInput = document.getElementById('chat-input');
    if (chatInput) {
        chatInput.addEventListener('paste', (e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            const imageItems = [...items].filter(item => item.type.startsWith('image/'));
            if (!imageItems.length) return;

            e.preventDefault();
            const files = imageItems.map(item => item.getAsFile()).filter(Boolean);
            handleImageFiles(files, 'chat');
        });
    }
}

// ========== File input handlers ==========
function setupFileInputs() {
    document.getElementById('hidden-image-input').addEventListener('change', function() {
        const fieldId = this.dataset.targetField;
        if (this.files.length) handleImageFiles([...this.files], fieldId);
    });

    document.getElementById('hidden-file-input').addEventListener('change', function() {
        const fieldId = this.dataset.targetField;
        if (this.files.length) handleDocFile(this.files[0], fieldId);
    });
}

// ========== Interview ==========

function showInterviewProfileBadge() {
    const setup = document.getElementById('interview-setup');
    const existing = document.getElementById('interview-profile-badge');
    if (existing || !setup || !candidateProfileId) return;

    const projectCount = candidatePackagedProjects.length;
    const weakCount = candidateWeakStories.length;
    const badge = document.createElement('div');
    badge.id = 'interview-profile-badge';
    badge.className = 'mb-5 p-3 bg-primary-50 border border-primary-200 rounded-xl flex items-center gap-3';
    badge.innerHTML = `
        <svg class="w-5 h-5 text-primary-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        <div class="flex-1 min-w-0">
            <div class="text-sm font-medium text-primary-800">已关联求职档案</div>
            <div class="text-xs text-primary-600 mt-0.5">
                ${projectCount} 个结构化项目已导入 · ${weakCount} 个薄弱点将被重点追问
            </div>
        </div>
    `;
    setup.insertBefore(badge, setup.firstChild);
}

async function startInterview() {
    const jd = document.getElementById('interview-jd').value;
    const resume = document.getElementById('interview-resume').value
        + (fieldFileText['interview-resume'] ? '\n\n' + fieldFileText['interview-resume'] : '');
    const images = collectImages('interview-jd', 'interview-resume');

    document.getElementById('interview-setup').classList.add('hidden');
    document.getElementById('interview-chat').classList.remove('hidden');

    const companyName = companyEmojis[selectedCompany] || selectedCompany;
    document.getElementById('interviewer-name').textContent = `${companyName} · 面试官`;
    document.getElementById('interviewer-company').textContent = `资深产品专家${stressMode ? ' · 压力面模式' : ''}`;

    document.getElementById('chat-messages').innerHTML = '';

    const msgEl = appendMessage('assistant', '');
    const bubbleContent = msgEl.querySelector('.bubble-content');
    bubbleContent.classList.add('streaming');

    try {
        const res = await fetch('/api/interview/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                company: selectedCompany,
                jd_requirements: jd,
                resume_content: resume,
                stress_mode: stressMode,
                profile_id: candidateProfileId,
                images: images,
            }),
        });

        let fullText = '';
        await readSSE(res, (token) => {
            fullText += token;
            bubbleContent.innerHTML = renderMarkdown(fullText);
            scrollChatToBottom();
        }, (event, data) => {
            if (event === 'session') interviewSessionId = data;
        });

        bubbleContent.classList.remove('streaming');
        bubbleContent.innerHTML = renderMarkdown(fullText);
    } catch (err) {
        bubbleContent.classList.remove('streaming');
        bubbleContent.innerHTML = `<p class="text-red-500">连接失败：${err.message}。请检查 API 配置后重试。</p>`;
    }
}

async function sendMessage() {
    if (isStreaming) return;
    if (isRecording) stopVoiceInput();

    const input = document.getElementById('chat-input');
    const message = input.value.trim();

    if (!message) return;

    input.value = '';
    autoResizeInput();

    appendMessage('user', message);
    scrollChatToBottom();

    const msgEl = appendMessage('assistant', '');
    const bubbleContent = msgEl.querySelector('.bubble-content');
    bubbleContent.classList.add('streaming');
    isStreaming = true;

    try {
        const res = await fetch('/api/interview/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                session_id: interviewSessionId || 'default',
                message: message,
            }),
        });

        let fullText = '';
        await readSSE(res, (token) => {
            fullText += token;
            bubbleContent.innerHTML = renderMarkdown(fullText);
            scrollChatToBottom();
        });

        bubbleContent.classList.remove('streaming');
        bubbleContent.innerHTML = renderMarkdown(fullText);
    } catch (err) {
        bubbleContent.classList.remove('streaming');
        bubbleContent.innerHTML = `<p class="text-red-500">请求失败：${err.message}</p>`;
    }

    isStreaming = false;
}

async function endInterview() {
    if (isRecording) stopVoiceInput();
    if (!interviewSessionId) { resetInterview(); return; }

    const msgEl = appendMessage('assistant', '');
    const bubbleContent = msgEl.querySelector('.bubble-content');
    bubbleContent.classList.add('streaming');

    try {
        const res = await fetch('/api/interview/end', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ session_id: interviewSessionId }),
        });

        let fullText = '';
        await readSSE(res, (token) => {
            fullText += token;
            bubbleContent.innerHTML = renderMarkdown(fullText);
            scrollChatToBottom();
        }, (event, data) => {
            if (event === 'reinforce') {
                try {
                    const payload = JSON.parse(data);
                    if (payload.needs_reinforce?.length) {
                        // Mark local state
                        payload.needs_reinforce.forEach(title => {
                            const p = candidatePackagedProjects.find(p => p.weakness_title === title);
                            if (p) p.needs_reinforce = true;
                        });
                        // Show reinforce card after report renders
                        setTimeout(() => renderReinforceCard(bubbleContent, payload.needs_reinforce), 100);
                    }
                } catch (e) {}
            }
        });

        bubbleContent.classList.remove('streaming');
        bubbleContent.innerHTML = renderMarkdown(fullText);
    } catch (err) {
        bubbleContent.classList.remove('streaming');
        bubbleContent.innerHTML = `<p class="text-red-500">请求失败：${err.message}</p>`;
    }

    interviewSessionId = null;
}

function renderReinforceCard(container, titles) {
    const card = document.createElement('div');
    card.className = 'mt-4 p-4 bg-red-50 border border-red-200 rounded-xl';
    card.innerHTML = `
        <div class="flex items-center gap-2 mb-2">
            <span class="text-red-600 font-semibold text-sm">🔴 需要回去补强的项目</span>
        </div>
        <p class="text-xs text-red-600 mb-3">以下经历在面试中经不起追问，建议回项目整理模块深化准备：</p>
        <div class="space-y-2">
            ${titles.map(t => `
                <div class="flex items-center justify-between bg-white border border-red-100 rounded-lg px-3 py-2">
                    <span class="text-sm text-gray-700">${t}</span>
                    <button onclick="goToReinforce('${t.replace(/'/g, "\\'")}')"
                        class="px-3 py-1 bg-red-500 hover:bg-red-600 text-white text-xs font-medium rounded-lg transition-colors">
                        去补强
                    </button>
                </div>
            `).join('')}
        </div>
    `;
    container.appendChild(card);
    scrollChatToBottom();
}

function goToReinforce(weaknessTitle) {
    currentProjectWeaknessTitle = weaknessTitle;
    const w = candidateWeakStories.find(s => s.title === weaknessTitle)
        || { title: weaknessTitle, reason: '面试中经不起追问', suggestion: '深化项目细节准备' };
    showProjectWeaknessHint(w);

    // Pre-fill with previous packaged content if exists
    const packed = candidatePackagedProjects.find(p => p.weakness_title === weaknessTitle);
    if (packed) {
        const contentEl = document.getElementById('project-content');
        if (contentEl && !contentEl.value.trim()) {
            contentEl.value = `【上次包装内容 - 请基于此深化】\n\n${packed.star_summary}`;
        }
    }
    showPage('project');
}

function resetInterview() {
    document.getElementById('interview-chat').classList.add('hidden');
    document.getElementById('interview-setup').classList.remove('hidden');
    interviewSessionId = null;
}

// ========== Resume ==========
async function optimizeResume() {
    const content = document.getElementById('resume-content').value.trim()
        + (fieldFileText['resume-content'] ? '\n\n' + fieldFileText['resume-content'] : '');
    if (!content) { alert('请输入简历内容或上传简历文件'); return; }

    const images = collectImages('resume-jd', 'resume-content');
    const btn = document.getElementById('resume-submit-btn');
    btn.disabled = true;
    btn.innerHTML = '<span class="loading-dots">分析中</span>';

    const output = document.getElementById('resume-output');
    output.innerHTML = '';

    try {
        const res = await fetch('/api/resume/optimize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                resume_content: content,
                target_company: document.getElementById('resume-company').value,
                jd_content: document.getElementById('resume-jd').value,
                profile_id: candidateProfileId,
                images: images,
            }),
        });

        let fullText = '';
        const resumeTabDefs = [
            { key: '总体评估', emoji: '📋', label: '总体评估', accent: 'emerald' },
            { key: '逐条分析', emoji: '🔍', label: '逐条分析', accent: 'blue' },
            { key: '缺失项',   emoji: '✨', label: '缺失项建议', accent: 'amber' },
            { key: '格式',     emoji: '📐', label: '格式排版', accent: 'slate' },
            { key: '定制',     emoji: '🎯', label: '公司定制', accent: 'purple' },
        ];
        renderStreamSkeleton(output, resumeTabDefs);
        const skeletonEl = output.querySelector('.stream-skeleton');

        await readSSE(res, (token) => {
            fullText += token;
            updateStreamSkeleton(skeletonEl, fullText, resumeTabDefs);
        }, (event, data) => {
            if (event === 'profile') {
                try {
                    const payload = JSON.parse(data);
                    candidateProfileId = payload.profile_id;
                    candidateWeakStories = payload.weak_stories || [];
                } catch (e) {}
            }
        });

        renderResumeTabs(output, fullText);
        if (candidateWeakStories.length > 0) {
            renderWeaknessCards(output, fullText);
        }
    } catch (err) {
        output.innerHTML = `<p class="text-red-500">请求失败：${err.message}。请检查 API 配置。</p>`;
    }

    btn.disabled = false;
    btn.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>开始优化`;
}

function renderWeaknessCards(container, analysisText) {
    // Remove existing weakness section if any
    const existing = container.querySelector('#weakness-panel');
    if (existing) existing.remove();

    if (!candidateWeakStories.length) return;

    const panel = document.createElement('div');
    panel.id = 'weakness-panel';
    panel.className = 'mt-6 border-t border-amber-100 pt-6';
    panel.innerHTML = `
        <div class="flex items-center gap-2 mb-3">
            <span class="text-base font-semibold text-amber-700">⚠️ 识别到 ${candidateWeakStories.length} 个薄弱经历</span>
            <span class="text-xs text-gray-400">建议进入项目整理模块逐一补强</span>
        </div>
        <div class="space-y-3" id="weakness-card-list"></div>
    `;
    container.appendChild(panel);

    const list = panel.querySelector('#weakness-card-list');
    candidateWeakStories.forEach((w, i) => {
        const card = document.createElement('div');
        card.className = 'flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-xl';
        card.innerHTML = `
            <div class="flex-1 min-w-0">
                <div class="font-medium text-sm text-gray-800">${w.title}</div>
                <div class="text-xs text-amber-700 mt-0.5">${w.reason}</div>
                <div class="text-xs text-gray-500 mt-0.5">建议：${w.suggestion}</div>
            </div>
            <button onclick="goToProjectPacking(${i})"
                class="shrink-0 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap">
                去包装
            </button>
        `;
        list.appendChild(card);
    });
}

// ========== Project ==========

// Called from weakness card "去包装" button
function goToProjectPacking(weaknessIndex) {
    const w = candidateWeakStories[weaknessIndex];
    if (!w) return;
    currentProjectWeaknessTitle = w.title;

    // Pre-fill context with weakness info
    const ctx = document.getElementById('project-context');
    const hint = `【来自简历优化】\n薄弱经历：${w.title}\n薄弱原因：${w.reason}\n补强建议：${w.suggestion}`;
    if (ctx && !ctx.value.trim()) ctx.value = hint;

    // Show a hint banner on project page
    showProjectWeaknessHint(w);
    showPage('project');
}

function showProjectWeaknessHint(w) {
    const existing = document.getElementById('project-weakness-hint');
    if (existing) existing.remove();
    const hint = document.createElement('div');
    hint.id = 'project-weakness-hint';
    hint.className = 'mb-5 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3';
    hint.innerHTML = `
        <span class="text-amber-500 text-lg mt-0.5">⚠️</span>
        <div class="flex-1 min-w-0">
            <div class="text-sm font-medium text-amber-800">正在补强：${w.title}</div>
            <div class="text-xs text-amber-600 mt-0.5">${w.reason}</div>
        </div>
        <button onclick="this.parentElement.remove(); currentProjectWeaknessTitle='';"
            class="text-gray-400 hover:text-gray-600 text-sm">✕</button>
    `;
    const formArea = document.querySelector('#page-project .space-y-5');
    if (formArea) formArea.insertBefore(hint, formArea.firstChild);
}

async function optimizeProject() {
    const content = document.getElementById('project-content').value.trim()
        + (fieldFileText['project-content'] ? '\n\n' + fieldFileText['project-content'] : '');
    if (!content) { alert('请输入项目逐字稿或经历描述'); return; }

    const contextText = document.getElementById('project-context').value.trim()
        + (fieldFileText['project-context'] ? '\n\n' + fieldFileText['project-context'] : '');
    const images = collectImages('project-content', 'project-context');
    const btn = document.getElementById('project-submit-btn');
    btn.disabled = true;
    btn.innerHTML = '<span class="loading-dots">正在构建讲述链路</span>';

    const output = document.getElementById('project-output');
    output.innerHTML = '<div class="streaming"></div>';
    const streamEl = output.querySelector('.streaming');

    let projectProfilePayload = null;

    try {
        const res = await fetch('/api/project/optimize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                project_content: content,
                additional_context: contextText,
                weakness_title: currentProjectWeaknessTitle,
                profile_id: candidateProfileId,
                images: images,
            }),
        });

        let fullText = '';
        await readSSE(res, (token) => {
            fullText += token;
            streamEl.innerHTML = renderMarkdown(fullText);
        }, (event, data) => {
            if (event === 'profile') {
                try { projectProfilePayload = JSON.parse(data); } catch (e) {}
            }
        });

        streamEl.classList.remove('streaming');
        renderProjectTabs(output, fullText);

        if (projectProfilePayload) {
            candidateProfileId = projectProfilePayload.profile_id;
            // Update local packaged projects state
            const existing = candidatePackagedProjects.findIndex(
                p => p.weakness_title === projectProfilePayload.weakness_title
            );
            const entry = {
                weakness_title: projectProfilePayload.weakness_title,
                star_summary: projectProfilePayload.star_summary,
                needs_reinforce: false,
            };
            if (existing >= 0) candidatePackagedProjects[existing] = entry;
            else candidatePackagedProjects.push(entry);

            renderProjectActions(output, projectProfilePayload);
        }
    } catch (err) {
        output.innerHTML = `<p class="text-red-500">请求失败：${err.message}。请检查 API 配置。</p>`;
    }

    btn.disabled = false;
    btn.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"/></svg>开始优化`;
}

function renderProjectActions(container, payload) {
    const existing = container.querySelector('#project-action-panel');
    if (existing) existing.remove();

    const panel = document.createElement('div');
    panel.id = 'project-action-panel';
    panel.className = 'mt-6 border-t border-primary-100 pt-5 space-y-3';
    const writeBackBtn = document.createElement('button');
    writeBackBtn.className = 'w-full flex items-center justify-center gap-2 py-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-medium text-sm rounded-xl transition-colors';
    writeBackBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>将 3 分钟精华版写回简历对应段落`;
    writeBackBtn.onclick = () => writeBackToResume(payload.weakness_title, payload.star_summary);

    // Go to interview button
    const interviewBtn = document.createElement('button');
    interviewBtn.className = 'w-full flex items-center justify-center gap-2 py-3 bg-primary-500 hover:bg-primary-600 text-white font-medium text-sm rounded-xl transition-colors';
    interviewBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/></svg>带入包装好的项目 → 开始 Mock 面试`;
    interviewBtn.onclick = () => goToInterviewWithProfile();

    panel.appendChild(writeBackBtn);
    panel.appendChild(interviewBtn);
    // Append to last active tab panel if tabs exist, otherwise direct to container
    const lastPanel = container.querySelector('.output-tab-panel:last-child');
    if (lastPanel) lastPanel.appendChild(panel);
    else container.appendChild(panel);
}

function writeBackToResume(weaknessTitle, starSummary) {
    const resumeEl = document.getElementById('resume-content');
    if (!resumeEl) return;

    const current = resumeEl.value;
    const marker = `\n\n---\n【${weaknessTitle} · 包装优化版】\n${starSummary}`;

    // Remove previous write-back for same title
    const titlePattern = new RegExp(`\\n\\n---\\n【${weaknessTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} · 包装优化版】[\\s\\S]*?(?=\\n\\n---|$)`, 'g');
    const cleaned = current.replace(titlePattern, '');
    resumeEl.value = cleaned + marker;

    showPage('resume');
    resumeEl.scrollTop = resumeEl.scrollHeight;

    // Flash feedback
    resumeEl.classList.add('ring-2', 'ring-emerald-400');
    setTimeout(() => resumeEl.classList.remove('ring-2', 'ring-emerald-400'), 1500);
}

function goToInterviewWithProfile() {
    if (candidateProfileId) {
        // Pre-fill interview resume with resume content from profile
        const resumeEl = document.getElementById('interview-resume');
        const resumeContent = document.getElementById('resume-content')?.value || '';
        if (resumeEl && resumeContent && !resumeEl.value.trim()) {
            resumeEl.value = resumeContent;
        }
        // Show profile badge on interview setup
        showInterviewProfileBadge();
    }
    showPage('interview');
}

// ========== SSE Reader ==========
async function readSSE(response, onToken, onEvent) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = null;

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
            if (line.startsWith('event:')) {
                currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
                const data = line.slice(5).trim();
                if (currentEvent === 'done' || data === '[DONE]') return;
                if (currentEvent === 'error') {
                    throw new Error(data || 'API 返回错误');
                }
                if (currentEvent && onEvent) {
                    onEvent(currentEvent, data);
                } else if (data) {
                    onToken(data);
                }
                currentEvent = null;
            } else if (line === '') {
                currentEvent = null;
            }
        }
    }
}

// ========== Chat Helpers ==========
function appendMessage(role, content, isHtml) {
    const chatMessages = document.getElementById('chat-messages');
    const div = document.createElement('div');
    div.className = `chat-msg ${role}`;

    const avatarColor = role === 'assistant'
        ? (companyColors[selectedCompany] || '#6366f1')
        : '#6366f1';
    const avatarText = role === 'assistant' ? '面' : '我';
    const rendered = isHtml ? content : (content ? renderMarkdown(content) : '');

    div.innerHTML = `
        <div class="chat-avatar" style="background:${avatarColor}">${avatarText}</div>
        <div class="chat-bubble">
            <div class="bubble-content prose prose-sm max-w-none">${rendered}</div>
        </div>
    `;

    chatMessages.appendChild(div);
    scrollChatToBottom();
    return div;
}

function scrollChatToBottom() {
    const chatMessages = document.getElementById('chat-messages');
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function handleChatKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
    autoResizeInput();
}

function autoResizeInput() {
    const input = document.getElementById('chat-input');
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 150) + 'px';
}

function renderMarkdown(text) {
    if (typeof marked !== 'undefined') {
        marked.setOptions({ breaks: true, gfm: true });
        return marked.parse(text);
    }
    return text.replace(/\n/g, '<br>');
}

// ========== Voice Input (Local Whisper) ==========
let isRecording = false;
let voiceTimer = null;
let voiceSeconds = 0;
let voiceTextBeforeStart = '';

// MediaRecorder-based voice input (local Whisper transcription)
let mediaRecorder = null;
let audioChunks = [];

function toggleVoiceInput() {
    if (isRecording) {
        stopVoiceInput();
    } else {
        startVoiceInput();
    }
}

async function startVoiceInput() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream, {
            mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus'
                : 'audio/webm'
        });

        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) audioChunks.push(e.data);
        };

        mediaRecorder.onstop = async () => {
            stream.getTracks().forEach(t => t.stop());
            if (audioChunks.length === 0) return;

            const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
            audioChunks = [];
            await transcribeAudio(audioBlob);
        };

        mediaRecorder.start(1000);
        isRecording = true;

        const chatInput = document.getElementById('chat-input');
        voiceTextBeforeStart = chatInput.value;

        document.getElementById('voice-btn').classList.add('recording');
        document.getElementById('voice-status').classList.remove('hidden');
        setVoiceStatus('recording');
        chatInput.classList.add('voice-active');
        chatInput.placeholder = '正在录音，说完点击麦克风按钮结束...';

        voiceSeconds = 0;
        updateVoiceTimer();
        voiceTimer = setInterval(updateVoiceTimer, 1000);
    } catch (err) {
        if (err.name === 'NotAllowedError') {
            alert('请允许浏览器使用麦克风权限。\n\n在浏览器地址栏左侧点击网站信息图标，将麦克风权限设置为「允许」。');
        } else {
            alert('无法访问麦克风: ' + err.message);
        }
    }
}

function stopVoiceInput() {
    isRecording = false;

    if (voiceTimer) {
        clearInterval(voiceTimer);
        voiceTimer = null;
    }

    document.getElementById('voice-btn').classList.remove('recording');

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        setVoiceStatus('transcribing');
        mediaRecorder.stop();
    } else {
        document.getElementById('voice-status').classList.add('hidden');
        resetChatInputStyle();
    }
}

async function transcribeAudio(audioBlob) {
    setVoiceStatus('transcribing');

    try {
        const formData = new FormData();
        formData.append('file', audioBlob, 'recording.webm');

        const res = await fetch('/api/upload/audio', { method: 'POST', body: formData });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || '识别失败');
        }

        const data = await res.json();
        if (data.text) {
            const chatInput = document.getElementById('chat-input');
            chatInput.value = voiceTextBeforeStart + data.text;
            autoResizeInput();
            chatInput.focus();
        } else {
            setVoiceStatus('empty');
            await new Promise(r => setTimeout(r, 2000));
        }
    } catch (err) {
        setVoiceStatus('error', err.message);
        await new Promise(r => setTimeout(r, 3000));
    }

    document.getElementById('voice-status').classList.add('hidden');
    resetChatInputStyle();
}

function resetChatInputStyle() {
    const chatInput = document.getElementById('chat-input');
    chatInput.classList.remove('voice-active');
    chatInput.placeholder = '输入你的回答，或点击麦克风语音输入...';
}

function setVoiceStatus(type, detail) {
    const el = document.getElementById('voice-status');
    if (!el) return;
    el.classList.remove('hidden');

    if (type === 'recording') {
        el.innerHTML = `
            <div class="flex items-center gap-3 px-4 py-2.5 bg-red-50 border border-red-200 rounded-xl">
                <div class="voice-pulse"></div>
                <span class="text-sm text-red-600 font-medium">正在录音，说完点击麦克风结束</span>
                <span id="voice-timer" class="text-xs text-red-400 ml-auto font-mono">00:00</span>
            </div>`;
    } else if (type === 'transcribing') {
        el.innerHTML = `
            <div class="flex items-center gap-3 px-4 py-2.5 bg-blue-50 border border-blue-200 rounded-xl">
                <svg class="w-4 h-4 text-blue-500 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                <span class="text-sm text-blue-600 font-medium">正在识别语音...</span>
            </div>`;
    } else if (type === 'empty') {
        el.innerHTML = `
            <div class="flex items-center gap-3 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl">
                <span class="text-xs text-amber-700">未识别到有效语音，请靠近麦克风说话</span>
            </div>`;
    } else if (type === 'error') {
        el.innerHTML = `
            <div class="flex items-center gap-3 px-4 py-2.5 bg-red-50 border border-red-200 rounded-xl">
                <span class="text-xs text-red-600">语音识别出错: ${detail || '未知错误'}</span>
            </div>`;
    }
}

function updateVoiceTimer() {
    voiceSeconds++;
    const mins = String(Math.floor(voiceSeconds / 60)).padStart(2, '0');
    const secs = String(voiceSeconds % 60).padStart(2, '0');
    const el = document.getElementById('voice-timer');
    if (el) el.textContent = `${mins}:${secs}`;
}

// ========== Structured Output Tabs ==========

/**
 * Split markdown text into named sections based on ## headings.
 * Returns [{title, emoji, content}]
 */
function parseSections(text) {
    // Detect whether the model used ## or ### for top-level sections
    const hasH2 = /^## /m.test(text);
    const topLevel = hasH2 ? /^## (.*)/ : /^### (.*)/;
    // When ### is top-level, treat #### as sub-headers (leave them in content)

    const lines = text.split('\n');
    const sections = [];
    let current = null;

    for (const line of lines) {
        const h = line.match(topLevel);
        if (h) {
            if (current) sections.push(current);
            const raw = h[1].trim();
            const emojiMatch = raw.match(/^([\p{Emoji_Presentation}\p{Extended_Pictographic}])\s*(.*)/u);
            current = {
                title: emojiMatch ? emojiMatch[2].trim() : raw,
                emoji: emojiMatch ? emojiMatch[1] : '',
                content: '',
            };
        } else if (current) {
            current.content += line + '\n';
        }
    }
    if (current) sections.push(current);
    return sections;
}

function buildTabNav(tabs, prefix) {
    return tabs.map((t, i) => `
        <button class="output-tab-btn ${i === 0 ? 'active' : ''}"
                onclick="switchOutputTab('${prefix}', ${i})" data-tab="${i}">
            ${t.emoji ? `<span class="tab-emoji">${t.emoji}</span>` : ''}${t.title}
        </button>
    `).join('');
}

// ========== Streaming skeleton helpers ==========

function renderStreamSkeleton(container, tabDefs) {
    const steps = tabDefs.map((t, i) => `
        <span class="stream-progress-step pending" data-step="${i}">
            ${t.emoji} ${t.label}
        </span>
    `).join('');

    const sections = tabDefs.map((t, i) => `
        <div class="skeleton-section" data-section="${i}">
            <div class="skeleton-section-header">
                <span class="skeleton-emoji">${t.emoji}</span>
                <span>${t.label}</span>
                <span class="skeleton-badge pending" data-badge="${i}">等待中</span>
            </div>
            <div class="skeleton-section-body" data-body="${i}">
                <div class="skeleton-shimmer"></div>
                <div class="skeleton-shimmer w-3/4"></div>
                <div class="skeleton-shimmer w-1/2"></div>
            </div>
        </div>
    `).join('');

    container.innerHTML = `
        <div class="stream-skeleton">
            <div class="stream-progress">${steps}</div>
            ${sections}
        </div>
    `;
}

function updateStreamSkeleton(skeletonEl, fullText, tabDefs) {
    if (!skeletonEl) return;
    const sections = parseSections(fullText);
    const isComplete = false;

    tabDefs.forEach((def, i) => {
        const sec = sections.find(s => s.title.includes(def.key) || s.title.includes(def.emoji));
        const stepEl  = skeletonEl.querySelector(`.stream-progress-step[data-step="${i}"]`);
        const badgeEl = skeletonEl.querySelector(`.skeleton-badge[data-badge="${i}"]`);
        const bodyEl  = skeletonEl.querySelector(`.skeleton-section-body[data-body="${i}"]`);

        // Determine if a later section has started (means this one is done)
        const nextSec = tabDefs.slice(i + 1).find(nd =>
            sections.find(s => s.title.includes(nd.key) || s.title.includes(nd.emoji))
        );
        const isDone = sec && nextSec;
        const isActive = sec && !nextSec;

        if (!sec) return; // not started yet

        if (stepEl) {
            stepEl.className = `stream-progress-step ${isDone ? 'done' : 'active'}`;
        }
        if (badgeEl) {
            badgeEl.className = `skeleton-badge ${isDone ? 'done' : 'streaming'}`;
            badgeEl.textContent = isDone ? '✓ 完成' : '生成中…';
        }
        if (bodyEl && (isDone || isActive)) {
            const content = sec.content.trim();
            // Render partial content as clean markdown for the streaming section
            bodyEl.innerHTML = `<div class="prose prose-sm max-w-none">${renderMarkdown(content)}</div>`;
            if (isActive) {
                bodyEl.querySelector('.prose')?.classList.add('streaming');
            }
        }
    });
}

function switchOutputTab(prefix, idx) {
    document.querySelectorAll(`#${prefix}-output .output-tab-btn`).forEach((b, i) => {
        b.classList.toggle('active', i === idx);
    });
    document.querySelectorAll(`#${prefix}-output .output-tab-panel`).forEach((p, i) => {
        p.classList.toggle('active', i === idx);
    });
    document.querySelector(`#${prefix}-output .output-tab-panel[data-panel="${idx}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------- Resume tab renderer ----------
function renderResumeTabs(container, fullText) {
    const sections = parseSections(fullText);

    const tabDefs = [
        { key: '总体评估', emoji: '📋', label: '总体评估', accent: 'emerald' },
        { key: '逐条分析', emoji: '🔍', label: '逐条分析', accent: 'blue' },
        { key: '缺失项',   emoji: '✨', label: '缺失项建议', accent: 'amber' },
        { key: '格式',     emoji: '📐', label: '格式排版', accent: 'slate' },
        { key: '定制',     emoji: '🎯', label: '公司定制', accent: 'purple' },
    ];

    const matched = tabDefs.map(def => {
        const sec = sections.find(s => s.title.includes(def.key) || s.title.includes(def.emoji));
        return { ...def, content: sec ? sec.content.trim() : '' };
    }).filter(t => t.content);

    if (!matched.length) {
        container.innerHTML = `<div class="structured-output-fallback prose prose-sm max-w-none">${renderMarkdown(fullText)}</div>`;
        return;
    }

    // Build summary banner from 总体评估 content
    const summaryTab = matched.find(t => t.key === '总体评估');
    const summaryBanner = summaryTab ? buildResumeSummaryBanner(summaryTab) : '';

    const navItems = matched.map((t, i) => `
        <button class="output-tab-btn ${i === 0 ? 'active' : ''}"
                onclick="switchOutputTab('resume', ${i})" data-tab="${i}">
            ${t.emoji ? `<span class="tab-emoji">${t.emoji}</span>` : ''}<span>${t.label}</span>
            ${i === 0 && summaryTab ? `<span class="tab-summary-dot"></span>` : ''}
        </button>
    `).join('');

    const panels = matched.map((t, i) => `
        <div class="output-tab-panel ${i === 0 ? 'active' : ''}" data-panel="${i}">
            ${renderResumeTabContent(t)}
        </div>
    `).join('');

    container.innerHTML = `
        ${summaryBanner}
        <div class="output-tabs">
            <div class="output-tab-sticky">
                <nav class="output-tab-nav">${navItems}</nav>
            </div>
            <div class="output-tab-panels">${panels}</div>
        </div>
    `;
}

function buildResumeSummaryBanner(summaryTab) {
    const md = summaryTab.content;
    const scoreMatch = md.match(/(\d+(?:\.\d+)?)\s*[\/分]/);
    const score = scoreMatch ? parseFloat(scoreMatch[1]) : null;
    const scoreColor = score !== null
        ? score >= 8 ? '#22c55e' : score >= 6 ? '#f59e0b' : '#ef4444'
        : '#6366f1';

    const lines = md.split('\n').filter(l => l.trim() && !l.startsWith('#'));
    const summaryText = lines.slice(0, 3).join(' ').replace(/\*\*/g, '').replace(/[#*]/g, '').trim();
    const scoreLabel = score !== null
        ? `<div class="resume-summary-score" style="background:${scoreColor}20;border-color:${scoreColor}40">
             <span class="resume-summary-score-num" style="color:${scoreColor}">${score}</span>
             <span class="resume-summary-score-denom" style="color:${scoreColor}">/10</span>
           </div>`
        : '';

    return `
        <div class="resume-summary-banner">
            ${scoreLabel}
            <div class="resume-summary-text">
                <div class="resume-summary-label">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                    </svg>
                    AI 简历评估摘要
                </div>
                <p>${escHtml(summaryText)}</p>
            </div>
        </div>
    `;
}

function renderResumeTabContent(tab) {
    const key = tab.key;
    const md  = tab.content;

    if (key === '总体评估') {
        const scoreMatch = md.match(/(\d+(?:\.\d+)?)\s*[\/分]/);
        const score = scoreMatch ? parseFloat(scoreMatch[1]) : null;
        const lines = md.split('\n').filter(l => l.trim() && !l.startsWith('#'));
        const detailLines = lines.slice(1);

        // Try to extract score card + bullet points
        const bullets = detailLines.filter(l => /^[-\*\d]/.test(l.trim()) || l.includes('建议') || l.includes('问题'));
        const rest = detailLines.filter(l => !bullets.includes(l));

        return `
            <div class="resume-eval">
                ${score !== null ? buildScoreRing(score) : ''}
                ${rest.length ? `<div class="resume-eval-rest prose">${renderMarkdown(rest.join('\n'))}</div>` : ''}
                ${bullets.length ? `<ul class="resume-eval-bullets">${bullets.map(b => `<li>${renderMarkdown(b.trim())}</li>`).join('')}</ul>` : ''}
            </div>
        `;
    }

    if (key === '逐条分析') {
        const blocks = splitByH3(md);
        if (blocks.length <= 1) return `<div class="prose">${renderMarkdown(md)}</div>`;
        return `<div class="resume-diff-list">${blocks.map(b => renderResumeDiffBlock(b.title, b.content)).join('')}</div>`;
    }

    if (key === '缺失项') {
        return renderSuggestionList(md, 'warn', '⚠️');
    }

    if (key === '格式') {
        return renderSuggestionList(md, 'tip', '📐');
    }

    if (key === '定制') {
        return renderSuggestionList(md, 'tip', '🎯');
    }

    return `<div class="prose">${renderMarkdown(md)}</div>`;
}

function buildScoreRing(score) {
    const pct = Math.min(score / 10, 1);
    const dash = (2 * Math.PI * 28).toFixed(1);
    const offset = (dash * (1 - pct)).toFixed(1);
    const color = score >= 8 ? '#22c55e' : score >= 6 ? '#f59e0b' : '#ef4444';
    const label = score >= 8 ? '优秀' : score >= 6 ? '中等' : '待提升';

    return `
        <div class="resume-score-ring-wrap">
            <svg class="resume-score-ring" viewBox="0 0 64 64">
                <circle cx="32" cy="32" r="28" fill="none" stroke="#f1f5f9" stroke-width="6"/>
                <circle cx="32" cy="32" r="28" fill="none" stroke="${color}" stroke-width="6"
                    stroke-linecap="round"
                    stroke-dasharray="${dash}"
                    stroke-dashoffset="${offset}"
                    transform="rotate(-90 32 32)"
                    style="transition:stroke-dashoffset 1s ease"/>
            </svg>
            <div class="resume-score-inner">
                <span class="resume-score-num" style="color:${color}">${score}</span>
                <span class="resume-score-denom">/10</span>
            </div>
        </div>
        <div class="resume-score-label" style="color:${color}">${label}</div>
    `;
}

function renderResumeDiffBlock(title, content) {
    const beforePat = /(?:原文|原始内容|修改前)[：:]\s*([\s\S]*?)(?=(?:修改建议|优化后|改写|→|->|## )|$)/i;
    const afterPat  = /(?:优化后(?:的版本)?|修改建议|改写(?:为)?)[：:→\s-]*([^\n][\s\S]*?)$/i;

    const beforeMatch = content.match(beforePat);
    const afterMatch  = content.match(afterPat);

    const cleanTitle = title.replace(/^#+/g, '').replace(/[\*\#]/g, '').trim();

    if (beforeMatch && afterMatch && afterMatch[1].trim()) {
        return `
            <div class="r-diff-block">
                <div class="r-diff-header">
                    <span class="r-diff-icon">🔍</span>
                    <span class="r-diff-title">${escHtml(cleanTitle)}</span>
                </div>
                <div class="r-diff-body">
                    <div class="r-diff-before">
                        <div class="r-diff-label">
                            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
                            原文
                        </div>
                        <div class="r-diff-text prose-sm">${renderMarkdown(beforeMatch[1].trim())}</div>
                    </div>
                    <div class="r-diff-arrow">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7m0 0l-7-7m7 7V3"/></svg>
                        优化后
                    </div>
                    <div class="r-diff-after">
                        <div class="r-diff-text prose-sm">${renderMarkdown(afterMatch[1].trim())}</div>
                    </div>
                </div>
            </div>
        `;
    }

    const arrowMatch = content.match(/([^\n]+?)\s*[→>-]+\s*([^\n]+)/);
    if (arrowMatch && arrowMatch[1].trim() !== arrowMatch[2].trim()) {
        return `
            <div class="r-diff-block">
                <div class="r-diff-header">
                    <span class="r-diff-icon">🔍</span>
                    <span class="r-diff-title">${escHtml(cleanTitle)}</span>
                </div>
                <div class="r-diff-body">
                    <div class="r-diff-before">
                        <div class="r-diff-label"><svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>原文</div>
                        <div class="r-diff-text prose-sm">${escHtml(arrowMatch[1].trim())}</div>
                    </div>
                    <div class="r-diff-arrow">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7m0 0l-7-7m7 7V3"/></svg>
                        优化后
                    </div>
                    <div class="r-diff-after">
                        <div class="r-diff-text prose-sm">${escHtml(arrowMatch[2].trim())}</div>
                    </div>
                </div>
            </div>
        `;
    }

    const restContent = content.replace(/^#{1,3}[^\n]*\n?/gm, '').trim();
    return `
        <div class="r-suggestion-card warn">
            <span class="r-card-icon">🔍</span>
            <div class="r-card-body">
                <div class="r-card-title">${escHtml(cleanTitle)}</div>
                <div class="r-card-desc prose prose-sm">${renderMarkdown(restContent)}</div>
            </div>
        </div>
    `;
}

// ---------- Project tab renderer ----------
function renderProjectTabs(container, fullText) {
    const sections = parseSections(fullText);

    const tabDefs = [
        { key: '素材解读',   emoji: '📖', label: '素材解读',   accent: 'blue'   },
        { key: '完整项目',   emoji: '🎯', label: '完整讲述链路', accent: 'indigo' },
        { key: '数据补充',   emoji: '⚠️', label: '数据补充清单', accent: 'amber' },
        { key: '高频追问',   emoji: '🔥', label: '高频追问',   accent: 'red'   },
        { key: '3分钟',      emoji: '📝', label: '3分钟精华版', accent: 'emerald' },
    ];

    const matched = tabDefs.map(def => {
        const sec = sections.find(s =>
            s.title.includes(def.key) ||
            (def.emoji && s.emoji === def.emoji) ||
            s.title.includes(def.label)
        );
        return { ...def, content: sec ? sec.content.trim() : '' };
    }).filter(t => t.content);

    if (!matched.length) {
        container.innerHTML = `<div class="structured-output-fallback prose prose-sm max-w-none">${renderMarkdown(fullText)}</div>`;
        return;
    }

    const navItems = matched.map((t, i) => `
        <button class="output-tab-btn ${i === 0 ? 'active' : ''}"
                onclick="switchOutputTab('project', ${i})" data-tab="${i}">
            ${t.emoji ? `<span class="tab-emoji">${t.emoji}</span>` : ''}<span>${t.label}</span>
        </button>
    `).join('');

    const panels = matched.map((t, i) => `
        <div class="output-tab-panel ${i === 0 ? 'active' : ''}" data-panel="${i}">
            ${renderProjectTabContent(t)}
        </div>
    `).join('');

    container.innerHTML = `
        <div class="output-tabs">
            <div class="output-tab-sticky">
                <nav class="output-tab-nav">${navItems}</nav>
            </div>
            <div class="output-tab-panels">${panels}</div>
        </div>
    `;
}

function renderProjectTabContent(tab) {
    const key = tab.key;
    const md  = tab.content;

    if (key === '完整项目') {
        const blocks = splitByH3(md);
        if (blocks.length <= 1) return `<div class="prose">${renderMarkdown(md)}</div>`;
        return `<div class="star-chain">${blocks.map((b, i) => renderStarStep(i + 1, b.title, b.content, i === 0)).join('')}</div>`;
    }

    if (key === '数据补充') {
        return renderDataGapTable(md);
    }

    if (key === '高频追问') {
        const blocks = splitByH3(md);
        if (blocks.length > 1) {
            return `<div class="qa-list">${blocks.map((b, i) => renderQACard(i + 1, b.title, b.content)).join('')}</div>`;
        }
        return renderQAFromList(md);
    }

    if (key === '3分钟') {
        return renderPitchBlock(md);
    }

    if (key === '素材解读') {
        // Parse as bullet points or structured notes
        const bullets = md.split('\n').filter(l => /^[-\*\d]/.test(l.trim()));
        if (bullets.length >= 3) {
            return `
                <div class="素材笔记-grid">
                    ${bullets.map(b => `<div class="素材笔记-item">${renderMarkdown(b.trim())}</div>`).join('')}
                </div>
            `;
        }
        return `<div class="prose">${renderMarkdown(md)}</div>`;
    }

    return `<div class="prose">${renderMarkdown(md)}</div>`;
}

function renderStarStep(num, title, content, openByDefault) {
    const id = `star-${Math.random().toString(36).slice(2, 7)}`;
    const stepLabels = ['', 'Situation', 'Task', 'Action', 'Result', 'Impact', 'Highlight', 'Summary'];
    const label = stepLabels[num] || `Step ${num}`;
    const cleanTitle = title.replace(/^#+/g, '').replace(/[\*\#]/g, '').trim();

    const colors = ['#818cf8', '#a78bfa', '#c084fc', '#e879f9', '#f472b6', '#fb7185', '#f87171'];
    const color = colors[(num - 1) % colors.length];

    return `
        <div class="star-step ${openByDefault ? 'open' : ''}" id="${id}">
            <div class="star-step-header" onclick="toggleStarSection('${id}')">
                <div class="star-step-num" style="background:${color}20;color:${color}">${num}</div>
                <div class="star-step-meta">
                    <span class="star-step-label" style="color:${color}">${label}</span>
                    <span class="star-step-title">${escHtml(cleanTitle)}</span>
                </div>
                <svg class="star-section-chevron w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
                </svg>
            </div>
            <div class="star-step-body">
                <div class="prose">${renderMarkdown(content)}</div>
            </div>
        </div>
    `;
}

function renderPitchBlock(md) {
    const cleaned = md.replace(/^#{1,3}[^\n]*\n/gm, '').trim();
    return `
        <div class="pitch-block">
            <div class="pitch-block-header">
                <span class="pitch-block-badge">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"/>
                    </svg>
                    面试话术 · 建议 3 分钟内讲完
                </span>
            </div>
            <div class="pitch-block-text">${escHtml(cleaned)}</div>
            <div class="pitch-block-actions">
                <button class="pitch-copy-btn" onclick="copyPitchText(this, \`${cleaned.replace(/`/g, '\\`').replace(/\$/g, '\\$')}\`)">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
                    复制话术
                </button>
            </div>
        </div>
    `;
}

function copyPitchText(btn, text) {
    navigator.clipboard.writeText(text).then(() => {
        const orig = btn.innerHTML;
        btn.innerHTML = `<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>已复制`;
        btn.classList.add('copied');
        setTimeout(() => { btn.innerHTML = orig; btn.classList.remove('copied'); }, 2000);
    });
}

function toggleStarSection(id) {
    document.getElementById(id)?.classList.toggle('open');
}

function renderQACard(rank, title, content) {
    const id = `qa-${Math.random().toString(36).slice(2,7)}`;
    const rankClass = rank <= 3 ? 'high' : rank <= 6 ? 'mid' : 'low';

    // Try to extract "追问意图" and "参考话术"
    const intentMatch = content.match(/(?:追问意图|考察)[：:]\s*([^\n]+)/i);
    const answerMatch = content.match(/(?:参考话术|应对策略|回答)[：:]\s*([\s\S]+?)(?=\n\n|$)/i);
    const intent  = intentMatch ? intentMatch[1].trim() : '';
    const answer  = answerMatch ? answerMatch[1].trim() : content.replace(/^#{1,3}[^\n]*/gm, '').trim();

    return `
        <div class="qa-card" id="${id}">
            <div class="qa-card-header" onclick="toggleQACard('${id}')">
                <span class="qa-rank ${rankClass}">${rank}</span>
                <span class="qa-question">${escHtml(title)}</span>
                <svg class="qa-chevron w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
                </svg>
            </div>
            <div class="qa-card-body">
                ${intent ? `<div class="qa-intent">${escHtml(intent)}</div>` : ''}
                <div class="qa-answer">${escHtml(answer)}</div>
            </div>
        </div>
    `;
}

function renderQAFromList(md) {
    const items = md.split(/\n(?=\d+\.\s)/);
    if (items.length < 2) return `<div class="prose">${renderMarkdown(md)}</div>`;
    return `<div class="qa-list">${items.filter(s => s.trim()).map((item, i) => {
        const titleMatch = item.match(/^\d+\.\s+\*{0,2}([^\n*]+)\*{0,2}/);
        const title   = titleMatch ? titleMatch[1].trim() : `问题 ${i + 1}`;
        const content = item.replace(/^\d+\.\s+\*{0,2}[^\n]*\*{0,2}\n?/, '').trim();
        return renderQACard(i + 1, title, content);
    }).join('')}</div>`;
}

function renderDataGapTable(md) {
    const rows = md.split('\n').filter(l => l.startsWith('|') && !l.match(/^\|[-\s|]+\|$/));
    if (rows.length >= 2) {
        const headers = rows[0].split('|').filter(c => c.trim()).map(c => c.trim());
        const dataRows = rows.slice(1);
        return `
            <div class="data-gap-table-wrap">
                <table class="data-gap-table">
                    <thead><tr>${headers.map(h => `<th>${escHtml(h)}</th>`).join('')}</tr></thead>
                    <tbody>
                        ${dataRows.map(r => {
                            const cells = r.split('|').filter(c => c.trim()).map(c => c.trim());
                            return `<tr>${cells.map(c => `<td>${escHtml(c)}</td>`).join('')}</tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }
    return `<div class="prose">${renderMarkdown(md)}</div>`;
}

function toggleQACard(id) {
    document.getElementById(id)?.classList.toggle('open');
}

function splitByH3(text) {
    // When top-level sections are ###, sub-items are #### — detect and adapt
    const hasH3 = /^### /m.test(text);
    const subPat = hasH3 ? /^#### (.*)/ : /^### (.*)/;

    const lines = text.split('\n');
    const blocks = [];
    let current = null;
    for (const line of lines) {
        const h = line.match(subPat);
        if (h) {
            if (current) blocks.push(current);
            current = { title: h[1].trim(), content: '' };
        } else if (current) {
            current.content += line + '\n';
        }
    }
    if (current) blocks.push(current);
    return blocks;
}

function escHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// ========== Init ==========
document.addEventListener('DOMContentLoaded', () => {
    loadCompanies();
    setupDragDrop();
    setupFileInputs();
});
