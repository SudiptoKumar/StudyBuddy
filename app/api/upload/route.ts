import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

const MAX = 10 * 1024 * 1024;
const TEXT_EXT = ["txt", "md", "csv", "json", "html", "htm", "rtf", "log"];
const IMAGE_EXT = ["jpg", "jpeg", "png", "webp", "gif", "bmp", "heic"];
const SUPPORTED = [...TEXT_EXT, ...IMAGE_EXT, "pdf", "pptx", "ppt", "docx", "doc", "xlsx", "xls", "odt", "odp", "ods", "epub", "zip"];

function clean(s: string) { return s.replace(/\s+/g, " ").trim().slice(0, 12000); }
async function zipXmlText(buf: Buffer, pattern: RegExp) {
  const zip = await JSZip.loadAsync(buf);
  const parts: string[] = [];
  for (const name of Object.keys(zip.files).sort()) {
    if (pattern.test(name)) {
      const xml = await zip.files[name].async("string");
      parts.push(xml.replace(/<[^>]+>/g, " "));
    }
  }
  return clean(parts.join(" "));
}

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ status: "unsupported", reason: "No file received." }, { status: 400 });
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const meta = { name: file.name, size: file.size, type: file.type || ext, ext };
  if (file.size > MAX) return NextResponse.json({ ...meta, status: "unsupported", reason: "File is larger than 10 MB limit." }, { status: 413 });
  if (!SUPPORTED.includes(ext)) {
    return NextResponse.json({ ...meta, status: "unsupported", reason: `Format .${ext} is not a study format we can read yet. Try PDF, PPTX, DOCX, TXT, MD, XLSX, CSV or image.` });
  }
  if (IMAGE_EXT.includes(ext)) {
    return NextResponse.json({ ...meta, status: "needs-ocr", reason: "Image saved in list. Handwritten note OCR needs live AI vision key. Add AI_API_KEY to read handwriting.", preview: "" });
  }
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    let text = "";
    if (TEXT_EXT.includes(ext)) text = clean(buf.toString("utf-8").replace(/<[^>]+>/g, " "));
    else if (ext === "pdf") {
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const out = await extractText(pdf, { mergePages: true });
      text = clean(Array.isArray(out.text) ? out.text.join(" ") : out.text);
    } else if (ext === "docx" || ext === "odt") {
      if (ext === "docx") text = clean((await mammoth.extractRawText({ buffer: buf })).value);
      else text = await zipXmlText(buf, /content\.xml$/);
    } else if (ext === "pptx" || ext === "odp") text = await zipXmlText(buf, /(slides\/slide\d+\.xml|content\.xml)$/);
    else if (ext === "xlsx" || ext === "ods") text = await zipXmlText(buf, /(sharedStrings\.xml|content\.xml)$/);
    else if (["ppt", "doc", "xls"].includes(ext)) {
      return NextResponse.json({ ...meta, status: "needs-convert", reason: `Old .${ext} format received. Please save as .${ext}x in Office or Google Drive, then upload again for full text reading. File is listed, not lost.`, preview: "" });
    } else if (ext === "epub" || ext === "zip") text = await zipXmlText(buf, /\.(xhtml|html|xml|txt|md)$/);

    if (!text) return NextResponse.json({ ...meta, status: "needs-ocr", reason: "No readable text found. This may be scanned pages. OCR needs live AI vision key.", preview: "" });
    const words = text.split(" ").length;
    return NextResponse.json({ ...meta, status: "ready", reason: `Text extracted. ${words} words ready for class, quiz and notes.`, preview: text.slice(0, 1200), words });
  } catch {
    return NextResponse.json({ ...meta, status: "unsupported", reason: "File could not be read. It may be damaged or password protected. Try exporting again as PDF or DOCX." }, { status: 422 });
  }
}
export async function GET() {
  return NextResponse.json({ ok: true, maxSizeMB: 10, formats: SUPPORTED });
}
