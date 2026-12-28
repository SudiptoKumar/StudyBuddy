import { NextRequest, NextResponse } from "next/server";
import { findCourse } from "@/lib/courses";
import { notesMarkdown } from "@/lib/notes";
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";
import { jsPDF } from "jspdf";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const format = String(body.format ?? "md");
  const course = findCourse(String(body.courseId ?? ""));
  const chapter = course?.chapters.find(
    (c) => c.id === String(body.chapterId ?? ""),
  );
  if (!course || !chapter)
    return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
  const md: string =
    typeof body.content === "string" && body.content.trim()
      ? body.content
      : notesMarkdown(course, chapter);
  const filename = `${chapter.id}-notes.${format}`;

  if (format === "md") {
    return new NextResponse(md, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }
  if (format === "pdf") {
    const doc = new jsPDF();
    const lines = doc.splitTextToSize(
      md.replace(/^#+\s/gm, ""),
      180,
    ) as string[];
    let y = 15;
    for (const line of lines) {
      if (y > 285) {
        doc.addPage();
        y = 15;
      }
      doc.text(line, 15, y);
      y += 6;
    }
    const buf = Buffer.from(doc.output("arraybuffer"));
    return new NextResponse(buf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }
  if (format === "docx") {
    const paragraphs = md.split("\n").map((line) => {
      if (line.startsWith("# "))
        return new Paragraph({
          text: line.slice(2),
          heading: HeadingLevel.HEADING_1,
        });
      if (line.startsWith("## "))
        return new Paragraph({
          text: line.slice(3),
          heading: HeadingLevel.HEADING_2,
        });
      return new Paragraph({ children: [new TextRun(line)] });
    });
    const doc = new Document({ sections: [{ children: paragraphs }] });
    const buf = await Packer.toBuffer(doc);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }
  return NextResponse.json({ error: "Use md, pdf or docx" }, { status: 400 });
}
