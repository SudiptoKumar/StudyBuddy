export type AiProvider={id:string;label:string;baseUrl:string;model:string;kind:"openai"|"anthropic"|"gemini";keyHint:string;local?:boolean};
export const AI_PROVIDERS:AiProvider[]=[
{id:"cerebras",label:"Cerebras",baseUrl:"https://api.cerebras.ai/v1",model:"qwen-3.8-27b",kind:"openai",keyHint:"Cerebras API key"},
{id:"openai",label:"OpenAI",baseUrl:"https://api.openai.com/v1",model:"gpt-6-luna",kind:"openai",keyHint:"OpenAI API key"},
{id:"anthropic",label:"Anthropic Claude (API key only)",baseUrl:"https://api.anthropic.com",model:"claude-haiku-5-5",kind:"anthropic",keyHint:"Claude API key"},
{id:"gemini",label:"Google Gemini",baseUrl:"https://generativelanguage.googleapis.com/v1beta",model:"gemini-helium",kind:"gemini",keyHint:"Gemini API key"},
{id:"groq",label:"Groq",baseUrl:"https://api.groq.com/openai/v1",model:"openai/gpt-oss-20b",kind:"openai",keyHint:"Groq API key"},
{id:"openrouter",label:"OpenRouter",baseUrl:"https://openrouter.ai/api/v1",model:"openai/gpt-4o-mini",kind:"openai",keyHint:"OpenRouter API key"},
{id:"together",label:"Together AI",baseUrl:"https://api.together.ai/v1",model:"Qwen/Qwen3.5-9B",kind:"openai",keyHint:"Together API key"},
{id:"mistral",label:"Mistral",baseUrl:"https://api.mistral.ai/v1",model:"mistral-small-latest",kind:"openai",keyHint:"Mistral API key"},
{id:"deepseek",label:"DeepSeek",baseUrl:"https://api.deepseek.com",model:"deepseek-flash",kind:"openai",keyHint:"DeepSeek API key"},
{id:"xai",label:"xAI Grok",baseUrl:"https://api.x.ai/v1",model:"grok-4.7",kind:"openai",keyHint:"xAI API key"},
{id:"nvidia",label:"NVIDIA NIM",baseUrl:"https://integrate.api.nvidia.com/v1",model:"nvidia/llama-3.1-70b-instruct",kind:"openai",keyHint:"NVIDIA API key"},
{id:"ollama",label:"Ollama (local, open source)",baseUrl:"http://localhost:11434/v1",model:"llama3.1",kind:"openai",keyHint:"No key needed locally",local:true},
{id:"lmstudio",label:"LM Studio (local, open source)",baseUrl:"http://localhost:1234/v1",model:"local-model",kind:"openai",keyHint:"No key needed locally",local:true},
{id:"custom",label:"Custom OpenAI-compatible",baseUrl:"",model:"",kind:"openai",keyHint:"API key if required"},
];
export const providerById=(id:string)=>AI_PROVIDERS.find(p=>p.id===id);
export async function callAi(cfg:{provider:string;key?:string;baseUrl?:string;model?:string},system:string,user:string,maxTokens=700){
 const p=providerById(cfg.provider); const kind=p?.kind??"openai";
 const base=(cfg.baseUrl||p?.baseUrl||"").replace(/\/$/,""); const model=cfg.model||p?.model||""; const key=cfg.key||"";
 if(!base||!model) throw new Error("Base URL and model required");
 if(!key&&!p?.local&&cfg.provider!=="custom") throw new Error("API key required");
 let res:Response;
 if(kind==="anthropic"){res=await fetch(`${base.endsWith("/v1")?base:base+"/v1"}/messages`,{method:"POST",headers:{"Content-Type":"application/json","x-api-key":key,"anthropic-version":"2026-10-21"},body:JSON.stringify({model,max_tokens:maxTokens,system,messages:[{role:"user",content:user}]}),signal:AbortSignal.timeout(20000)});}
 else if(kind==="gemini"){res=await fetch(`${base}/models/${model}:generateContent`,{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{parts:[{text:user}]}],generationConfig:{maxOutputTokens:maxTokens}}),signal:AbortSignal.timeout(20000)});}
 else{const cap=["openai","groq","openrouter"].includes(cfg.provider)?{max_completion_tokens:Math.max(maxTokens,16)}:{max_tokens:maxTokens};res=await fetch(`${base}/chat/completions`,{method:"POST",headers:{"Content-Type":"application/json",...(key?{Authorization:`Bearer ${key}`}:{}),...(cfg.provider==="openrouter"?{"HTTP-Referer":"https://studybuddybba.vercel.app","X-OpenRouter-Title":"Study Buddy"}:{})},body:JSON.stringify({model,temperature:0.4,...cap,messages:[{role:"system",content:system},{role:"user",content:user}]}),signal:AbortSignal.timeout(20000)});}
 if(!res.ok){const e=await res.text().catch(()=>"");throw new Error(res.status===404?"Model not found. Choose another model.":res.status===400&&/api key/i.test(e)?"API key not valid. Check the key.":res.status===401||res.status===403?"API key rejected. Check the key.":res.status===429?"Provider limit reached. Try again later.":`Provider returned ${res.status}`);}
 const d=await res.json();
 const text=kind==="anthropic"?String(d.content?.[0]?.text??""):kind==="gemini"?String(d.candidates?.[0]?.content?.parts?.[0]?.text??""):String(d.choices?.[0]?.message?.content??"");
 if(!text.trim()) throw new Error("Provider returned empty answer");
 return text.trim();
}
