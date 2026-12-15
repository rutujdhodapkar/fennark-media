import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 7 * 1024 * 1024;
const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

async function uploadImage(input: {
  filename: string;
  mimeType: (typeof allowedTypes)[number];
  base64: string;
  brand: "sourceyard" | "works" | "fennark";
  platform: "linkedin" | "instagram" | "x" | "general";
}) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Server configuration is incomplete: GITHUB_TOKEN is missing.");

  const owner = process.env.GITHUB_OWNER || "rutujdhodapkar";
  const repo = process.env.GITHUB_REPO || "Storage";
  const branch = process.env.GITHUB_BRANCH || "main";
  const bytes = Buffer.from(input.base64.replace(/^data:[^,]+,/, ""), "base64");
  if (!bytes.length || bytes.length > MAX_BYTES) throw new Error("Image must be between 1 byte and 7 MB.");

  const signatures: Record<string, boolean> = {
    "image/jpeg": bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    "image/png": bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
    "image/webp": bytes.length > 12 && bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP",
    "image/gif": bytes.length > 6 && ["GIF87a","GIF89a"].includes(bytes.toString("ascii",0,6))
  };
  if (!signatures[input.mimeType]) throw new Error("The file signature does not match the declared image type.");

  const safe = (value: string) => value.toLowerCase().replace(/[^a-z0-9_-]/g,"-").replace(/-+/g,"-").slice(0,48) || "asset";
  const ext = { "image/jpeg":"jpg", "image/png":"png", "image/webp":"webp", "image/gif":"gif" }[input.mimeType];
  const filename = safe(input.filename.replace(/\.[^.]+$/, "")) + "-" + Date.now() + "." + ext;
  const path = `${input.brand}/${input.platform}/${filename}`;

  const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ message: `media: add ${path}`, content: bytes.toString("base64"), branch }),
    cache: "no-store"
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || `GitHub upload failed (${response.status}).`);

  const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
  const verify = await fetch(rawUrl, { method: "HEAD", cache: "no-store" });
  const contentType = verify.headers.get("content-type") || "";
  if (!verify.ok || !contentType.startsWith("image/")) {
    throw new Error("The commit succeeded, but the public RAW URL could not be verified. Confirm the Storage repository is public.");
  }
  return { filename, path, rawUrl, contentType, size: bytes.length, commit: result.commit?.sha };
}

const handler = createMcpHandler(() => {
  const server = new McpServer({ name: "fennark-media", version: "1.1.0" });

  server.registerTool(
    "upload_image_to_github",
    {
      title: "Upload image to Fennark Media",
      description: "Upload an image to the configured GitHub Storage repository. Returns a verified public GitHub RAW URL. Provide base64-encoded image bytes, not a local file path.",
      inputSchema: {
        filename: z.string().min(1).max(180),
        mimeType: z.enum(allowedTypes),
        base64: z.string().min(12),
        brand: z.enum(["sourceyard","works","fennark"]).default("fennark"),
        platform: z.enum(["linkedin","instagram","x","general"]).default("general")
      }
    },
    async (input) => {
      try {
        const result = await uploadImage(input);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result };
      } catch (error) {
        return { content: [{ type: "text", text: error instanceof Error ? error.message : "Upload failed." }], isError: true };
      }
    }
  );

  server.registerTool(
    "get_media_config",
    {
      title: "Get media configuration",
      description: "Return non-secret information about the media repository, supported image formats, and upload limits.",
      inputSchema: z.object({})
    },
    async (_args: Record<string, never>) => {
      const config = {
        owner: process.env.GITHUB_OWNER || "rutujdhodapkar",
        repository: process.env.GITHUB_REPO || "Storage",
        branch: process.env.GITHUB_BRANCH || "main",
        maxUploadBytes: MAX_BYTES,
        acceptedTypes: allowedTypes
      };
      return { content: [{ type: "text" as const, text: JSON.stringify(config, null, 2) }], structuredContent: config };
    }
  );

  server.registerTool(
    "list_media",
    {
      title: "List media assets",
      description: "List image files in a brand/channel folder in the configured GitHub Storage repository.",
      inputSchema: {
        brand: z.enum(["sourceyard","works","fennark"]),
        platform: z.enum(["linkedin","instagram","x","general"]).default("general")
      }
    },
    async ({ brand, platform }) => {
      const token = process.env.GITHUB_TOKEN;
      if (!token) return { content: [{ type: "text", text: "Server configuration is incomplete: GITHUB_TOKEN is missing." }], isError: true };
      const owner = process.env.GITHUB_OWNER || "rutujdhodapkar";
      const repo = process.env.GITHUB_REPO || "Storage";
      const branch = process.env.GITHUB_BRANCH || "main";
      const path = `${brand}/${platform}`;
      const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
        cache: "no-store"
      });
      if (response.status === 404) return { content: [{ type: "text", text: "No files found in this folder yet." }] };
      const data = await response.json();
      if (!response.ok) return { content: [{ type: "text", text: data.message || "GitHub listing failed." }], isError: true };
      const files = Array.isArray(data) ? data.filter((item: any) => item.type === "file").map((item: any) => ({
        name: item.name, path: item.path, size: item.size,
        rawUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${item.path}`
      })) : [];
      return { content: [{ type: "text", text: JSON.stringify(files, null, 2) }], structuredContent: { files } };
    }
  );

  return server;
});

async function authorized(request: Request) {
  const expected = process.env.MCP_BEARER_TOKEN;
  if (!expected) return new Response("MCP_BEARER_TOKEN is not configured.", { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${expected}`) {
    return new Response("Unauthorized", { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  return handler.fetch(request);
}

export const GET = authorized;
export const POST = authorized;
export const DELETE = authorized;
export async function OPTIONS() { return new Response(null, { status: 204 }); }
