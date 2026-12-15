import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";
const Input = z.object({
  filename: z.string().min(1).max(180),
  mimeType: z.enum(["image/jpeg","image/png","image/webp","image/gif"]),
  base64: z.string().min(8),
  brand: z.enum(["sourceyard","works","fennark"]).default("fennark"),
  platform: z.enum(["linkedin","instagram","x","general"]).default("general"),
});
const SECRET = () => process.env.MEDIA_MCP_SECRET || "";
const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };

async function upload(args: z.infer<typeof Input>) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Server is missing GITHUB_TOKEN.");
  const owner = process.env.GITHUB_OWNER || "rutujdhodapkar";
  const repo = process.env.GITHUB_REPO || "Storage";
  const branch = process.env.GITHUB_BRANCH || "main";
  const max = 7 * 1024 * 1024;
  const bytes = Buffer.from(args.base64, "base64");
  if (!bytes.length || bytes.length > max) throw new Error("Image must be between 1 byte and 7 MB.");
  const sig = args.mimeType === "image/jpeg" ? bytes[0]===255&&bytes[1]===216&&bytes[2]===255 :
    args.mimeType === "image/png" ? bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) :
    args.mimeType === "image/webp" ? bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP" :
    ["GIF87a","GIF89a"].includes(bytes.toString("ascii",0,6));
  if (!sig) throw new Error("File signature does not match mimeType.");
  const clean = (v:string) => v.toLowerCase().replace(/[^a-z0-9_-]/g,"-").replace(/-+/g,"-").slice(0,32)||"general";
  const ext = { "image/jpeg":"jpg", "image/png":"png", "image/webp":"webp", "image/gif":"gif" }[args.mimeType];
  const stem = args.filename.replace(/\.[^.]+$/,"").toLowerCase().replace(/[^a-z0-9_-]/g,"-").slice(0,60)||"asset";
  const filename = `${stem}-${Date.now()}.${ext}`;
  const path = `${clean(args.brand)}/${clean(args.platform)}/${filename}`;
  const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
    method:"PUT", headers:{Authorization:`Bearer ${token}`,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"},
    body:JSON.stringify({message:`media: add ${path}`,content:bytes.toString("base64"),branch}),cache:"no-store"
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "GitHub upload failed.");
  const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
  const check = await fetch(rawUrl,{method:"HEAD",cache:"no-store"});
  const contentType = check.headers.get("content-type") || "";
  if (!check.ok || !contentType.startsWith("image/")) throw new Error("Committed, but RAW URL did not pass image verification. Ensure the repo is public.");
  return {filename,path,rawUrl,contentType,size:bytes.length,commit:data.commit?.sha};
}

function json(id: unknown, result: unknown) { return NextResponse.json({jsonrpc:"2.0",id,result}, {headers}); }
function error(id: unknown, code: number, message: string) { return NextResponse.json({jsonrpc:"2.0",id,error:{code,message}}, {headers}); }

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  if (!SECRET() || auth !== "Bearer " + SECRET()) return error(null,-32001,"Unauthorized");
  let body: any;
  try { body = await req.json(); } catch { return error(null,-32700,"Invalid JSON"); }
  const id = body?.id ?? null;
  if (body?.jsonrpc !== "2.0" || typeof body?.method !== "string") return error(id,-32600,"Invalid request");
  if (body.method === "initialize") return json(id,{protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"fennark-media",version:"1.0.0"}});
  if (body.method === "notifications/initialized" || body.method === "notifications/cancelled") return new NextResponse(null,{status:202});
  if (body.method === "ping") return json(id,{});
  if (body.method === "tools/list") return json(id,{tools:[
    {name:"upload_image_to_github",description:"Upload an image to the Fennark GitHub media repository and return a verified public GitHub RAW URL. Supply the complete base64-encoded image bytes, not a data URL.",inputSchema:{type:"object",properties:{filename:{type:"string"},mimeType:{type:"string",enum:["image/jpeg","image/png","image/webp","image/gif"]},base64:{type:"string"},brand:{type:"string",enum:["sourceyard","works","fennark"]},platform:{type:"string",enum:["linkedin","instagram","x","general"]}},required:["filename","mimeType","base64"]}},
    {name:"get_media_config",description:"Return non-secret media storage configuration and upload limits.",inputSchema:{type:"object",properties:{}}}
  ]});
  if (body.method === "tools/call") {
    const name = body.params?.name;
    const args = body.params?.arguments || {};
    try {
      if (name === "get_media_config") return json(id,{content:[{type:"text",text:JSON.stringify({owner:process.env.GITHUB_OWNER||"rutujdhodapkar",repository:process.env.GITHUB_REPO||"Storage",branch:process.env.GITHUB_BRANCH||"main",maxUploadBytes:7*1024*1024,acceptedTypes:["image/jpeg","image/png","image/webp","image/gif"]})}]});
      if (name === "upload_image_to_github") {
        const parsed = Input.parse(args);
        const result = await upload(parsed);
        return json(id,{content:[{type:"text",text:JSON.stringify(result)}],structuredContent:result,isError:false});
      }
      return error(id,-32602,"Unknown tool.");
    } catch (e) { return json(id,{content:[{type:"text",text:e instanceof Error?e.message:"Tool failed"}],isError:true}); }
  }
  return error(id,-32601,"Method not found");
}

export async function GET() {
  return NextResponse.json({name:"Fennark Media MCP",endpoint:"/api/mcp",transport:"Streamable HTTP (JSON)",authentication:"Bearer token required",tools:["upload_image_to_github","get_media_config"]});
}