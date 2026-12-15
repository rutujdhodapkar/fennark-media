import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import sharp from "sharp";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 7 * 1024 * 1024;
const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageMime = (typeof allowedTypes)[number];

const mimeByFormat: Record<string, ImageMime> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif"
};

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

function decodeBase64(value: string) {
  const encoded = value.replace(/^data:[^,]+,/, "").replace(/\s/g, "");
  if (!encoded || encoded.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    throw new Error("Invalid Base64 image payload.");
  }
  const bytes = Buffer.from(encoded, "base64");
  if (!bytes.length || bytes.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "")) {
    throw new Error("Base64 payload could not be decoded without data loss.");
  }
  return bytes;
}

async function normalizeImage(bytes: Buffer, declaredMime: ImageMime) {
  let image: sharp.Sharp;
  try {
    image = sharp(bytes, { failOn: "error", animated: false, limitInputPixels: 80_000_000 });
    const metadata = await image.metadata();
    if (!metadata.format || !mimeByFormat[metadata.format]) {
      throw new Error("Unsupported or unreadable image format.");
    }
    const actualMime = mimeByFormat[metadata.format];
    if (actualMime !== declaredMime) {
      throw new Error(`Declared MIME type ${declaredMime} does not match decoded image type ${actualMime}.`);
    }
    if (!metadata.width || !metadata.height || metadata.width < 1 || metadata.height < 1) {
      throw new Error("Image dimensions are invalid.");
    }
    if (metadata.width > 12000 || metadata.height > 12000 || metadata.width * metadata.height > 80_000_000) {
      throw new Error("Image dimensions exceed the 80-megapixel safety limit.");
    }

    // Decode every pixel and re-encode. This rejects truncated files and strips
    // malformed trailing data/metadata before the bytes enter the upload pipeline.
    let normalized: Buffer;
    if (metadata.format === "jpeg") {
      normalized = await image.rotate().jpeg({ quality: 92, mozjpeg: true }).toBuffer();
    } else if (metadata.format === "png") {
      normalized = await image.rotate().png({ compressionLevel: 9 }).toBuffer();
    } else if (metadata.format === "webp") {
      normalized = await image.rotate().webp({ quality: 92 }).toBuffer();
    } else {
      // Use the first frame for social-media artwork; animated GIFs are not
      // silently flattened into a GIF with a mismatched frame count.
      normalized = await sharp(bytes, { page: 0, pages: 1, failOn: "error" }).rotate().png().toBuffer();
      return { bytes: normalized, mimeType: "image/png" as ImageMime, extension: "png", width: metadata.width, height: metadata.height };
    }

    const finalMeta = await sharp(normalized, { failOn: "error" }).metadata();
    if (!finalMeta.width || !finalMeta.height) throw new Error("Normalized image failed its decode check.");
    return {
      bytes: normalized,
      mimeType: actualMime,
      extension: metadata.format === "jpeg" ? "jpg" : metadata.format,
      width: finalMeta.width,
      height: finalMeta.height
    };
  } catch (error) {
    throw new Error(error instanceof Error ? `Image validation failed: ${error.message}` : "Image validation failed.");
  }
}

async function uploadImage(input: {
  filename: string;
  mimeType: ImageMime;
  base64: string;
  brand: "sourceyard" | "works" | "fennark";
  platform: "linkedin" | "instagram" | "x" | "general";
}) {
  const token = process.env.GITHUB_TOKEN;
  const bufferToken = process.env.BUFFER_API_KEY;
  const bufferOrganizationId = process.env.BUFFER_ORGANIZATION_ID || "6a51e594d95010c269bb8620";
  if (!token) throw new Error("Server configuration is incomplete: GITHUB_TOKEN is missing.");
  if (!bufferToken) throw new Error("Server configuration is incomplete: BUFFER_API_KEY is missing.");

  const owner = process.env.GITHUB_OWNER || "rutujdhodapkar";
  const repo = process.env.GITHUB_REPO || "Storage";
  const branch = process.env.GITHUB_BRANCH || "main";

  const inputBytes = decodeBase64(input.base64);
  if (inputBytes.length > MAX_BYTES) throw new Error("Image must be 7 MB or smaller.");
  const normalized = await normalizeImage(inputBytes, input.mimeType);
  if (normalized.bytes.length > MAX_BYTES) throw new Error("Normalized image exceeds the 7 MB upload limit.");

  const safe = (value: string) => value.toLowerCase().replace(/[^a-z0-9_-]/g, "-").replace(/-+/g, "-").slice(0, 48) || "asset";
  const filename = safe(input.filename.replace(/\.[^.]+$/, "")) + "-" + Date.now() + "." + normalized.extension;
  const path = `${input.brand}/${input.platform}/${filename}`;
  const originalHash = sha256(normalized.bytes);

  const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ message: `media: add verified ${path}`, content: normalized.bytes.toString("base64"), branch }),
    cache: "no-store"
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || `GitHub upload failed (${response.status}).`);

  const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
  // HEAD only proves that a URL exists. Fetch and hash the actual bytes instead.
  const verify = await fetch(rawUrl, { cache: "no-store" });
  if (!verify.ok) throw new Error(`GitHub commit succeeded, but RAW download failed (${verify.status}).`);
  const downloaded = Buffer.from(await verify.arrayBuffer());
  const downloadedType = (verify.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (downloadedType !== normalized.mimeType) throw new Error(`GitHub RAW MIME mismatch: expected ${normalized.mimeType}, got ${downloadedType || "missing"}.`);
  if (downloaded.length !== normalized.bytes.length || sha256(downloaded) !== originalHash) {
    throw new Error("GitHub RAW verification failed: downloaded bytes differ from the validated image. Buffer import was blocked.");
  }
  // Decode the downloaded copy too, so GitHub delivery is independently verified.
  await sharp(downloaded, { failOn: "error" }).metadata();

  const bufferResponse = await fetch("https://uploads.buffer.com/uploads/url", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${bufferToken}`,
      "Content-Type": "application/json",
      Prefer: "wait=30"
    },
    body: JSON.stringify({
      url: rawUrl,
      metadata: { name: filename, organizationId: bufferOrganizationId }
    }),
    cache: "no-store"
  });
  const bufferText = await bufferResponse.text();
  let payload: any;
  try { payload = bufferText ? JSON.parse(bufferText) : {}; }
  catch { payload = { message: bufferText }; }

  if (!bufferResponse.ok) {
    const reason = payload.error || payload.message || bufferText || `HTTP ${bufferResponse.status}`;
    throw new Error(`GitHub image verified, but Buffer import failed: ${reason}`);
  }
  const asset = payload.data?.asset || payload.data || payload.asset || payload;
  const bufferAssetId = asset.id || payload.id;
  if (!bufferAssetId) throw new Error("GitHub image verified, but Buffer returned no asset ID.");
  const status = asset.status || payload.status || (bufferResponse.status === 202 ? "processing" : "unknown");

  return {
    filename, path, rawUrl, mimeType: normalized.mimeType,
    width: normalized.width, height: normalized.height,
    size: normalized.bytes.length, sha256: originalHash,
    githubVerified: true, githubDownloadedBytes: downloaded.length,
    commit: result.commit?.sha, bufferAssetId,
    bufferAssetStatus: status, bufferAssetType: asset.type || payload.type || "image",
    bufferOrganizationId,
    schedulingAllowed: status === "ready"
  };
}


async function uploadImageFromUrl(input: {
  imageUrl: string;
  filename: string;
  brand: "sourceyard" | "works" | "fennark";
  platform: "linkedin" | "instagram" | "x" | "general";
}) {
  const url = new URL(input.imageUrl);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Image URL must be a public HTTPS URL without embedded credentials.");
  }
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "::1" ||
      /^10\\./.test(host) || /^192\\.168\\./.test(host) || /^172\\.(1[6-9]|2[0-9]|3[01])\\./.test(host)) {
    throw new Error("Private or local image URLs are not allowed.");
  }
  const response = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Could not fetch source image (${response.status}).`);
  const mimeType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() as ImageMime;
  if (!allowedTypes.includes(mimeType)) throw new Error(`Unsupported source image MIME type: ${mimeType || "missing"}.`);
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > MAX_BYTES) throw new Error("Source image exceeds the 7 MB upload limit.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) throw new Error("Fetched image is empty or exceeds the 7 MB upload limit.");
  // This is the missing conversion step: fetch real image bytes, encode them
  // to Base64 server-side, then run the exact same strict upload pipeline.
  const base64 = bytes.toString("base64");
  return uploadImage({
    filename: input.filename,
    mimeType,
    base64,
    brand: input.brand,
    platform: input.platform
  });
}

const handler = createMcpHandler(() => {
  const server = new McpServer({ name: "fennark-media", version: "1.3.0" });

  server.registerTool(
    "upload_image_to_github",
    {
      title: "Validate, store and import image to Buffer",
      description: "Strictly decode and re-encode an image, upload it to GitHub Storage, download the public RAW URL and verify its byte-for-byte SHA-256 match, then import it into Buffer. Returns the Buffer asset ID and whether scheduling is allowed. Provide base64-encoded image bytes, not a local file path.",
      inputSchema: {
        filename: z.string().min(1).max(180),
        mimeType: z.enum(allowedTypes),
        base64: z.string().min(12),
        brand: z.enum(["sourceyard", "works", "fennark"]).default("fennark"),
        platform: z.enum(["linkedin", "instagram", "x", "general"]).default("general")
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
    "upload_image_from_url",
    {
      title: "Fetch, Base64-encode, validate and upload image",
      description: "Accept a publicly accessible HTTPS image URL, fetch the actual binary image, convert those bytes to Base64 inside Fennark Media, then run the same image validation, GitHub SHA-256 verification and Buffer import pipeline. Use this when the generated image is hosted at a public HTTPS URL; do not pass a local filesystem path.",
      inputSchema: {
        imageUrl: z.string().url(),
        filename: z.string().min(1).max(180),
        brand: z.enum(["sourceyard", "works", "fennark"]).default("fennark"),
        platform: z.enum(["linkedin", "instagram", "x", "general"]).default("general")
      }
    },
    async (input) => {
      try {
        const result = await uploadImageFromUrl(input);
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result };
      } catch (error) {
        return { content: [{ type: "text", text: error instanceof Error ? error.message : "URL image upload failed." }], isError: true };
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
        acceptedTypes: allowedTypes,
        bufferConfigured: Boolean(process.env.BUFFER_API_KEY),
        bufferOrganizationId: process.env.BUFFER_ORGANIZATION_ID || "6a51e594d95010c269bb8620",
        imageDecodeValidation: true,
        githubByteHashVerification: true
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
        brand: z.enum(["sourceyard", "works", "fennark"]),
        platform: z.enum(["linkedin", "instagram", "x", "general"]).default("general")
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

export const GET = (request: Request) => handler.fetch(request);
export const POST = (request: Request) => handler.fetch(request);
export const DELETE = (request: Request) => handler.fetch(request);
export async function OPTIONS() { return new Response(null, { status: 204 }); }
