"use client";
/* eslint-disable @next/next/no-img-element */

import {
  ArrowDownToLine, Check, CheckCircle2, ChevronDown, Clipboard, Download,
  FileArchive, Film, Headphones, Image as ImageIcon, Info, LoaderCircle,
  Music2, RotateCcw, Share2, ShieldCheck, Sparkles, X, Zap,
} from "lucide-react";
import { zipSync } from "fflate";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

type Variant = { format: string; quality?: string; bitrate?: number; mimeType?: string; url: string };
type MediaItem = {
  id: string; type: "video" | "photo" | "animated"; thumbnail?: string;
  width?: number; height?: number; durationMs?: number; variants?: Variant[];
};
type ResolvedPost = {
  platform: "x"; postId: string; author?: { username?: string; displayName?: string };
  text?: string; demo?: boolean; media: MediaItem[];
};
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type AudioJobState = "idle" | "queued" | "processing" | "completed" | "failed";

const DEMO_URL = "https://x.com/demo/status/1234567890123456789";
const loadingSteps = ["กำลังตรวจสอบลิงก์", "กำลังค้นหาโพสต์", "กำลังตรวจจับสื่อ", "กำลังเตรียมตัวเลือกดาวน์โหลด"];

function durationLabel(durationMs?: number) {
  if (!durationMs) return null;
  const totalSeconds = Math.round(durationMs / 1000);
  return `${String(Math.floor(totalSeconds / 60)).padStart(2, "0")}:${String(totalSeconds % 60).padStart(2, "0")}`;
}
function bestVariant(media: MediaItem) { return media.variants?.[0]; }
function fileName(media: MediaItem, variant?: Variant) {
  return `x-media-${media.id}.${variant?.format || (media.type === "photo" ? "jpg" : "mp4")}`;
}
function extractSharedUrl(value: string) {
  return value.match(/https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/[^\s]+/i)?.[0] || value;
}

export default function Home() {
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "result" | "error">("idle");
  const [loadingStep, setLoadingStep] = useState(0);
  const [result, setResult] = useState<ResolvedPost | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [quality, setQuality] = useState<Record<string, number>>({});
  const [zipBusy, setZipBusy] = useState(false);
  const [audioJobs, setAudioJobs] = useState<Record<string, AudioJobState>>({});
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const onInstall = (event: Event) => { event.preventDefault(); setInstallPrompt(event as InstallPromptEvent); };
    window.addEventListener("beforeinstallprompt", onInstall);
    const params = new URLSearchParams(window.location.search);
    const shared = params.get("url") || params.get("text");
    if (shared) {
      const sharedUrl = extractSharedUrl(shared);
      window.history.replaceState({}, "", "/");
      window.setTimeout(() => { setUrl(sharedUrl); analyze(sharedUrl); }, 100);
    }
    return () => window.removeEventListener("beforeinstallprompt", onInstall);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setInterval(() => setLoadingStep((step) => Math.min(step + 1, 3)), 650);
    return () => window.clearInterval(timer);
  }, [status]);

  const selectedItems = useMemo(() => result?.media.filter((media) => selected.has(media.id)) || [], [result, selected]);

  async function analyze(value = url) {
    const cleanUrl = extractSharedUrl(value.trim());
    if (!cleanUrl) { setError("กรุณาวางลิงก์โพสต์จาก X หรือ Twitter ก่อน"); setStatus("error"); return; }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("loading"); setLoadingStep(0); setError(""); setResult(null);
    try {
      const response = await fetch("/api/resolve", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: cleanUrl }), signal: controller.signal,
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message || "วิเคราะห์โพสต์ไม่สำเร็จ");
      const post = payload.data as ResolvedPost;
      setResult(post);
      setSelected(new Set(post.media.map((media) => media.id)));
      setQuality(Object.fromEntries(post.media.map((media) => [media.id, 0])));
      setAudioJobs({});
      setStatus("result"); setUrl(cleanUrl);
    } catch (reason) {
      if ((reason as Error).name === "AbortError") { setStatus("idle"); return; }
      setError(reason instanceof Error ? reason.message : "เกิดข้อผิดพลาด โปรดลองอีกครั้ง");
      setStatus("error");
    }
  }

  async function pasteClipboard() {
    try { setUrl(extractSharedUrl(await navigator.clipboard.readText())); setError(""); }
    catch { setError("เบราว์เซอร์ไม่อนุญาตให้อ่านคลิปบอร์ด กรุณากดค้างแล้ววางลิงก์ในช่องด้านบน"); setStatus("error"); }
  }

  function submit(event: FormEvent) { event.preventDefault(); analyze(); }
  function toggleMedia(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function downloadSelected() {
    if (!selectedItems.length) return;
    if (selectedItems.length === 1) {
      const media = selectedItems[0];
      const variant = media.variants?.[quality[media.id] || 0] || bestVariant(media);
      if (variant?.url) window.open(variant.url, "_blank", "noopener,noreferrer");
      return;
    }
    setZipBusy(true);
    try {
      const entries = await Promise.all(selectedItems.map(async (media) => {
        const variant = media.variants?.[quality[media.id] || 0] || bestVariant(media);
        if (!variant?.url) throw new Error("ไม่พบไฟล์ดาวน์โหลด");
        const response = await fetch(variant.url);
        if (!response.ok) throw new Error("ดาวน์โหลดสื่อบางรายการไม่สำเร็จ");
        return [fileName(media, variant), new Uint8Array(await response.arrayBuffer())] as const;
      }));
      const blob = new Blob([zipSync(Object.fromEntries(entries), { level: 0 })], { type: "application/zip" });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl; anchor.download = `x-media-${result?.postId || "download"}.zip`; anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "สร้างไฟล์ ZIP ไม่สำเร็จ"); setStatus("error");
    } finally { setZipBusy(false); }
  }

  async function convertAudio(mediaId: string) {
    setAudioJobs((current) => ({ ...current, [mediaId]: "queued" }));
    try {
      const response = await fetch("/api/convert/audio", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaId, format: "mp3" }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error?.message || "เริ่มแปลง MP3 ไม่สำเร็จ");
      const jobId = payload.data.jobId as string;
      for (let attempt = 0; attempt < 100; attempt += 1) {
        setAudioJobs((current) => ({ ...current, [mediaId]: "processing" }));
        await new Promise((resolve) => window.setTimeout(resolve, attempt === 0 ? 550 : 1500));
        const jobResponse = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`);
        const jobPayload = await jobResponse.json();
        if (!jobResponse.ok || !jobPayload.ok) throw new Error(jobPayload.error?.message || "ตรวจสอบงาน MP3 ไม่สำเร็จ");
        if (jobPayload.data.status === "failed" || jobPayload.data.status === "expired") throw new Error("แปลง MP3 ไม่สำเร็จหรือไฟล์หมดอายุ");
        if (jobPayload.data.status === "completed" && jobPayload.data.downloadUrl) {
          setAudioJobs((current) => ({ ...current, [mediaId]: "completed" }));
          const anchor = document.createElement("a");
          anchor.href = jobPayload.data.downloadUrl;
          anchor.download = `x-media-${mediaId}.mp3`;
          document.body.appendChild(anchor); anchor.click(); anchor.remove();
          return;
        }
      }
      throw new Error("การแปลง MP3 ใช้เวลานานเกินกำหนด");
    } catch (reason) {
      setAudioJobs((current) => ({ ...current, [mediaId]: "failed" }));
      setError(reason instanceof Error ? reason.message : "แปลง MP3 ไม่สำเร็จ");
    }
  }

  function reset() {
    abortRef.current?.abort(); setUrl(""); setResult(null); setError(""); setSelected(new Set()); setAudioJobs({}); setStatus("idle");
  }
  async function installApp() {
    if (!installPrompt) return; await installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null);
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="X Media Downloader หน้าแรก">
          <span className="brand-mark"><ArrowDownToLine size={20} strokeWidth={2.4} /></span>
          <span><strong>X Media</strong><small>Downloader</small></span>
        </a>
        <div className="top-actions">
          {installPrompt && <button className="install-button" onClick={installApp}><Download size={16} />ติดตั้งแอป</button>}
          <span className="privacy-pill"><ShieldCheck size={15} />ไม่เก็บประวัติ</span>
        </div>
      </header>

      <section className="hero" id="top">
        <div className="eyebrow"><Sparkles size={15} /> เร็ว เรียบง่าย ใช้ได้บนมือถือ</div>
        <h1>ดาวน์โหลดสื่อจาก <span>X</span><br />ในไม่กี่วินาที</h1>
        <p className="hero-copy">วางลิงก์โพสต์ เลือกวิดีโอ รูปภาพ หรือเสียง แล้วบันทึกลงเครื่องได้ทันที</p>

        <form className="resolver-card" onSubmit={submit} noValidate>
          <label htmlFor="post-url">ลิงก์โพสต์ X / Twitter</label>
          <div className="url-field">
            <span className="x-prefix">𝕏</span>
            <input id="post-url" inputMode="url" autoCapitalize="none" autoCorrect="off" value={url}
              onChange={(event) => setUrl(event.target.value)} placeholder="https://x.com/username/status/..." aria-describedby="url-help" />
            {url && <button type="button" className="clear-button" onClick={() => setUrl("")} aria-label="ล้างลิงก์"><X size={18} /></button>}
          </div>
          <div className="form-actions">
            <button type="submit" className="primary-button" disabled={status === "loading"}>
              {status === "loading" ? <LoaderCircle className="spin" size={20} /> : <Zap size={20} fill="currentColor" />}วิเคราะห์ลิงก์
            </button>
            <button type="button" className="secondary-button" onClick={pasteClipboard}><Clipboard size={19} />วางจากคลิปบอร์ด</button>
          </div>
          <p id="url-help" className="form-note"><ShieldCheck size={14} />รองรับเฉพาะโพสต์สาธารณะจาก x.com และ twitter.com</p>
        </form>
        {status === "idle" && <button className="demo-link" onClick={() => { setUrl(DEMO_URL); analyze(DEMO_URL); }}><Sparkles size={16} />ยังไม่มีลิงก์? ลองดูตัวอย่างการทำงาน</button>}
      </section>

      {status === "loading" && (
        <section className="state-panel loading-panel" aria-live="polite">
          <div className="loader-orbit"><LoaderCircle className="spin" size={34} /><span>𝕏</span></div>
          <h2>กำลังวิเคราะห์โพสต์</h2><p className="loading-url">{url}</p>
          <div className="steps">{loadingSteps.map((step, index) => (
            <div key={step} className={index < loadingStep ? "step done" : index === loadingStep ? "step active" : "step"}>
              <span>{index < loadingStep ? <Check size={14} /> : index + 1}</span>{step}
            </div>
          ))}</div>
          <button className="text-button" onClick={() => abortRef.current?.abort()}>ยกเลิก</button>
        </section>
      )}

      {status === "error" && (
        <section className="state-panel error-panel" role="alert">
          <span className="error-icon"><Info size={28} /></span><h2>ยังวิเคราะห์ลิงก์นี้ไม่ได้</h2><p>{error}</p>
          <div className="error-actions">
            <button className="primary-button compact" onClick={() => { setStatus("idle"); setError(""); }}><RotateCcw size={18} />ลองลิงก์อื่น</button>
            <button className="secondary-button compact" onClick={reset}>กลับหน้าแรก</button>
          </div>
        </section>
      )}

      {status === "result" && result && (
        <section className="results-section" aria-live="polite">
          <div className="result-heading">
            <div><span className="success-label"><CheckCircle2 size={16} />พบสื่อแล้ว</span><h2>{result.media.length} รายการจากโพสต์นี้</h2>
              <p>{result.author?.displayName || "X user"} <strong>@{result.author?.username || "unknown"}</strong></p></div>
            <button className="secondary-button compact" onClick={reset}><RotateCcw size={17} />ลิงก์ใหม่</button>
          </div>
          {result.demo && <div className="demo-notice"><Info size={17} /><span><strong>โหมดตัวอย่าง</strong> — ข้อมูลนี้ใช้สำหรับทดลองหน้าจอและขั้นตอนดาวน์โหลด</span></div>}
          {Object.values(audioJobs).includes("failed") && <div className="inline-error"><Info size={17} /><span>{error}</span></div>}
          {result.text && <blockquote>{result.text}</blockquote>}
          <div className="selection-row"><span>เลือกแล้ว {selected.size} จาก {result.media.length}</span>
            <button onClick={() => setSelected(selected.size === result.media.length ? new Set() : new Set(result.media.map((media) => media.id)))}>
              {selected.size === result.media.length ? "ยกเลิกทั้งหมด" : "เลือกทั้งหมด"}</button></div>
          <div className="media-grid">
            {result.media.map((media, index) => {
              const activeVariant = media.variants?.[quality[media.id] || 0];
              const isSelected = selected.has(media.id);
              return (
                <article className={`media-card ${isSelected ? "selected" : ""}`} key={media.id}>
                  <button className="select-check" onClick={() => toggleMedia(media.id)} aria-label={`${isSelected ? "ยกเลิก" : "เลือก"}สื่อรายการ ${index + 1}`} aria-pressed={isSelected}>{isSelected && <Check size={16} />}</button>
                  <div className="preview">
                    {media.thumbnail ? <img src={media.thumbnail} alt={media.type === "photo" ? `ตัวอย่างรูปภาพ ${index + 1}` : `ภาพปกวิดีโอ ${index + 1}`} loading="lazy" /> : <div className="preview-placeholder"><Film size={40} /></div>}
                    <span className="type-chip">{media.type === "photo" ? <ImageIcon size={14} /> : media.type === "animated" ? <Sparkles size={14} /> : <Film size={14} />}{media.type === "photo" ? "รูปภาพ" : media.type === "animated" ? "แอนิเมชัน" : "วิดีโอ"}</span>
                    {durationLabel(media.durationMs) && <span className="duration">{durationLabel(media.durationMs)}</span>}
                  </div>
                  <div className="media-body">
                    <div className="media-title"><div><strong>{media.type === "photo" ? "Photo" : media.type === "animated" ? "Animated" : "Video"} {index + 1}</strong><small>{media.width && media.height ? `${media.width} × ${media.height}` : "คุณภาพดีที่สุดที่มี"}</small></div></div>
                    {media.variants && media.variants.length > 1 ? (
                      <label className="quality-select">คุณภาพ<span><select value={quality[media.id] || 0} onChange={(event) => setQuality((current) => ({ ...current, [media.id]: Number(event.target.value) }))}>
                        {media.variants.map((variant, variantIndex) => <option key={`${variant.url}-${variantIndex}`} value={variantIndex}>{variant.quality || "Original"} · {variant.format.toUpperCase()}</option>)}</select><ChevronDown size={16} /></span></label>
                    ) : <div className="single-quality">{activeVariant?.quality || "Original"} · {activeVariant?.format.toUpperCase() || "FILE"}</div>}
                    <a className="download-button" href={activeVariant?.url || bestVariant(media)?.url} target="_blank" rel="noreferrer" download={fileName(media, activeVariant)}><Download size={18} />ดาวน์โหลด</a>
                    {media.type === "video" && <button className={`audio-button ${audioJobs[media.id] === "failed" ? "failed" : ""}`} onClick={() => convertAudio(media.id)} disabled={["queued", "processing"].includes(audioJobs[media.id])}>
                      {["queued", "processing"].includes(audioJobs[media.id]) ? <LoaderCircle className="spin" size={17} /> : audioJobs[media.id] === "completed" ? <CheckCircle2 size={17} /> : <Headphones size={17} />}
                      {audioJobs[media.id] === "processing" ? "กำลังแปลง MP3" : audioJobs[media.id] === "completed" ? "ดาวน์โหลด MP3 แล้ว" : audioJobs[media.id] === "failed" ? "ลองแปลง MP3 อีกครั้ง" : "แปลงเป็น MP3"}
                    </button>}
                  </div>
                </article>
              );
            })}
          </div>
          <div className="download-bar"><div><FileArchive size={22} /><span><strong>{selectedItems.length > 1 ? "ดาวน์โหลดเป็น ZIP" : "ดาวน์โหลดสื่อที่เลือก"}</strong><small>{selectedItems.length} รายการที่เลือก</small></span></div>
            <button onClick={downloadSelected} disabled={!selectedItems.length || zipBusy}>{zipBusy ? <LoaderCircle className="spin" size={19} /> : selectedItems.length > 1 ? <FileArchive size={19} /> : <Download size={19} />}{zipBusy ? "กำลังสร้าง ZIP" : "ดาวน์โหลดที่เลือก"}</button></div>
        </section>
      )}

      <section className="feature-strip">
        <div><span><Film size={20} /></span><p><strong>Video & GIF</strong><small>เลือกคุณภาพที่ต้องการ</small></p></div>
        <div><span><ImageIcon size={20} /></span><p><strong>หลายรูปพร้อมกัน</strong><small>เลือกแล้วรวมเป็น ZIP</small></p></div>
        <div><span><Music2 size={20} /></span><p><strong>Video เป็น MP3</strong><small>พร้อมเมื่อเชื่อม FFmpeg</small></p></div>
        <div><span><Share2 size={20} /></span><p><strong>แชร์จาก X ได้</strong><small>ติดตั้ง PWA บน Android</small></p></div>
      </section>
      <footer><span className="footer-brand"><span>𝕏</span> Media Downloader</span><p>ดาวน์โหลดเฉพาะสื่อที่คุณมีสิทธิ์ใช้งาน · ไม่เก็บไฟล์และประวัติ</p></footer>
    </main>
  );
}
