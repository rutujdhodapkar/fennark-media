import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
const OWNER = process.env.GITHUB_OWNER || "rutujdhodapkar";
const REPO = process.env.GITHUB_REPO || "Storage";
const BRANCH = process.env.GITHUB_BRANCH || "main";
const MAX_BYTES = 7 * 1024 * 1024;
const TYPES: Record<string, { ext: string; signature: (b: Buffer) => boolean }> = {
  "image/jpeg": { ext: "jpg", signature: b => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", signature: b => b.length > 8 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) },
  "image/webp": { ext: "webp", signature: b => b.length > 12 && b.toString("ascii",0,4)==="RIFF" && b.toString("ascii",8,12)==="WEBP" },
  "image/gif": { ext: "gif", signature: b => b.length > 6 && ["GIF87a","GIF89a"].includes(b.toString("ascii",0,6)) },
};
function safeSegment(s: string) { return s.toLowerCase().replace(/[^a-z0-9_-]/g,"-").replace(/-+/g,"-").slice(0,32) || "general"; }
function safeFilename(s: string, ext: string) { const stem = s.replace(/\.[^.]+$/,"").toLowerCase().replace(/[^a-z0-9_-]/g,"-").replace(/-+/g,"-").slice(0,65) || "asset"; return stem + "-" + Date.now() + "." + ext; }

export async function POST(req: NextRequest) {
  try {
    const expected = process.env.MEDIA_MCP_SECRET;
    const auth = req.headers.get("authorization") || "";
    if (!expected || auth !== "Bearer " + expected) return NextResponse.json({ error: "Unauthorized. Check your media access key." }, { status: 401 });
    const token = process.env.GITHUB_TOKEN;
    if (!token) return NextResponse.json({ error: "GitHub token is not configured on the server yet." }, { status: 503 });
    const body = await req.json();
    const { filename, mimeType, base64, brand, platform } = body;
    if (!filename || typeof base64 !== "string" || !TYPES[mimeType]) return NextResponse.json({ error: "Invalid image payload." }, { status: 400 });
    const bytes = Buffer.from(base64, "base64");
    if (!bytes.length || bytes.length > MAX_BYTES) return NextResponse.json({ error: "Image must be between 1 byte and 7 MB." }, { status: 413 });
    if (!TYPES[mimeType].signature(bytes)) return NextResponse.json({ error: "File signature does not match the declared image type." }, { status: 415 });
    const brandKey = ["sourceyard","works","fennark"].includes(brand) ? brand : "fennark";
    const platformKey = ["linkedin","instagram","x","general"].includes(platform) ? platform : "general";
    const name = safeFilename(String(filename), TYPES[mimeType].ext);
    const path = `${brandKey}/${platformKey}/${name}`;
    const api = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`;
    const gh = await fetch(api, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" },
      body: JSON.stringify({ message: `media: add ${brandKey}/${platformKey}/${name}`, content: bytes.toString("base64"), branch: BRANCH }),
      cache: "no-store",
    });
    const payload = await gh.json();
    if (!gh.ok) return NextResponse.json({ error: payload.message || "GitHub rejected the upload.", details: payload.errors }, { status: gh.status });
    const rawUrl = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${path}`;
    const verify = await fetch(rawUrl, { method: "HEAD", cache: "no-store" });
    const contentType = verify.headers.get("content-type") || "";
    if (!verify.ok || !contentType.startsWith("image/")) return NextResponse.json({ error: "GitHub committed the file, but RAW verification failed. Check repository visibility and branch settings.", path, status: verify.status, contentType }, { status: 502 });
    return NextResponse.json({ ok: true, filename: name, path, rawUrl, contentType, size: bytes.length, commit: payload.commit?.sha });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unexpected upload error." }, { status: 500 });
  }
}