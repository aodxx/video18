import { spawn } from "node:child_process";

export function convertToMp3(inputPath: string, outputPath: string, timeoutMs: number) {
  return new Promise<void>((resolve, reject) => {
    const process = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", inputPath, "-vn", "-codec:a", "libmp3lame", "-q:a", "2", outputPath], {
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    process.stderr.on("data", (chunk) => { if (stderr.length < 8_000) stderr += String(chunk); });
    const timer = setTimeout(() => { process.kill("SIGKILL"); reject(new Error("REQUEST_TIMEOUT")); }, timeoutMs);
    process.once("error", (error) => { clearTimeout(timer); reject(error); });
    process.once("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(); else reject(new Error(stderr || "CONVERSION_FAILED"));
    });
  });
}
