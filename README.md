# AI 求职助手

一个 AI 驱动的求职全流程助手，帮助你准备面试、优化简历、整理项目经历。

## 核心功能

### 1. Mock 面试
- AI 扮演字节跳动、阿里巴巴、快手、腾讯、美团等大厂资深产品面试官
- 根据 JD 要求和简历内容进行针对性提问
- 支持项目深挖、开放题、行为面试等多种题型
- 可选压力面模式，考察抗压能力
- 面试结束后生成详细评估报告

### 2. 简历优化
- 基于大厂 HR 视角全面分析简历
- 提供结构、内容、关键词匹配等多维度优化建议
- 支持针对特定公司定制优化
- 可结合目标 JD 精准匹配

### 3. 项目整理
- 用 STAR 法则整理项目经历
- 量化结果、提炼亮点
- 提供精简版/标准版/完整版三种描述
- 预测面试追问并给出应对策略

## 快速开始（本地运行）

### 1. 安装依赖

```bash
pip3 install -r requirements.txt
```

### 2. 配置 API

复制 `.env.example` 为 `.env`，填入你的 API Key：

```bash
cp .env.example .env
```

编辑 `.env` 文件，支持 OpenAI、DeepSeek、智谱等 OpenAI 兼容接口：

```env
OPENAI_API_KEY=sk-your-api-key
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o
```

### 3. 启动服务

```bash
python3 -m uvicorn app.main:app --reload --port 8000
```

打开浏览器访问 http://localhost:8000

## 技术栈

- **后端**：FastAPI + SSE 流式响应
- **前端**：TailwindCSS + Vanilla JS
- **LLM**：OpenAI 兼容 API（支持 GPT-4o / DeepSeek / 智谱等）

## 项目结构

```
project/
├── app/
│   ├── main.py           # FastAPI 主入口
│   ├── config.py          # 配置管理
│   ├── models.py          # 数据模型
│   ├── routers/
│   │   ├── interview.py   # 面试 API
│   │   ├── resume.py      # 简历 API
│   │   └── project.py     # 项目整理 API
│   ├── services/
│   │   └── llm.py         # LLM 服务
│   └── prompts/
│       ├── interview.py    # 面试提示词
│       ├── resume.py       # 简历提示词
│       └── project.py      # 项目提示词
├── static/
│   ├── index.html         # 前端页面
│   ├── css/style.css
│   └── js/app.js
├── Dockerfile
├── requirements.txt
└── .env.example
```


支持的部署平台：Render、Fly.io、Google Cloud Run、阿里云 ECS 等。
