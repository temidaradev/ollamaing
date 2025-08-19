
const fetch = require('node-fetch');
import { exec } from 'child_process';
import * as os from 'os';

export async function ollamaListModels(baseUrl: string = 'http://localhost:11434'): Promise<string[]> {
  // Try API first
  try {
    const res = await fetch(`${baseUrl}/api/tags`);
    if (res.ok) {
      const data = await res.json();
      return (data.models || []).map((m: any) => m.name);
    }
  } catch (e) {
    // ignore and try CLI fallback
  }

  // Platform-specific: try to open Ollama app on macOS
  if (os.platform() === 'darwin') {
    try {
      await new Promise((resolve) => {
        exec('open -a Ollama', () => resolve(undefined));
      });
    } catch {}
  }

  // Fallback: use 'ollama list' CLI (works on macOS, Linux, Windows)
  return await new Promise((resolve, reject) => {
    let cmd = 'ollama list';
    if (os.platform() === 'win32') {
      cmd = 'ollama.exe list';
    }
    exec(cmd, (err: any, stdout: string) => {
      if (err) {
        return reject(new Error('Failed to run ollama list'));
      }
      // Parse output: skip header, get first column (model name)
      const lines = stdout.split('\n').filter(l => l.trim());
      if (lines.length < 2) {
        return resolve([]);
      }
      const models = lines.slice(1).map(l => l.split(/\s+/)[0]).filter(Boolean);
      resolve(models);
    });
  });
}
