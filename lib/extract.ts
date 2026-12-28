import JSZip from "jszip";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
export const TEXT_EXT=["txt","md","csv","json","html","htm","rtf","log"];
export const IMAGE_EXT=["jpg","jpeg","png","webp","gif","bmp","heic"];
export const SUPPORTED=[...TEXT_EXT,...IMAGE_EXT,"pdf","pptx","ppt","docx","doc","xlsx","xls","odt","odp","ods","epub","zip"];
export function clean(s:string){return s.replace(/\s+/g," ").trim().slice(0,60000)}
async function zipXmlText(buf:Buffer,pattern:RegExp){const zip=await JSZip.loadAsync(buf);const parts:string[]=[];for(const name of Object.keys(zip.files).sort()){if(pattern.test(name)){const xml=await zip.files[name].async("string");parts.push(xml.replace(/<[^>]+>/g," "))}}return clean(parts.join(" "))}
export async function extractBuffer(name:string,buf:Buffer):Promise<{status:string;reason:string;text:string}>{
 const ext=(name.split(".").pop()??"").toLowerCase();
 if(!SUPPORTED.includes(ext))return{status:"unsupported",reason:`Format .${ext} not readable yet.`,text:""};
 if(IMAGE_EXT.includes(ext))return{status:"needs-ocr",reason:"Image indexed. OCR needs live AI vision key.",text:""};
 try{let text="";
  if(TEXT_EXT.includes(ext))text=clean(buf.toString("utf-8").replace(/<[^>]+>/g," "));
  else if(ext==="pdf"){const pdf=await getDocumentProxy(new Uint8Array(buf));const out=await extractText(pdf,{mergePages:true});text=clean(Array.isArray(out.text)?out.text.join(" "):out.text)}
  else if(ext==="docx")text=clean((await mammoth.extractRawText({buffer:buf})).value);
  else if(ext==="odt")text=await zipXmlText(buf,/content\.xml$/);
  else if(ext==="pptx"||ext==="odp")text=await zipXmlText(buf,/(slides\/slide\d+\.xml|content\.xml)$/);
  else if(ext==="xlsx"||ext==="ods")text=await zipXmlText(buf,/(sharedStrings\.xml|content\.xml)$/);
  else if(["ppt","doc","xls"].includes(ext))return{status:"needs-convert",reason:`Old .${ext} format. Save as .${ext}x for full reading.`,text:""};
  else if(ext==="epub"||ext==="zip")text=await zipXmlText(buf,/\.(xhtml|html|xml|txt|md)$/);
  if(!text)return{status:"needs-ocr",reason:"No readable text. Scanned file, OCR needed.",text:""};
  return{status:"ready",reason:`${text.split(" ").length} words indexed.`,text};
 }catch{return{status:"unsupported",reason:"File could not be read.",text:""}}
}
export function chunkText(text:string,size=1200){const out:string[]=[];for(let i=0;i<text.length;i+=size)out.push(text.slice(i,i+size));return out.slice(0,40)}
