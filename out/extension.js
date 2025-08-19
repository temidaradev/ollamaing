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
exports.activate = activate;
exports.deactivate = deactivate;
// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
const vscode = __importStar(require("vscode"));
const ollamaApi_1 = require("./ollamaApi");
const ollamaModels_1 = require("./ollamaModels");
// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
function activate(context) {
    console.log('Congratulations, your extension "ollamaing" is now active!');
    // Register the helloWorld command as before
    const disposable = vscode.commands.registerCommand('ollamaing.helloWorld', () => {
        vscode.window.showInformationMessage('Hello World from ollamaing!');
    });
    context.subscriptions.push(disposable);
    // Register the sidebar webview view provider
    const provider = new OllamaingSidebarViewProvider(context.extensionUri);
    context.subscriptions.push(vscode.window.registerWebviewViewProvider('ollamaingView', provider));
}
class OllamaingSidebarViewProvider {
    extensionUri;
    static viewType = 'ollamaingView';
    contextContent = '';
    contextLabel = '';
    contextType = '';
    contextUri = null;
    constructor(extensionUri) {
        this.extensionUri = extensionUri;
    }
    resolveWebviewView(webviewView, context, _token) {
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this.extensionUri]
        };
        webviewView.webview.html = this.getHtmlForWebview(webviewView.webview);
        (0, ollamaModels_1.ollamaListModels)().then(models => {
            webviewView.webview.postMessage({ command: 'models', models });
        }).catch(() => {
            webviewView.webview.postMessage({ command: 'models', models: ['llama3'] });
        });
        webviewView.webview.onDidReceiveMessage(async (message) => {
            if (message.command === 'chat') {
                try {
                    // Always fetch latest context before sending to LLM
                    let contextContent = this.contextContent;
                    let contextLabel = this.contextLabel;
                    if (this.contextType === 'file' && this.contextUri) {
                        try {
                            const doc = await vscode.workspace.openTextDocument(this.contextUri);
                            contextContent = doc.getText();
                        }
                        catch { }
                    }
                    else if ((this.contextType === 'folder' || this.contextType === 'workspace') && this.contextUri) {
                        const files = await vscode.workspace.findFiles(new vscode.RelativePattern(this.contextUri, '**/*.{ts,js,py,java,go,cpp,cs,md,txt,json}'));
                        let content = '';
                        for (const file of files) {
                            try {
                                const doc = await vscode.workspace.openTextDocument(file);
                                content += `\n\n// File: ${file.path.split('/').pop()}\n` + doc.getText();
                            }
                            catch { }
                        }
                        contextContent = content.slice(0, 20000);
                    }
                    let messages = message.messages;
                    if (contextContent) {
                        messages = [
                            { role: 'system', content: `Context: ${contextLabel}\n\n${contextContent}` },
                            ...messages
                        ];
                    }
                    const response = await (0, ollamaApi_1.ollamaChat)({
                        model: message.model,
                        messages,
                    });
                    webviewView.webview.postMessage({
                        command: 'chatResponse',
                        response: response.message.content,
                    });
                }
                catch (err) {
                    webviewView.webview.postMessage({
                        command: 'chatError',
                        error: err.message || String(err),
                    });
                }
            }
            else if (message.command === 'getModels') {
                try {
                    const models = await (0, ollamaModels_1.ollamaListModels)();
                    webviewView.webview.postMessage({ command: 'models', models });
                }
                catch {
                    webviewView.webview.postMessage({ command: 'models', models: ['llama3'] });
                }
            }
            else if (message.command === 'selectContext') {
                // message.type: 'file' | 'folder' | 'workspace'
                if (message.type === 'file') {
                    const editor = vscode.window.activeTextEditor;
                    if (editor) {
                        this.contextContent = editor.document.getText();
                        this.contextLabel = editor.document.fileName.split(/[\\/]/).pop() || 'Current File';
                        this.contextType = 'file';
                        this.contextUri = editor.document.uri;
                        webviewView.webview.postMessage({ command: 'contextSet', label: this.contextLabel, preview: this.contextContent.slice(0, 500) });
                    }
                    else {
                        this.contextType = '';
                        this.contextUri = null;
                        webviewView.webview.postMessage({ command: 'contextSet', label: '' });
                        webviewView.webview.postMessage({ command: 'chatError', error: 'No active file open. Please open a file in the editor and try again.' });
                    }
                }
                else if (message.type === 'folder') {
                    vscode.window.showOpenDialog({
                        canSelectFolders: true,
                        canSelectFiles: false,
                        canSelectMany: false,
                        openLabel: 'Select Folder'
                    }).then(async (uris) => {
                        if (uris && uris[0]) {
                            const folderUri = uris[0];
                            const files = await vscode.workspace.findFiles(new vscode.RelativePattern(folderUri, '**/*.{ts,js,py,java,go,cpp,cs,md,txt,json}'));
                            let content = '';
                            for (const file of files) {
                                try {
                                    const doc = await vscode.workspace.openTextDocument(file);
                                    content += `\n\n// File: ${file.path.split('/').pop()}\n` + doc.getText();
                                }
                                catch { }
                            }
                            this.contextContent = content.slice(0, 20000); // Limit for LLM input
                            this.contextLabel = folderUri.path.split('/').pop() || 'Selected Folder';
                            this.contextType = 'folder';
                            this.contextUri = folderUri;
                            webviewView.webview.postMessage({ command: 'contextSet', label: this.contextLabel, preview: this.contextContent.slice(0, 500) });
                        }
                    });
                }
                else if (message.type === 'workspace') {
                    const folders = vscode.workspace.workspaceFolders;
                    if (folders && folders[0]) {
                        const folderUri = folders[0].uri;
                        const files = await vscode.workspace.findFiles(new vscode.RelativePattern(folderUri, '**/*.{ts,js,py,java,go,cpp,cs,md,txt,json}'));
                        let content = '';
                        for (const file of files) {
                            try {
                                const doc = await vscode.workspace.openTextDocument(file);
                                content += `\n\n// File: ${file.path.split('/').pop()}\n` + doc.getText();
                            }
                            catch { }
                        }
                        this.contextContent = content.slice(0, 20000); // Limit for LLM input
                        this.contextLabel = 'Workspace';
                        this.contextType = 'workspace';
                        this.contextUri = folderUri;
                        webviewView.webview.postMessage({ command: 'contextSet', label: this.contextLabel, preview: this.contextContent.slice(0, 500) });
                    }
                }
                else if (message.type === 'clear') {
                    this.contextContent = '';
                    this.contextLabel = '';
                    this.contextType = '';
                    this.contextUri = null;
                    webviewView.webview.postMessage({ command: 'contextSet', label: '', preview: '' });
                }
            }
        });
    }
    getHtmlForWebview(webview) {
        const nonce = getNonce();
        return `
		<!DOCTYPE html>
		<html lang="en">
		<head>
			<meta charset="UTF-8">
			<meta name="viewport" content="width=device-width, initial-scale=1.0">
			<title>Ollamaing Chat</title>
			<style>
				html, body {
					height: 100%;
					margin: 0;
					padding: 0;
				}
				body {
					font-family: var(--vscode-font-family);
					background: var(--vscode-sideBar-background);
					color: var(--vscode-editor-foreground);
					height: 100vh;
					min-height: 100vh;
					display: flex;
					flex-direction: column;
				}
				.sidebar-title {
					font-size: 1.2em;
					font-weight: bold;
					margin-bottom: 0.7em;
					color: var(--vscode-sideBarTitle-foreground, var(--vscode-editor-foreground));
				}
				#controls {
					display: flex;
					flex-direction: column;
					gap: 0.5em;
					margin-bottom: 0.5em;
				}
				#contextRow {
					display: flex;
					gap: 0.5em;
					align-items: center;
				}
				#contextLabel {
					font-size: 0.95em;
					color: var(--vscode-descriptionForeground, #888);
					margin-left: 0.5em;
				}
				#contextPreview {
					font-size: 0.85em;
					color: var(--vscode-descriptionForeground,#888);
					max-height: 4em;
					overflow: auto;
					margin-top: 0.2em;
				}
				#chat {
					border: 1px solid var(--vscode-editorWidget-border, #333);
					border-radius: 6px;
					padding: 0.5em;
					flex: 1 1 0%;
					min-height: 0;
					overflow-y: auto;
					background: var(--vscode-editorWidget-background, #232323);
					box-shadow: 0 2px 8px #0002;
					font-size: 0.98em;
					margin-bottom: 0.5em;
				}
				.msg-user {
					color: var(--vscode-editor-foreground);
					font-weight: bold;
					margin-bottom: 0.2em;
				}
				.msg-assistant {
					color: var(--vscode-editorInfo-foreground, #4FC3F7);
					margin-bottom: 0.2em;
				}
				.msg-content {
					margin-left: 0.5em;
					white-space: pre-wrap;
				}
				#inputRow {
					display: flex;
					gap: 0.5em;
					margin-top: 0.5em;
				}
				#userInput {
					flex: 1;
					background: var(--vscode-input-background);
					color: var(--vscode-input-foreground);
					border: 1px solid var(--vscode-input-border);
					border-radius: 4px;
					padding: 0.3em 0.5em;
				}
				#sendBtn {
					background: var(--vscode-button-background);
					color: var(--vscode-button-foreground);
					border: none;
					border-radius: 4px;
					padding: 0.3em 1em;
					cursor: pointer;
					font-weight: 500;
					transition: background 0.2s;
				}
				#sendBtn:hover {
					background: var(--vscode-button-hoverBackground);
				}
				#modelSelect {
					background: var(--vscode-input-background);
					color: var(--vscode-input-foreground);
					border: 1px solid var(--vscode-input-border);
					border-radius: 4px;
					padding: 0.2em 0.5em;
				}
				.context-btn {
					background: var(--vscode-button-secondaryBackground, #444);
					color: var(--vscode-button-secondaryForeground, #fff);
					border: none;
					border-radius: 4px;
					padding: 0.2em 0.7em;
					cursor: pointer;
					font-size: 0.95em;
				}
				.context-btn.selected {
					background: var(--vscode-button-hoverBackground, #666);
				}
			</style>
			<script nonce="${nonce}" src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
		</head>
		<body>
			<div class="sidebar-title">Ollamaing Chat</div>
			<div id="chat"></div>
			<div id="controls">
				<select id="modelSelect"></select>
				<div id="contextRow">
					<button class="context-btn" id="ctxFile">Current File</button>
					<button class="context-btn" id="ctxFolder">Folder</button>
					<button class="context-btn" id="ctxWorkspace">Workspace</button>
					<button class="context-btn" id="ctxClear">Clear</button>
					<span id="contextLabel" style="min-width:120px;display:inline-block;"></span>
				</div>
				<div id="contextPreview"></div>
			</div>
			<div id="inputRow">
				<input id="userInput" type="text" placeholder="Type your message..." />
				<button id="sendBtn">Send</button>
			</div>
			<script nonce="${nonce}">
				const vscode = acquireVsCodeApi();
				let messages = [];
				let currentModel = 'llama3';
				const chatDiv = document.getElementById('chat');
				const input = document.getElementById('userInput');
				const sendBtn = document.getElementById('sendBtn');
				const modelSelect = document.getElementById('modelSelect');
				const ctxFile = document.getElementById('ctxFile');
				const ctxFolder = document.getElementById('ctxFolder');
				const ctxWorkspace = document.getElementById('ctxWorkspace');
				const ctxClear = document.getElementById('ctxClear');
				const contextLabel = document.getElementById('contextLabel');
				let selectedContext = '';

				function appendMessage(role, content) {
					const div = document.createElement('div');
					div.className = role === 'user' ? 'msg-user' : 'msg-assistant';
					const label = document.createElement('span');
					label.textContent = (role === 'user' ? 'You: ' : 'AI: ');
					div.appendChild(label);
					const msgContent = document.createElement('span');
					msgContent.className = 'msg-content';
					if (role === 'assistant') {
						msgContent.innerHTML = window.marked.parse(content);
					} else {
						msgContent.textContent = content;
					}
					div.appendChild(msgContent);
					chatDiv.appendChild(div);
					chatDiv.scrollTop = chatDiv.scrollHeight;
				}

				sendBtn.onclick = () => {
					const text = input.value.trim();
					if (!text) return;
					appendMessage('user', text);
					messages.push({ role: 'user', content: text });
					input.value = '';
					vscode.postMessage({ command: 'chat', model: currentModel, messages });
				};

				input.addEventListener('keydown', (e) => {
					if (e.key === 'Enter') sendBtn.onclick();
				});

				modelSelect.onchange = () => {
					currentModel = modelSelect.value;
					messages = [];
					chatDiv.innerHTML = '';
				};

				ctxFile.onclick = () => {
					vscode.postMessage({ command: 'selectContext', type: 'file' });
				};
				ctxFolder.onclick = () => {
					vscode.postMessage({ command: 'selectContext', type: 'folder' });
				};
				ctxWorkspace.onclick = () => {
					vscode.postMessage({ command: 'selectContext', type: 'workspace' });
				};
				ctxClear.onclick = () => {
					vscode.postMessage({ command: 'selectContext', type: 'clear' });
				};

				// updateContextLabel is defined inside the <script> tag in the HTML string below

				window.addEventListener('message', event => {
					const msg = event.data;
					if (msg.command === 'models') {
						modelSelect.innerHTML = '';
						msg.models.forEach(m => {
							const opt = document.createElement('option');
							opt.value = m;
							opt.textContent = m;
							modelSelect.appendChild(opt);
						});
						currentModel = modelSelect.value;
					} else if (msg.command === 'chatResponse') {
						appendMessage('assistant', msg.response);
						messages.push({ role: 'assistant', content: msg.response });
					} else if (msg.command === 'chatError') {
						appendMessage('assistant', '[Error: ' + msg.error + ']');
					} else if (msg.command === 'contextSet') {
						updateContextLabel(msg.label);
						document.getElementById('contextPreview').textContent = msg.preview || '';
					} else if (msg.command === 'contextError') {
						updateContextLabel('');
						document.getElementById('contextPreview').textContent = '';
						appendMessage('assistant', '[Error: ' + msg.error + ']');
					}
				});

				vscode.postMessage({ command: 'getModels' });
			</script>
		</body>
		</html>
		`;
    }
}
function getNonce() {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
}
// This method is called when your extension is deactivated
function deactivate() { }
//# sourceMappingURL=extension.js.map