export const transcriptHtml = (nonce: string, cspSource: string): string => {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<style nonce="${nonce}">
body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 16px; }
h2 { font-size: 14px; margin: 16px 0 4px; }
p { white-space: pre-wrap; margin: 0 0 12px; }
.error h2, .error p { color: var(--vscode-errorForeground); }
</style>
</head>
<body>
<main id="transcript"></main>
<script nonce="${nonce}">
const root = document.getElementById('transcript');
const append = (entry) => {
    const section = document.createElement('section');
    if (entry.isError) {
        section.className = 'error';
    }
    const title = document.createElement('h2');
    title.textContent = entry.title;
    const body = document.createElement('p');
    body.textContent = entry.body;
    section.append(title, body);
    root.append(section);
    section.scrollIntoView();
};
const vscodeApi = acquireVsCodeApi();
window.addEventListener('message', (event) => {
    const message = event.data;
    if (message.type === 'replay') {
        root.textContent = '';
        for (const entry of message.entries) {
            append(entry);
        }
    } else if (message.type === 'append') {
        append(message);
    }
});
vscodeApi.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
};
