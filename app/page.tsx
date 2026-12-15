"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, Clipboard, CloudUpload, Github, Image as ImageIcon, KeyRound, Layers3, Link2, LockKeyhole, ShieldCheck, Sparkles, Trash2 } from "lucide-react";

type Brand = "sourceyard" | "works" | "fennark";
type Platform = "linkedin" | "instagram" | "x" | "general";
type UploadRecord = { name: string; url: string; path: string; brand: Brand; platform: Platform; size: number; createdAt: string };

const brands: { id: Brand; label: string; description: string }[] = [
  { id: "sourceyard", label: "SourceYard", description: "Marketplace creative" },
  { id: "works", label: "Works by Fennark", description: "Student project services" },
  { id: "fennark", label: "Fennark", description: "Company / umbrella brand" },
];

export default function Home() {
  const [secret, setSecret] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [brand, setBrand] = useState<Brand>("sourceyard");
  const [platform, setPlatform] = useState<Platform>("linkedin");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [latest, setLatest] = useState<UploadRecord | null>(null);
  const [history, setHistory] = useState<UploadRecord[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const sizeLabel = useMemo(() => file ? file.size < 1024 * 1024 ? (file.size / 1024).toFixed(0) + " KB" : (file.size / 1024 / 1024).toFixed(2) + " MB" : "PNG, JPG, WEBP, GIF · up to 7 MB", [file]);

  function unlock() {
    if (secret.trim().length < 12) { setMessage("Enter your media access key."); return; }
    sessionStorage.setItem("fennark-media-key", secret.trim());
    setUnlocked(true); setMessage("");
    try { setHistory(JSON.parse(localStorage.getItem("fennark-media-history") || "[]")); } catch {}
  }

  function choose(f?: File) {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(f.type)) { setMessage("Unsupported format. Use JPEG, PNG, WEBP, or GIF."); return; }
    if (f.size > 7 * 1024 * 1024) { setMessage("File exceeds the 7 MB limit. Compress it first."); return; }
    setFile(f); setMessage(""); setLatest(null);
  }

  async function upload() {
    if (!file) return;
    setBusy(true); setMessage("");
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
        reader.onerror = reject; reader.readAsDataURL(file);
      });
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + (sessionStorage.getItem("fennark-media-key") || secret) },
        body: JSON.stringify({ filename: file.name, mimeType: file.type, base64, brand, platform }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed.");
      const record: UploadRecord = { name: data.filename, url: data.rawUrl, path: data.path, brand, platform, size: file.size, createdAt: new Date().toISOString() };
      setLatest(record);
      const next = [record, ...history].slice(0, 30);
      setHistory(next); localStorage.setItem("fennark-media-history", JSON.stringify(next));
      setMessage("Uploaded and verified. RAW URL is live.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  async function copy(value: string) {
    await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1400);
  }

  function logout() { sessionStorage.removeItem("fennark-media-key"); setSecret(""); setUnlocked(false); setFile(null); setLatest(null); }

  if (!unlocked) return <main className="gate">
    <div className="gate-card">
      <div className="brand-mark">F<span>/</span>M</div>
      <p className="eyebrow">FENNARK SYSTEMS / 001</p>
      <h1>Media, <em>under control.</em></h1>
      <p className="muted">A secure asset pipeline for the Fennark ecosystem. Sign in with your media access key.</p>
      <label className="field-label" htmlFor="access">MEDIA ACCESS KEY</label>
      <div className="input-wrap"><KeyRound size={17}/><input id="access" type="password" value={secret} onChange={e=>setSecret(e.target.value)} onKeyDown={e=>e.key==="Enter"&&unlock()} placeholder="Enter access key" autoComplete="current-password"/></div>
      <button className="button primary full" onClick={unlock}><LockKeyhole size={16}/> Unlock workspace <ArrowUpRight size={16}/></button>
      {message && <p className="notice error">{message}</p>}
      <div className="secure-note"><ShieldCheck size={15}/> Key stays in this browser session. Never share it publicly.</div>
    </div>
    <div className="gate-foot">FENNARK MEDIA <span>PRIVATE WORKSPACE</span></div>
  </main>;

  return <main className="shell">
    <header className="topbar">
      <a className="wordmark" href="#"><span className="brand-mark small">F<span>/</span>M</span><span>FENNARK <b>MEDIA</b></span></a>
      <div className="top-actions"><span className="live-dot">PRIVATE WORKSPACE</span><button className="icon-button" title="Lock workspace" onClick={logout}><LockKeyhole size={17}/></button></div>
    </header>
    <section className="hero">
      <div><p className="eyebrow">ASSET PIPELINE / DASHBOARD</p><h1>One upload.<br/><em>Everywhere.</em></h1><p className="hero-copy">Move campaign assets into GitHub, verify the public RAW URL, and hand it to Buffer or any publishing workflow. No more broken image links.</p></div>
      <div className="hero-stamp"><Layers3 size={22}/><strong>01</strong><span>UPLOAD<br/>CONTROL</span></div>
    </section>
    <div className="stats-row"><div><span className="stat-num">{history.length.toString().padStart(2,"0")}</span><span className="stat-label">THIS SESSION'S UPLOADS</span></div><div><span className="stat-num">7 MB</span><span className="stat-label">MAX FILE SIZE</span></div><div><span className="stat-num">RAW</span><span className="stat-label">PUBLIC DELIVERY URL</span></div><div className="status-pill"><span className="live-dot"/> GITHUB PIPELINE READY</div></div>
    <div className="workspace">
      <section className="panel upload-panel">
        <div className="panel-head"><div><p className="eyebrow">01 / NEW ASSET</p><h2>Upload creative</h2></div><span className="step-number">01</span></div>
        <div className={"dropzone " + (file ? "has-file" : "")} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();choose(e.dataTransfer.files[0]);}} onClick={()=>inputRef.current?.click()}>
          <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={e=>choose(e.target.files?.[0])}/>
          {file ? <><div className="file-icon"><ImageIcon size={23}/></div><strong>{file.name}</strong><span>{sizeLabel} · ready to upload</span><button className="text-button" onClick={e=>{e.stopPropagation();setFile(null);}}>Remove file</button></> : <><div className="upload-icon"><CloudUpload size={25}/></div><strong>Drop an image here</strong><span>or click to browse your files</span><small>{sizeLabel}</small></>}
        </div>
        {file && <div className="preview"><img src={URL.createObjectURL(file)} alt="Selected asset preview"/><div><strong>Preview ready</strong><span>Image is validated before it reaches GitHub.</span></div></div>}
        <div className="form-grid">
          <div><label className="field-label">BRAND DESTINATION</label><select value={brand} onChange={e=>setBrand(e.target.value as Brand)}>{brands.map(b=><option key={b.id} value={b.id}>{b.label}</option>)}</select></div>
          <div><label className="field-label">CHANNEL</label><select value={platform} onChange={e=>setPlatform(e.target.value as Platform)}><option value="linkedin">LinkedIn</option><option value="instagram">Instagram</option><option value="x">X / Twitter</option><option value="general">General</option></select></div>
        </div>
        <div className="path-preview"><span>DESTINATION PATH</span><code>{brand}/{platform}/{file ? file.name.toLowerCase().replace(/[^a-z0-9._-]/g,"-") : "your-image.png"}</code></div>
        <button className="button primary full upload-cta" disabled={!file || busy} onClick={upload}>{busy ? <><span className="spinner"/> Uploading & verifying…</> : <><CloudUpload size={17}/> Upload to GitHub <ArrowUpRight size={16}/></>}</button>
        {message && <p className={"notice " + (message.toLowerCase().includes("failed") || message.toLowerCase().includes("exceeds") || message.toLowerCase().includes("unsupported") ? "error" : "success")}>{message}</p>}
      </section>
      <section className="panel result-panel">
        <div className="panel-head"><div><p className="eyebrow">02 / DELIVERY</p><h2>Verified RAW URL</h2></div><span className="step-number">02</span></div>
        {latest ? <div className="result-content"><div className="success-badge"><Check size={15}/> LIVE & VERIFIED</div><div className="result-image"><img src={latest.url} alt={latest.name}/></div><p className="field-label">PUBLIC IMAGE URL</p><div className="url-box"><code>{latest.url}</code><button onClick={()=>copy(latest.url)} aria-label="Copy URL">{copied?<Check size={16}/>:<Clipboard size={16}/>}</button></div><button className="button secondary full" onClick={()=>window.open(latest.url,"_blank")}><Link2 size={16}/> Open RAW asset <ArrowUpRight size={15}/></button><p className="verified-note"><ShieldCheck size={15}/> HTTP 200 + image content-type confirmed before returning this link.</p></div> : <div className="empty-result"><div className="empty-icon"><ImageIcon size={25}/></div><h3>Your next asset<br/>lands here.</h3><p>Upload an image to generate a verified, public GitHub RAW URL.</p><div className="empty-line"/></div>}
        <div className="pipeline"><div className="pipeline-item"><span>01</span><div><strong>Validate</strong><small>Format, size & file signature</small></div><Check size={15}/></div><div className="pipeline-item"><span>02</span><div><strong>Commit</strong><small>Binary bytes stored in GitHub</small></div><Check size={15}/></div><div className="pipeline-item"><span>03</span><div><strong>Verify</strong><small>RAW URL + MIME response</small></div><Check size={15}/></div></div>
      </section>
    </div>
    <section className="history-section"><div className="section-heading"><div><p className="eyebrow">03 / RECENT ACTIVITY</p><h2>Recent uploads</h2></div><span>{history.length} ITEMS</span></div>
      {history.length ? <div className="history-list">{history.map((item,i)=><div className="history-item" key={item.url+i}><img src={item.url} alt=""/><div className="history-info"><strong>{item.name}</strong><span>{item.brand} / {item.platform} · {new Date(item.createdAt).toLocaleString()}</span></div><button className="icon-button" onClick={()=>copy(item.url)} title="Copy RAW URL"><Clipboard size={16}/></button><a className="icon-button" href={item.url} target="_blank" rel="noreferrer" title="Open image"><ArrowUpRight size={16}/></a></div>)}</div> : <div className="history-empty">No uploads in this browser session yet.</div>}
    </section>
    <footer className="footer"><span>FENNARK MEDIA © 2026</span><span>BUILT FOR THE FENNARK ECOSYSTEM <Sparkles size={13}/></span><a href="https://github.com/rutujdhodapkar/fennark-media" target="_blank" rel="noreferrer"><Github size={14}/> SOURCE CODE</a></footer>
  </main>;
}