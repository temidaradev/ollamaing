"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ollamaListModels = ollamaListModels;
const fetch = require('node-fetch');
const child_process_1 = require("child_process");
const os = __importStar(require("os"));
async function ollamaListModels(baseUrl = 'http://localhost:11434') {
    // Try API first
    try {
        const res = await fetch(`${baseUrl}/api/tags`);
        if (res.ok) {
            const data = await res.json();
            return (data.models || []).map((m) => m.name);
        }
    }
    catch (e) {
        // ignore and try CLI fallback
    }
    // Platform-specific: try to open Ollama app on macOS
    if (os.platform() === 'darwin') {
        try {
            await new Promise((resolve) => {
                (0, child_process_1.exec)('open -a Ollama', () => resolve(undefined));
            });
        }
        catch { }
    }
    // Fallback: use 'ollama list' CLI (works on macOS, Linux, Windows)
    return await new Promise((resolve, reject) => {
        let cmd = 'ollama list';
        if (os.platform() === 'win32') {
            cmd = 'ollama.exe list';
        }
        (0, child_process_1.exec)(cmd, (err, stdout) => {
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
//# sourceMappingURL=ollamaModels.js.map