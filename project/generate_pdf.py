import openpyxl
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.colors import HexColor
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    PageBreak, HRFlowable
)
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.enums import TA_LEFT, TA_CENTER

pdfmetrics.registerFont(TTFont("CHS", "/System/Library/Fonts/STHeiti Light.ttc", subfontIndex=0))
pdfmetrics.registerFont(TTFont("CHS-Bold", "/System/Library/Fonts/STHeiti Medium.ttc", subfontIndex=0))

TITLE_STYLE = ParagraphStyle(
    "Title", fontName="CHS-Bold", fontSize=18, leading=26,
    alignment=TA_CENTER, spaceAfter=12, textColor=HexColor("#1a1a1a"),
)
H1 = ParagraphStyle(
    "H1", fontName="CHS-Bold", fontSize=14, leading=20,
    spaceBefore=18, spaceAfter=8, textColor=HexColor("#222222"),
)
H2 = ParagraphStyle(
    "H2", fontName="CHS-Bold", fontSize=12, leading=17,
    spaceBefore=12, spaceAfter=6, textColor=HexColor("#333333"),
)
BODY = ParagraphStyle(
    "Body", fontName="CHS", fontSize=10, leading=16,
    spaceBefore=2, spaceAfter=4, textColor=HexColor("#333333"),
)
BODY_INDENT = ParagraphStyle(
    "BodyIndent", parent=BODY, leftIndent=12,
)
LABEL = ParagraphStyle(
    "Label", fontName="CHS-Bold", fontSize=10, leading=16,
    spaceBefore=8, spaceAfter=2, textColor=HexColor("#0055aa"),
)

def clean(text):
    if text is None:
        return ""
    s = str(text).strip()
    s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    s = s.replace("\n", "<br/>")
    return s


def build_pdf():
    wb = openpyxl.load_workbook("项目笔记.xlsx")
    ws = wb["美团看病买药功能上线——对症找药"]

    rows = []
    for row in ws.iter_rows(min_row=1, max_row=ws.max_row, max_col=ws.max_column, values_only=True):
        rows.append(row)

    story = []
    doc = SimpleDocTemplate(
        "美团看病买药功能上线_对症找药.pdf",
        pagesize=A4,
        leftMargin=20 * mm, rightMargin=20 * mm,
        topMargin=20 * mm, bottomMargin=20 * mm,
    )

    story.append(Paragraph("美团看病买药功能上线——对症找药", TITLE_STYLE))
    story.append(Spacer(1, 6 * mm))
    story.append(HRFlowable(width="100%", thickness=1, color=HexColor("#cccccc")))
    story.append(Spacer(1, 4 * mm))

    SECTION_HEADERS = {
        "【项目背景】", "【项目指标】", "【动作、项目流程】", "【结果】",
        "【数据集方案设计】", "【模型效果测试方案设计】",
    }
    STAR_LABELS = {"S", "T", "A", "R",
                   "S\n业务背景\n项目背景", "A\n\"Why、How\"",
                   "核心指标", "最大难点", "权衡与取舍", "复盘&下一步"}

    def is_section_header(val):
        if not val:
            return False
        v = str(val).strip()
        for h in SECTION_HEADERS:
            if v.startswith(h):
                return True
        return False

    def is_star_label(val):
        if not val:
            return False
        return str(val).strip() in STAR_LABELS

    def is_major_section_title(val):
        if not val:
            return False
        v = str(val).strip()
        return v in (
            "提高通用模型的专业性",
            "设计用户购药链路闭环",
            "场景化健康管理功能——AI解读体检报告",
            "模型风险控制",
        )

    for i, row in enumerate(rows):
        a_val = row[0] if len(row) > 0 else None
        b_val = row[1] if len(row) > 1 else None
        h_val = row[7] if len(row) > 7 else None

        a_str = str(a_val).strip() if a_val else ""
        b_str = str(b_val).strip() if b_val else ""
        h_str = str(h_val).strip() if h_val else ""

        if not a_str and not b_str and not h_str:
            continue

        if i == 0 and a_str == "美团医药事业部——产品实习生":
            story.append(Paragraph(clean(a_str), H1))
            continue

        if is_major_section_title(a_str):
            story.append(Spacer(1, 6 * mm))
            story.append(HRFlowable(width="100%", thickness=0.5, color=HexColor("#999999")))
            story.append(Spacer(1, 2 * mm))
            story.append(Paragraph(clean(a_str), H1))
            if h_str:
                story.append(Paragraph(clean(h_str), BODY_INDENT))
            continue

        if is_section_header(a_str):
            story.append(Spacer(1, 4 * mm))
            story.append(Paragraph(clean(a_str), H2))
            continue

        if is_star_label(a_str):
            story.append(Spacer(1, 3 * mm))
            label_text = a_str.replace("\n", " / ")
            story.append(Paragraph(clean(label_text), LABEL))
            if b_str:
                story.append(Paragraph(clean(b_str), BODY_INDENT))
            if h_str:
                story.append(Spacer(1, 2 * mm))
                story.append(Paragraph(clean(h_str), BODY_INDENT))
            continue

        if a_str and not b_str:
            story.append(Paragraph(clean(a_str), BODY))
        elif a_str and b_str:
            story.append(Paragraph(clean(a_str), LABEL))
            story.append(Paragraph(clean(b_str), BODY_INDENT))
        elif b_str:
            story.append(Paragraph(clean(b_str), BODY_INDENT))

        if h_str and not is_star_label(a_str) and not is_major_section_title(a_str):
            story.append(Paragraph(clean(h_str), BODY_INDENT))

    doc.build(story)
    print("PDF generated: 美团看病买药功能上线_对症找药.pdf")


if __name__ == "__main__":
    build_pdf()
