// Muse sync job: Drive (connected in Muse, no Google Cloud Console) -> Neon index.
// Run by Muse when Karn adds files:
//   node scripts/sync-drive-to-neon.mjs
// Writes index to Neon directly if DATABASE_URL is in Muse env, else posts to
// https://study-buddy-bba.vercel.app/api/sources/ingest with SYNC_SECRET header,
// else saves local index JSON outside repo for later ingest. Secrets never in repo.
import { execFileSync } from "child_process";
import fs from "fs"; import path from "path"; import os from "os";
const FOLDER="1fQkA6ldZrvWl7f5YA5BIOIPUAGFWHCOO";
const CLI="/opt/hatch/bin/hatch_gws_cli";
const cache=path.join(os.homedir(),"workspace","study-buddy-drive-cache");fs.mkdirSync(cache,{recursive:true});
function cli(args){return JSON.parse(execFileSync(CLI,args,{encoding:"utf8",maxBuffer:64*1024*1024}))}
function list(folder,pathName,out,depth=0){
 const d=cli(["drive","files","list","--params",JSON.stringify({q:`'${folder}' in parents and trashed=false`,pageSize:100,fields:"files(id,name,mimeType,size,modifiedTime)"})]);
 for(const f of d.files||[]){
  if(f.mimeType==="application/vnd.google-apps.folder"){if(depth<4)list(f.id,pathName?`${pathName}/${f.name}`:f.name,out,depth+1)}
  else out.push({...f,folder:pathName});
 }
}
const files=[];list(FOLDER,"7th Semester",files);
console.log(`Drive files: ${files.length}`);
// Download + extract with app deps
const {default:JSZip}=await import("jszip");const {default:mammoth}=await import("mammoth");
const {extractText,getDocumentProxy}=await import("unpdf");
const clean=s=>s.replace(/\s+/g," ").trim().slice(0,60000);
async function zipText(buf,re){const z=await JSZip.loadAsync(buf);const p=[];for(const n of Object.keys(z.files).sort())if(re.test(n))p.push((await z.files[n].async("string")).replace(/<[^>]+>/g," "));return clean(p.join(" "))}
async function extract(name,buf){const ext=(name.split(".").pop()||"").toLowerCase();
 try{
  if(["txt","md","csv","json","html","rtf"].includes(ext))return clean(buf.toString("utf8").replace(/<[^>]+>/g," "));
  if(ext==="pdf"){const pdf=await getDocumentProxy(new Uint8Array(buf));const o=await extractText(pdf,{mergePages:true});return clean(Array.isArray(o.text)?o.text.join(" "):o.text)}
  if(ext==="docx")return clean((await mammoth.extractRawText({buffer:buf})).value);
  if(ext==="pptx"||ext==="odp")return zipText(buf,/(slides\/slide\d+\.xml|content\.xml)$/);
  if(ext==="xlsx"||ext==="ods")return zipText(buf,/(sharedStrings\.xml|content\.xml)$/);
  if(ext==="odt")return zipText(buf,/content\.xml$/);
  if(ext==="epub"||ext==="zip")return zipText(buf,/\.(xhtml|html|xml|txt|md)$/);
 }catch{} return "";
}
const index=[];
for(const f of files){
 const size=Number(f.size||0);let text="",status="unsupported";
 if(size>0&&size<=10*1024*1024&&!f.mimeType.startsWith("application/vnd.google-apps.")){
  const dest=path.join(cache,f.id+"-"+f.name.replace(/[^\w.-]+/g,"_"));
  try{execFileSync(CLI,["drive","files","get","--params",JSON.stringify({fileId:f.id,alt:"media"}),"--output",dest],{encoding:"utf8"});
   text=await extract(f.name,fs.readFileSync(dest));status=text?"ready":"needs-ocr";
  }catch{status="unsupported"}
 } else if(f.mimeType.startsWith("image/"))status="needs-ocr";
 const chunks=[];for(let i=0;i<text.length;i+=1200)chunks.push(text.slice(i,i+1200));
 index.push({id:f.id,name:f.name,mime:f.mimeType,size,status,folder:f.folder,modifiedAt:f.modifiedTime,chunks:chunks.slice(0,40)});
 console.log(status,f.folder,"/",f.name,chunks.length,"chunks");
}
const outPath=path.join(os.homedir(),"workspace","study-buddy-drive-index.json");
fs.writeFileSync(outPath,JSON.stringify({syncedAt:new Date().toISOString(),files:index}));
console.log("Index saved:",outPath,"ready:",index.filter(f=>f.status==="ready").length,"/",index.length);
if(process.env.DATABASE_URL){
 const {neon}=await import("@neondatabase/serverless");const sql=neon(process.env.DATABASE_URL);
 await sql`CREATE TABLE IF NOT EXISTS sb_drive_files(id TEXT PRIMARY KEY,name TEXT,mime TEXT,size BIGINT,status TEXT,folder TEXT,modified_at TEXT,synced_at TIMESTAMPTZ DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS sb_drive_chunks(id TEXT PRIMARY KEY,file_id TEXT,file_name TEXT,chunk_index INT,content TEXT)`;
 for(const f of index){
  await sql`INSERT INTO sb_drive_files(id,name,mime,size,status,folder,modified_at) VALUES(${f.id},${f.name},${f.mime},${f.size},${f.status},${f.folder},${f.modifiedAt||null}) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,status=EXCLUDED.status,folder=EXCLUDED.folder,synced_at=now()`;
  await sql`DELETE FROM sb_drive_chunks WHERE file_id=${f.id}`;
  for(let i=0;i<f.chunks.length;i++)await sql`INSERT INTO sb_drive_chunks(id,file_id,file_name,chunk_index,content) VALUES(${f.id+"-"+i},${f.id},${f.name},${i},${f.chunks[i]})`;
 }
 console.log("Neon index updated.");
} else if(process.env.SYNC_SECRET){
 const r=await fetch("https://study-buddy-bba.vercel.app/api/sources/ingest",{method:"POST",headers:{"Content-Type":"application/json","x-sync-secret":process.env.SYNC_SECRET},body:JSON.stringify({files:index})});
 console.log("Ingest:",r.status,await r.text());
} else console.log("No DATABASE_URL/SYNC_SECRET in Muse env: index local only, Neon ingest pending credential route.");
