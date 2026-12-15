import * as vscode from 'vscode'
import { getHunkNavigationScript } from './hunkNavigation'
import { getWebviewFileFilteringScript } from './webviewFileFiltering'
import { getWebviewFormattingScript } from './webviewFormatting'

export function getReviewHtml(webview: vscode.Webview, nonce: string): string {
  const labels = {
    title: vscode.l10n.t('Git Diff Review'),
    preparingComparison: vscode.l10n.t('Preparing comparison…'),
    previousFile: vscode.l10n.t('Previous file'),
    nextFile: vscode.l10n.t('Next file'),
    refreshReview: vscode.l10n.t('Refresh review'),
    changedFiles: vscode.l10n.t('Changed files'),
    previousDifference: vscode.l10n.t('Previous difference'),
    nextDifference: vscode.l10n.t('Next difference'),
    firstDifferenceInProject: vscode.l10n.t('This is the first difference in the project.'),
    lastDifferenceInProject: vscode.l10n.t('This is the last difference in the project.'),
    openWorkingFile: vscode.l10n.t('Open working file in editor'),
    saveWorkingChanges: vscode.l10n.t('Save working changes'),
    keepWholeWorkingFile: vscode.l10n.t('Keep whole working file'),
    adoptWholeBranchFile: vscode.l10n.t('Adopt whole branch file'),
    noLinesOnThisSide: vscode.l10n.t('(no lines on this side)'),
    insertionPoint: vscode.l10n.t('Insert branch changes here'),
    deletionPoint: vscode.l10n.t('Workspace-only additions are here'),
    difference: vscode.l10n.t('Difference {0}', '{0}'),
    reviewed: vscode.l10n.t('Reviewed'),
    keepWorkingBlock: vscode.l10n.t('Keep working block'),
    applyBranchBlock: vscode.l10n.t('Apply branch block'),
    currentWorkspace: vscode.l10n.t('Current workspace'),
    comparisonReference: vscode.l10n.t('Comparison reference'),
    changeComparisonTarget: vscode.l10n.t('Change comparison target'),
    noTextDifferencesForTarget: vscode.l10n.t('No text file differences for this comparison target.'),
    workingTreeLine: vscode.l10n.t('Current workspace · line {0}', '{0}'),
    branchLine: vscode.l10n.t('Reference · line {0}', '{0}'),
    comparingWith: vscode.l10n.t('Comparing with {0}', '{0}'),
    filePosition: vscode.l10n.t('{0} · {1}/{2}', '{0}', '{1}', '{2}'),
    allDifferencesProcessed: vscode.l10n.t(
      'All differences have been processed. This final comparison remains open.',
    ),
    noDifferenceBlocks: vscode.l10n.t('No difference blocks remain in this file.'),
    highlightingSkipped: vscode.l10n.t(
      'Syntax highlighting is paused for this large diff to keep the review responsive.',
    ),
    searchFiles: vscode.l10n.t('Filter changed files'),
    fileListLimit: vscode.l10n.t('Showing the first {0} of {1} matches. Refine the filter to narrow the list.', '{0}', '{1}'),
    noFilesMatch: vscode.l10n.t('No files match the filter.'),
    copyRelativePath: vscode.l10n.t('Copy Relative Path'),
    copyAbsolutePath: vscode.l10n.t('Copy Absolute Path'),
    openFileInEditor: vscode.l10n.t('Open in Editor'),
    openContainingFolder: vscode.l10n.t('Open Containing Folder'),
    hunkProgress: vscode.l10n.t('{0}/{1} difference blocks reviewed', '{0}', '{1}'),
    showAllLines: vscode.l10n.t('Show all {0} lines in this block', '{0}'),
    actionNotDelivered: vscode.l10n.t('The review action could not be sent. Try again.'),
  }
  const htmlText = (text: string): string => text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
  const serializedLabels = JSON.stringify(labels).replace(/</g, '\\u003c')
  const csp = `default-src 'none'; style-src ${webview.cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';`
  return `<!DOCTYPE html>
<html lang="${htmlText(vscode.env.language)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <title>${htmlText(labels.title)}</title>
  <style nonce="${nonce}">
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; }
    body { margin: 0; color: var(--vscode-foreground, #cccccc); background: var(--vscode-editor-background, #1e1e1e); font: 13px var(--vscode-font-family, sans-serif); }
    button { border: 1px solid var(--vscode-button-border, transparent); border-radius: 3px; padding: 5px 9px; color: var(--vscode-button-foreground, #ffffff); background: var(--vscode-button-background, #0e639c); cursor: pointer; font: inherit; }
    button:hover { background: var(--vscode-button-hoverBackground, #1177bb); }
    button:disabled { opacity: .5; cursor: default; }
    button:focus-visible { outline: 2px solid var(--vscode-focusBorder, #007fd4); outline-offset: 2px; }
    header { min-height: 52px; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 16px; border-bottom: 1px solid var(--vscode-panel-border); }
    h1 { margin: 0; font-size: 15px; font-weight: 600; }
    #branch { color: var(--vscode-descriptionForeground); font-size: 12px; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .toolbar button.secondary, .hunk-actions button.secondary { color: var(--vscode-foreground, #cccccc); background: var(--vscode-button-secondaryBackground, #3a3d41); }
    .toolbar button.secondary:hover, .hunk-actions button.secondary:hover { background: var(--vscode-button-secondaryHoverBackground, #45494e); }
    .layout { height: calc(100vh - 53px); display: grid; grid-template-columns: minmax(190px, 260px) minmax(0, 1fr); }
    aside { overflow: auto; border-right: 1px solid var(--vscode-panel-border); padding: 12px 8px; }
    .side-heading { display: flex; justify-content: space-between; padding: 0 8px 10px; color: var(--vscode-descriptionForeground); font-size: 12px; }
    #files { display: grid; gap: 2px; }
    .file { width: 100%; display: flex; align-items: center; gap: 7px; padding: 7px 8px; text-align: left; color: var(--vscode-foreground); background: transparent; border-color: transparent; overflow-wrap: anywhere; }
    .file:hover { background: var(--vscode-list-hoverBackground); }
    .file.active { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
    .file .mark { width: 14px; flex: 0 0 14px; color: var(--vscode-testing-iconPassed); }
    #file-context-menu { position: fixed; z-index: 10; min-width: 190px; padding: 4px; background: var(--vscode-menu-background, #252526); border: 1px solid var(--vscode-menu-border, #454545); box-shadow: 0 3px 8px #0006; }
    #file-context-menu[hidden] { display: none; }
    #file-context-menu button { display: block; width: 100%; padding: 6px 10px; text-align: left; color: var(--vscode-menu-foreground, #cccccc); background: transparent; border: 0; }
    #file-context-menu button:hover, #file-context-menu button:focus-visible { background: var(--vscode-menu-selectionBackground, #094771); color: var(--vscode-menu-selectionForeground, #ffffff); }
    main { min-width: 0; overflow: auto; padding: 14px 20px 36px; }
    #file-title { margin: 8px 0 14px; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
    #loading-state { padding: 24px; color: var(--vscode-descriptionForeground); text-align: center; }
    #loading-state[hidden] { display: none; }
    #hunk-progress { margin: -8px 0 12px; color: var(--vscode-descriptionForeground); font-size: 12px; }
    #progress { color: var(--vscode-descriptionForeground); font-size: 12px; }
    #notice { margin: 8px 0; padding: 9px 12px; border-left: 3px solid var(--vscode-focusBorder); background: var(--vscode-editorWidget-background); }
    #notice[data-kind="error"] { border-left-color: var(--vscode-errorForeground); }
    #notice[hidden] { display: none; }
    #performance-notice { margin: 8px 0; color: var(--vscode-descriptionForeground); font-size: 12px; }
    #performance-notice[hidden] { display: none; }
    #file-search { width: 100%; margin: 0 0 8px; padding: 5px 7px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, transparent); font: inherit; }
    #file-search-hint { padding: 0 8px 7px; color: var(--vscode-descriptionForeground); font-size: 11px; }
    .line-truncated { padding: 5px; background: var(--vscode-editorWidget-background); text-align: center; }
    .line-truncated button { padding: 3px 8px; font-size: 11px; }
    .hunks { display: grid; gap: 16px; }
    .hunk { border: 1px solid var(--vscode-panel-border, #454545); border-radius: 4px; overflow: hidden; scroll-margin-top: 120px; }
    .hunk.resolved { opacity: .68; }
    .hunk-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; background: var(--vscode-editorWidget-background); border-bottom: 1px solid var(--vscode-panel-border); }
    .hunk-heading strong { font-size: 12px; }
    .hunk-actions { display: flex; gap: 6px; }
    .hunk-actions button { padding: 3px 7px; font-size: 12px; }
    .columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
    .side { min-width: 0; overflow-x: auto; }
    .side + .side { border-left: 1px solid var(--vscode-panel-border); }
    .side-title { padding: 6px 10px; color: var(--vscode-descriptionForeground); background: var(--vscode-editor-background); border-bottom: 1px solid var(--vscode-panel-border); font-size: 11px; }
    .line { display: flex; width: max-content; min-width: 100%; min-height: 20px; font: 12px/20px var(--vscode-editor-font-family, monospace); white-space: pre; }
    .working .line.changed, .branch .line.deletion-point { background: var(--vscode-diffEditor-insertedLineBackground, rgba(46, 160, 67, .18)); }
    .branch .line.changed, .working .line.insertion-point { background: var(--vscode-diffEditor-removedLineBackground, rgba(248, 81, 73, .18)); }
    .working .line.insertion-point { border-top: 1px dashed var(--vscode-diffEditor-removedTextBackground, #f8514966); border-bottom: 1px dashed var(--vscode-diffEditor-removedTextBackground, #f8514966); }
    .branch .line.deletion-point { border-top: 1px dashed var(--vscode-diffEditor-insertedTextBackground, #2ea04366); border-bottom: 1px dashed var(--vscode-diffEditor-insertedTextBackground, #2ea04366); }
    .line.insertion-point .line-number, .line.deletion-point .line-number { color: var(--vscode-editor-foreground); }
    .line.insertion-point .line-content, .line.deletion-point .line-content { color: var(--vscode-editor-foreground); font-style: italic; }
    .sticky-review-header { position: sticky; top: -14px; z-index: 5; margin: -14px -20px 12px; padding: 14px 20px 8px; background: var(--vscode-editor-background); border-bottom: 1px solid var(--vscode-panel-border); }
    .main-toolbar { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 0; background: var(--vscode-editor-background); }
    .comparison-sides { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); border: 1px solid var(--vscode-panel-border); border-radius: 3px; background: var(--vscode-editorWidget-background); }
    .comparison-side { min-width: 0; padding: 6px 10px; color: var(--vscode-descriptionForeground); font-size: 11px; overflow-wrap: anywhere; }
    .comparison-side + .comparison-side { border-left: 1px solid var(--vscode-panel-border); }
    .comparison-side strong { display: block; color: var(--vscode-foreground); font-size: 12px; font-weight: 600; }
    .comparison-side .target-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .comparison-side .target-row button { flex: 0 0 auto; padding: 2px 6px; color: var(--vscode-foreground); background: var(--vscode-button-secondaryBackground); font-size: 11px; }
    .line-number { width: 48px; flex: 0 0 48px; padding-right: 8px; color: var(--vscode-editorLineNumber-foreground); text-align: right; user-select: none; }
    .line-content { flex: 0 0 auto; overflow: visible; padding: 0 8px; }
    .hljs-comment, .hljs-quote, .hljs-doctag { color: var(--vscode-debugTokenExpression-name, #6a9955); }
    .hljs-keyword, .hljs-selector-tag, .hljs-literal { color: var(--vscode-symbolIcon-keywordForeground, #569cd6); }
    .hljs-string, .hljs-regexp, .hljs-template-variable { color: var(--vscode-debugTokenExpression-string, #ce9178); }
    .hljs-number { color: var(--vscode-debugTokenExpression-number, #b5cea8); }
    .hljs-title, .hljs-built_in, .hljs-type { color: var(--vscode-symbolIcon-functionForeground, #dcdcaa); }
    .hljs-attr, .hljs-attribute, .hljs-property, .hljs-variable { color: var(--vscode-symbolIcon-propertyForeground, #9cdcfe); }
    .hljs-operator, .hljs-punctuation { color: var(--vscode-editor-foreground); }
    .empty { padding: 9px 10px; color: var(--vscode-descriptionForeground); font: 12px var(--vscode-font-family); }
    #empty-state { padding: 24px; color: var(--vscode-descriptionForeground); text-align: center; }
    @media (max-width: 760px) {
      .layout { grid-template-columns: minmax(130px, 180px) minmax(0, 1fr); }
      main { padding-left: 10px; padding-right: 10px; }
      .sticky-review-header { margin-right: -10px; margin-left: -10px; padding-right: 10px; padding-left: 10px; }
      .comparison-sides { grid-template-columns: minmax(0, 1fr); }
      .comparison-side + .comparison-side { border-top: 1px solid var(--vscode-panel-border); border-left: 0; }
      .columns { grid-template-columns: minmax(0, 1fr); }
      .side + .side { border-left: 0; border-top: 1px solid var(--vscode-panel-border); }
    }
  </style>
</head>
<body>
  <header>
    <div><h1>${htmlText(labels.title)}</h1><span id="branch"></span></div>
    <div class="toolbar">
      <button class="secondary" data-action="previous-file" title="${htmlText(labels.previousFile)}">← ${htmlText(labels.previousFile)}</button>
      <button class="secondary" data-action="next-file" title="${htmlText(labels.nextFile)}">${htmlText(labels.nextFile)} →</button>
      <button class="secondary" data-action="refresh-review" title="${htmlText(labels.refreshReview)}">${htmlText(labels.refreshReview)}</button>
    </div>
  </header>
  <div class="layout">
    <aside>
      <div class="side-heading"><span>${htmlText(labels.changedFiles)}</span><span id="progress"></span></div>
      <input id="file-search" type="search" aria-label="${htmlText(labels.searchFiles)}" placeholder="${htmlText(labels.searchFiles)}">
      <div id="file-search-hint"></div>
      <div id="files"></div>
    </aside>
    <main>
      <div class="sticky-review-header">
        <div class="main-toolbar">
          <button class="secondary" data-action="previous-hunk">↑ ${htmlText(labels.previousDifference)}</button>
          <button class="secondary" data-action="next-hunk">↓ ${htmlText(labels.nextDifference)}</button>
          <button class="secondary" data-action="open-working-file">${htmlText(labels.openWorkingFile)}</button>
          <button class="secondary" data-action="save-file">${htmlText(labels.saveWorkingChanges)}</button>
          <button class="secondary" data-action="keep-file">${htmlText(labels.keepWholeWorkingFile)}</button>
          <button data-action="adopt-file">${htmlText(labels.adoptWholeBranchFile)}</button>
        </div>
        <div class="comparison-sides" aria-label="${htmlText(labels.comparisonReference)}">
          <div class="comparison-side"><strong>${htmlText(labels.currentWorkspace)}</strong></div>
          <div class="comparison-side">
            <div class="target-row">
              <span>${htmlText(labels.comparisonReference)}</span>
              <button data-action="change-reference" title="${htmlText(labels.changeComparisonTarget)}">${htmlText(labels.changeComparisonTarget)}</button>
            </div>
            <strong id="reference-label"></strong>
          </div>
        </div>
      </div>
      <div id="notice" role="status" hidden></div>
      <div id="performance-notice" role="status" hidden></div>
      <div id="loading-state" role="status" aria-live="polite">${htmlText(labels.preparingComparison)}</div>
      <div id="file-title"></div>
      <div id="hunk-progress"></div>
      <div id="hunks" class="hunks"></div>
      <div id="empty-state" hidden></div>
    </main>
  </div>
  <div id="file-context-menu" role="menu" hidden>
    <button role="menuitem" data-file-action="copy-relative-path">${htmlText(labels.copyRelativePath)}</button>
    <button role="menuitem" data-file-action="copy-absolute-path">${htmlText(labels.copyAbsolutePath)}</button>
    <button role="menuitem" data-file-action="open-file-in-editor">${htmlText(labels.openFileInEditor)}</button>
    <button role="menuitem" data-file-action="open-containing-folder">${htmlText(labels.openContainingFolder)}</button>
  </div>
  <script nonce="${nonce}">
    const labels = ${serializedLabels};
    const vscode = acquireVsCodeApi();
    let state;
    let currentHunk = 0;
    const filesNode = document.getElementById('files');
    const hunksNode = document.getElementById('hunks');
    const noticeNode = document.getElementById('notice');
    const performanceNoticeNode = document.getElementById('performance-notice');
    const fileSearchNode = document.getElementById('file-search');
    const fileSearchHintNode = document.getElementById('file-search-hint');
    const fileContextMenuNode = document.getElementById('file-context-menu');
    const maxVisibleFiles = 100;
    let busy = true;
    let contextMenuFileIndex;
    let pendingHunkDirection;

    ${getWebviewFormattingScript()}
    ${getWebviewFileFilteringScript()}
    ${getHunkNavigationScript()}

    function send(type, extra = {}) {
      if (busy) return;
      busy = true;
      updateButtonState();
      void vscode.postMessage({ type, ...extra }).then(delivered => {
        if (!delivered) {
          busy = false;
          noticeNode.hidden = false;
          noticeNode.textContent = labels.actionNotDelivered;
          updateButtonState();
        }
      }, () => {
        busy = false;
        noticeNode.hidden = false;
        noticeNode.textContent = labels.actionNotDelivered;
        updateButtonState();
      });
    }

    function moveHunk(direction) {
      if (!state) return;
      const navigation = getHunkNavigation(
        currentHunk,
        state.hunks.length,
        direction,
        state.currentIndex,
        state.files.length,
      );
      if (navigation.type === 'hunk') {
        currentHunk = navigation.index;
        focusHunk();
      } else if (navigation.type === 'file') {
        pendingHunkDirection = direction;
        send('navigate-hunk', { direction });
      } else {
        state.notice = direction === 'next'
          ? labels.lastDifferenceInProject
          : labels.firstDifferenceInProject;
        noticeNode.hidden = false;
        noticeNode.textContent = state.notice;
        noticeNode.dataset.kind = 'info';
      }
    }

    function focusHunk() {
      document.getElementById('hunk-' + currentHunk)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }

    function element(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function closeFileContextMenu() {
      fileContextMenuNode.hidden = true;
      contextMenuFileIndex = undefined;
    }

    function showFileContextMenu(event, index) {
      closeFileContextMenu();
      fileContextMenuNode.hidden = false;
      const bounds = fileContextMenuNode.getBoundingClientRect();
      fileContextMenuNode.style.left = Math.max(8, Math.min(event.clientX, window.innerWidth - bounds.width - 8)) + 'px';
      fileContextMenuNode.style.top = Math.max(8, Math.min(event.clientY, window.innerHeight - bounds.height - 8)) + 'px';
      contextMenuFileIndex = index;
    }

    function appendHighlightTokens(source, target) {
      for (const child of source.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          target.append(document.createTextNode(child.textContent || ''));
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          if (child.nodeName === 'SPAN') {
            const span = document.createElement('span');
            span.className = Array.from(child.classList)
              .filter(className => /^[a-z0-9_-]+$/i.test(className))
              .join(' ');
            appendHighlightTokens(child, span);
            target.append(span);
          } else {
            appendHighlightTokens(child, target);
          }
        }
      }
    }

    function setHighlightedText(target, text, highlightedHtml) {
      if (highlightedHtml === undefined) {
        target.textContent = text;
        return;
      }
      const template = document.createElement('template');
      template.innerHTML = highlightedHtml;
      appendHighlightTokens(template.content, target);
    }

    function renderLine(line) {
      const rowClass = line.marker
        ? 'line ' + line.marker + '-point'
        : line.changed ? 'line changed' : 'line';
      const row = element('div', rowClass);
      row.append(element('span', 'line-number', String(line.number)));
      const content = element('span', 'line-content');
      setHighlightedText(content, line.text, line.highlightedHtml);
      row.append(content);
      return row;
    }

    function renderSide(title, sideClass, before, changed, after, lineStart, marker) {
      const side = element('section', 'side ' + sideClass);
      const titleNode = element('div', 'side-title', title);
      side.append(titleNode);
      const all = [
        ...before.map((line, index) => ({ ...line, changed: false, number: lineStart + index })),
        ...(marker ? [{ text: marker.label, changed: false, marker: marker.type, number: '↳' }] : []),
        ...changed.map((line, index) => ({ ...line, changed: true, number: lineStart + before.length + index })),
        ...after.map((line, index) => ({ ...line, changed: false, number: lineStart + before.length + changed.length + index }))
      ];
      if (!all.length) {
        side.append(element('div', 'empty', labels.noLinesOnThisSide));
        return side;
      }
      const maxInitialLines = 400;
      if (all.length > maxInitialLines) {
        const visibleEdge = maxInitialLines / 2;
        const showAll = element('button', 'secondary', format(labels.showAllLines, all.length));
        showAll.addEventListener('click', () => {
          const allLines = document.createDocumentFragment();
          for (const line of all) allLines.append(renderLine(line));
          side.replaceChildren(titleNode, allLines);
        });
        const gap = element('div', 'line-truncated');
        gap.append(showAll);
        side.append(...all.slice(0, visibleEdge).map(renderLine), gap);
        side.append(...all.slice(-visibleEdge).map(renderLine));
        return side;
      }
      side.append(...all.map(renderLine));
      return side;
    }

    function renderHunk(hunk, index) {
      const card = element('article', hunk.resolved ? 'hunk resolved' : 'hunk');
      card.id = 'hunk-' + index;
      const heading = element('div', 'hunk-heading');
      heading.append(element(
        'strong',
        '',
        format(labels.difference, index + 1) + (hunk.resolved ? ' · ' + labels.reviewed : ''),
      ));
      const actions = element('div', 'hunk-actions');
      if (!hunk.resolved) {
        const keep = element('button', 'secondary', labels.keepWorkingBlock);
        keep.addEventListener('click', () => send('keep-hunk', { signature: hunk.signature }));
        const apply = element('button', '', labels.applyBranchBlock);
        apply.addEventListener('click', () => send('apply-hunk', { signature: hunk.signature }));
        actions.append(keep, apply);
      }
      heading.append(actions);
      card.append(heading);
      const columns = element('div', 'columns');
      const oldLine = hunk.oldCount === 0 ? hunk.oldStart + 1 : hunk.oldStart;
      const newLine = hunk.newCount === 0 ? hunk.newStart + 1 : hunk.newStart;
      columns.append(renderSide(
        format(labels.workingTreeLine, oldLine),
        'working',
        hunk.workingBefore,
        hunk.workingLines,
        hunk.workingAfter,
        hunk.workingLineStart,
        hunk.oldCount === 0 ? { type: 'insertion', label: labels.insertionPoint } : undefined,
      ));
      columns.append(renderSide(
        format(labels.branchLine, newLine),
        'branch',
        hunk.branchBefore,
        hunk.branchLines,
        hunk.branchAfter,
        hunk.branchLineStart,
        hunk.newCount === 0 ? { type: 'deletion', label: labels.deletionPoint } : undefined,
      ));
      card.append(columns);
      return card;
    }

    function renderFiles() {
      if (!state) return;
      closeFileContextMenu();
      const { matches, visibleFiles } = filterFiles(
        state.files,
        fileSearchNode.value,
        maxVisibleFiles,
      );

      fileSearchHintNode.textContent = matches.length > maxVisibleFiles
        ? format(labels.fileListLimit, maxVisibleFiles, matches.length)
        : matches.length === 0 ? labels.noFilesMatch : '';
      filesNode.replaceChildren();
      visibleFiles.forEach(file => {
        const index = state.files.indexOf(file);
        const button = element('button', 'file' + (index === state.currentIndex ? ' active' : ''));
        button.title = file.path;
        button.append(element('span', 'mark', file.handled ? '✓' : ''));
        button.append(element('span', '', file.path));
        button.addEventListener('click', () => send('select-file', { index }));
        button.addEventListener('contextmenu', event => {
          event.preventDefault();
          event.stopPropagation();
          showFileContextMenu(event, index);
        });
        filesNode.append(button);
      });
      updateButtonState();
    }

    function updateButtonState() {
      document.querySelectorAll('button').forEach(button => { button.disabled = busy; });
      if (busy || !state) return;
      document.querySelector('[data-action="open-working-file"]').disabled =
        !state.files.length || !state.workingExists;
      document.querySelector('[data-action="save-file"]').disabled =
        !state.files.length || !state.workingDirty;
      document.querySelector('[data-action="keep-file"]').disabled = !state.files.length;
      document.querySelector('[data-action="adopt-file"]').disabled = !state.files.length;
      document.querySelector('[data-action="previous-file"]').disabled =
        !state.files.length || state.currentIndex === 0;
      document.querySelector('[data-action="next-file"]').disabled =
        !state.files.length || (state.completed && state.currentIndex === state.files.length - 1);
      document.querySelector('[data-action="previous-hunk"]').disabled =
        currentHunk === 0 && state.currentIndex === 0;
      document.querySelector('[data-action="next-hunk"]').disabled =
        !state.files.length
        || (currentHunk >= state.hunks.length - 1 && state.currentIndex === state.files.length - 1);
    }

    function render() {
      if (!state) return;
      busy = false;
      document.getElementById('loading-state').hidden = true;
      document.getElementById('branch').textContent = format(labels.comparingWith, state.branch);
      document.getElementById('reference-label').textContent = state.branch;
      document.getElementById('progress').textContent = state.handledCount + '/' + state.files.length;
      document.getElementById('file-title').textContent = state.files.length
        ? format(labels.filePosition, state.currentPath, state.currentIndex + 1, state.files.length)
        : '';
      document.getElementById('hunk-progress').textContent = format(
        labels.hunkProgress,
        state.hunkProgress.resolved,
        state.hunkProgress.total,
      );
      noticeNode.hidden = !state.notice;
      noticeNode.textContent = state.notice || '';
      noticeNode.dataset.kind = state.noticeSeverity || 'info';
      performanceNoticeNode.hidden = !state.highlightingSkipped;
      performanceNoticeNode.textContent = state.highlightingSkipped ? labels.highlightingSkipped : '';
      renderFiles();
      hunksNode.replaceChildren();
      state.hunks.forEach((hunk, index) => hunksNode.append(renderHunk(hunk, index)));
      const empty = document.getElementById('empty-state');
      empty.hidden = state.hunks.length > 0;
      empty.textContent = state.hunks.length
        ? ''
        : state.emptyReview
          ? labels.noTextDifferencesForTarget
          : state.completed
            ? labels.allDifferencesProcessed
            : labels.noDifferenceBlocks;
      currentHunk = Math.min(currentHunk, Math.max(state.hunks.length - 1, 0));
      updateButtonState();
    }

    fileSearchNode.addEventListener('input', renderFiles);
    fileContextMenuNode.querySelectorAll('[data-file-action]').forEach(button => {
      button.addEventListener('click', () => {
        if (contextMenuFileIndex === undefined) return;
        const index = contextMenuFileIndex;
        const type = button.dataset.fileAction;
        closeFileContextMenu();
        send(type, { index });
      });
    });
    document.addEventListener('click', event => {
      if (!fileContextMenuNode.contains(event.target)) closeFileContextMenu();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeFileContextMenu();
    });
    window.addEventListener('resize', closeFileContextMenu);

    document.querySelectorAll('[data-action]').forEach(button => {
      button.addEventListener('click', () => {
        const action = button.dataset.action;
        if (action === 'previous-file') send('previous-file');
        if (action === 'next-file') send('next-file');
        if (action === 'refresh-review') send('refresh-review');
        if (action === 'change-reference') send('change-reference');
        if (action === 'keep-file') send('keep-file');
        if (action === 'adopt-file') send('adopt-file');
        if (action === 'open-working-file') send('open-working-file');
        if (action === 'save-file') send('save-file');
        if (action === 'previous-hunk' || action === 'next-hunk') {
          moveHunk(action === 'next-hunk' ? 'next' : 'previous');
        }
      });
    });

    window.addEventListener('keydown', event => {
      if (event.key === 'F7') {
        event.preventDefault();
        moveHunk(event.shiftKey ? 'previous' : 'next');
      } else if (event.altKey && event.key === 'ArrowDown') {
        event.preventDefault();
        send('next-file');
      } else if (event.altKey && event.key === 'ArrowUp') {
        event.preventDefault();
        send('previous-file');
      }
    });

    window.addEventListener('message', event => {
      if (event.data && event.data.type === 'state') {
        state = event.data;
        if (pendingHunkDirection && state.noticeSeverity === 'error') {
          pendingHunkDirection = undefined;
        }
        if (pendingHunkDirection && state.hunks.length) {
          currentHunk = pendingHunkDirection === 'next' ? 0 : state.hunks.length - 1;
          pendingHunkDirection = undefined;
        } else {
          currentHunk = 0;
        }
        render();
        if (pendingHunkDirection) {
          const direction = pendingHunkDirection;
          const atBoundary = direction === 'next'
            ? state.currentIndex >= state.files.length - 1
            : state.currentIndex <= 0;
          if (atBoundary) {
            pendingHunkDirection = undefined;
            state.notice = direction === 'next'
              ? labels.lastDifferenceInProject
              : labels.firstDifferenceInProject;
            noticeNode.hidden = false;
            noticeNode.textContent = state.notice;
            noticeNode.dataset.kind = 'info';
          } else {
            send('navigate-hunk', { direction });
          }
        } else if (state.hunks.length) {
          focusHunk();
        }
        updateButtonState();
      } else if (event.data && event.data.type === 'action-complete') {
        busy = false;
        updateButtonState();
      } else if (event.data && event.data.type === 'hunk-navigation-boundary') {
        pendingHunkDirection = undefined;
        if (state) {
          state.notice = event.data.direction === 'next'
            ? labels.lastDifferenceInProject
            : labels.firstDifferenceInProject;
          noticeNode.hidden = false;
          noticeNode.textContent = state.notice;
          noticeNode.dataset.kind = 'info';
        }
        busy = false;
        updateButtonState();
      }
    });
    updateButtonState();
    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`
}
