import { ArrowUpRight, Github, ShieldCheck, UploadCloud, Wrench } from "lucide-react";

const tools = [
  ["upload_image_to_github", "Upload an image to the Storage repository and receive a verified public RAW URL."],
  ["list_media", "List images already stored under a brand and platform folder."],
  ["get_media_config", "Read the non-secret repository configuration and upload limits."]
];

export default function Home() {
  const endpoint = "https://fennark-media.vercel.app/api/mcp";
  return <main className="shell">
    <header className="topbar">
      <a className="wordmark" href="#"><span className="brand-mark small">F<span>/</span>M</span><span>FENNARK <b>MEDIA</b></span></a>
      <span className="live-dot">MCP SERVER</span>
    </header>
    <section className="hero">
      <div><p className="eyebrow">FENNARK SYSTEMS / MEDIA INFRASTRUCTURE</p><h1>Media, <em>connected.</em></h1><p className="hero-copy">A remote Model Context Protocol server for managing Fennark media assets. Connect it to ChatGPT or another MCP client and let the tools handle uploads, verification, and asset discovery.</p></div>
      <div className="hero-stamp"><Wrench size={22}/><strong> MCP </strong><span>STREAMABLE<br/>HTTP</span></div>
    </section>
    <section className="panel" style={{padding:28,marginBottom:24}}>
      <p className="eyebrow">CONNECTION ENDPOINT</p>
      <h2 style={{marginBottom:12}}>Add this MCP server</h2>
      <div className="url-box"><code>{endpoint}</code><button onClick={undefined} aria-label="MCP endpoint">↗</button></div>
      <p className="verified-note"><ShieldCheck size={15}/> Authenticated endpoint. The GitHub token stays server-side and is never sent to the MCP client.</p>
    </section>
    <section className="panel" style={{padding:28}}>
      <p className="eyebrow">AVAILABLE TOOLS / 03</p><h2 style={{marginBottom:20}}>What this server can do</h2>
      <div className="pipeline">{tools.map(([name,description],i)=><div className="pipeline-item" key={name}><span>0{i+1}</span><div><strong>{name}</strong><small>{description}</small></div><ArrowUpRight size={16}/></div>)}</div>
    </section>
    <footer className="footer"><span>FENNARK MEDIA © 2026</span><span>PRIVATE MEDIA INFRASTRUCTURE</span><a href="https://github.com/rutujdhodapkar/fennark-media" target="_blank" rel="noreferrer"><Github size={14}/> SOURCE CODE</a></footer>
  </main>;
}
