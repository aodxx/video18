import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { convertToMp3 } from "./converter.js";

function run(command: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { stdio: "ignore" });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)));
  });
}

test("extracts MP3 audio with ffmpeg", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "x-media-test-"));
  const input = path.join(dir, "input.mp4");
  const output = path.join(dir, "output.mp3");
  await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=800:duration=0.2", "-c:a", "aac", input]);
  await convertToMp3(input, output, 10_000);
  assert.ok((await stat(output)).size > 0);
});
