/**
 * TOKEN-77 - Main Retro Terminal JavaScript Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const chatFeed = document.getElementById('chat-feed');
    const welcomeCard = document.getElementById('welcome-card');
    const promptInput = document.getElementById('prompt-input');
    const sendBtn = document.getElementById('send-btn');
    const charCountEl = document.getElementById('input-char-count');
    
    // History Elements
    const historyToggleBtn = document.getElementById('history-toggle-btn');
    const closeDrawerBtn = document.getElementById('close-drawer-btn');
    const historyDrawer = document.getElementById('history-drawer');
    const drawerOverlay = document.getElementById('drawer-overlay');
    const historyList = document.getElementById('history-list');
    const historyBadge = document.getElementById('history-badge');
    const clearHistoryBtn = document.getElementById('clear-history-btn');

    // Mejorar Prompt Elements (local Ollama llama3.2)
    const mejorarBtn = document.getElementById('mejorar-btn');
    const mejorarOverlay = document.getElementById('mejorar-overlay');
    const mejorarClose = document.getElementById('mejorar-close');
    const mejorarOriginal = document.getElementById('mejorar-original');
    const mejorarTemp = document.getElementById('mejorar-temp');
    const mejorarTempVal = document.getElementById('mejorar-temp-val');
    const mejorarRun = document.getElementById('mejorar-run');
    const mejorarModelStatus = document.getElementById('mejorar-model-status');
    const mejorarImproved = document.getElementById('mejorar-improved');
    const mejorarExplanation = document.getElementById('mejorar-explanation');
    const mejorarChatLog = document.getElementById('mejorar-chat-log');
    const mejorarChatInput = document.getElementById('mejorar-chat-input');
    const mejorarChatSend = document.getElementById('mejorar-chat-send');
    const mejorarUse = document.getElementById('mejorar-use');
    const soundToggleBtn = document.getElementById('sound-toggle-btn');
    const vaultboyLoading = document.getElementById('vaultboy-loading');
    const loadingStatusText = document.getElementById('loading-status-text');
    const tempNeedle = document.getElementById('temp-needle');
    const tempGlow = document.getElementById('temp-glow');
    const tempBars = document.getElementById('temp-bars');
    const tempReadoutLabel = document.getElementById('temp-readout-label');
    const tempReadoutNote = document.getElementById('temp-readout-note');

    // Preset Buttons
    const presetBtns = document.querySelectorAll('.preset-btn');

    // State
    let queryHistory = [];
    let mejorarState = {
        originalPrompt: '',
        improvedPrompt: '',
        chatHistory: []
    };
    let sfxEnabled = true;
    let audioCtx = null;
    let loadingTimer = null;

    // Initialize
    fetchHistory();

    // Event Listeners
    promptInput.addEventListener('input', updateCharCount);
    
    promptInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    });

    sendBtn.addEventListener('click', handleSend);

    presetBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const text = btn.getAttribute('data-text');
            promptInput.value = text;
            updateCharCount();
            promptInput.focus();
        });
    });

    // History Drawer Toggles
    historyToggleBtn.addEventListener('click', openHistoryDrawer);
    closeDrawerBtn.addEventListener('click', closeHistoryDrawer);
    drawerOverlay.addEventListener('click', closeHistoryDrawer);
    clearHistoryBtn.addEventListener('click', handleClearHistory);

    // Mejorar Prompt events
    mejorarBtn.addEventListener('click', openMejorarModal);
    mejorarClose.addEventListener('click', closeMejorarModal);
    soundToggleBtn.addEventListener('click', toggleSoundEffects);
    mejorarOverlay.addEventListener('click', (e) => {
        if (e.target === mejorarOverlay) closeMejorarModal();
    });
    mejorarTemp.addEventListener('input', () => {
        mejorarTempVal.textContent = Number(mejorarTemp.value).toFixed(2);
        updateTemperatureGraphic();
        playSfx('slider');
    });
    mejorarRun.addEventListener('click', runMejorarPrompt);
    mejorarUse.addEventListener('click', useImprovedPrompt);
    mejorarChatSend.addEventListener('click', sendMejorarChat);
    mejorarChatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            sendMejorarChat();
        }
    });

    document.querySelectorAll('button, .preset-btn, .history-item').forEach(el => {
        el.addEventListener('click', () => playSfx('click'));
    });

    updateTemperatureGraphic();

    function updateCharCount() {
        const len = promptInput.value.length;
        charCountEl.textContent = `${len} CHARACTERS`;
    }

    async function handleSend() {
        const text = promptInput.value.trim();
        if (!text) return;
        playSfx('execute');

        // Hide welcome card if visible
        if (welcomeCard) {
            welcomeCard.style.display = 'none';
        }

        // Add user message to feed
        appendUserMessage(text);

        // Clear input
        promptInput.value = '';
        updateCharCount();

        // Disable input while analyzing
        setLoadingState(true);

        try {
            const response = await fetch('/api/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: text })
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Failed to compute tokens');
            }

            const analysisData = await response.json();

            // Render AI response card
            appendAIAnalysisResponse(analysisData);

            // Refresh history
            fetchHistory();

        } catch (error) {
            console.error('Error computing tokens:', error);
            appendErrorMessage(error.message);
        } finally {
            setLoadingState(false);
            scrollToBottom();
        }
    }

    function appendUserMessage(text) {
        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message-group';
        msgDiv.innerHTML = `
            <div class="user-message">
                <div class="message-text">${escapeHtml(text)}</div>
                <div class="message-time">${timeStr}</div>
            </div>
        `;
        chatFeed.appendChild(msgDiv);
        scrollToBottom();
    }

    function appendAIAnalysisResponse(data) {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message-group';

        const origModels = data.original_analysis;
        const bestLang = data.best_language;
        const comparatives = data.lang_comparatives;

        // Model Prices per 1M tokens (input)
        const pricesPerMillion = {
            gpt4o: 5.00,
            gpt4: 30.00,
            claude35: 3.00,
            llama3: 0.00,
            gemini15: 3.50
        };

        // Build Multi-Model Summary Cards
        const modelsHtml = `
            <div class="models-grid">
                <div class="model-card gpt4o">
                    <span class="name">GPT-4o / GPT-4o-mini</span>
                    <span class="count">${origModels.gpt4o.token_count} <span>tokens</span></span>
                    <span class="vocab">${origModels.gpt4o.vocabulary}</span>
                    <span class="cost" style="color: var(--amber-bright); font-size: 0.8rem; margin-top: 5px;">Cost: $${((origModels.gpt4o.token_count / 1000000) * pricesPerMillion.gpt4o).toFixed(6)}</span>
                </div>
                <div class="model-card gpt4">
                    <span class="name">GPT-4 / GPT-3.5</span>
                    <span class="count">${origModels.gpt4.token_count} <span>tokens</span></span>
                    <span class="vocab">${origModels.gpt4.vocabulary}</span>
                    <span class="cost" style="color: var(--amber-bright); font-size: 0.8rem; margin-top: 5px;">Cost: $${((origModels.gpt4.token_count / 1000000) * pricesPerMillion.gpt4).toFixed(6)}</span>
                </div>
                <div class="model-card claude">
                    <span class="name">Claude 3.5 Sonnet</span>
                    <span class="count">${origModels.claude35.token_count} <span>tokens</span></span>
                    <span class="vocab">${origModels.claude35.vocabulary}</span>
                    <span class="cost" style="color: var(--amber-bright); font-size: 0.8rem; margin-top: 5px;">Cost: $${((origModels.claude35.token_count / 1000000) * pricesPerMillion.claude35).toFixed(6)}</span>
                </div>
                <div class="model-card llama">
                    <span class="name">Llama 3.1 (Meta)</span>
                    <span class="count">${origModels.llama3.token_count} <span>tokens</span></span>
                    <span class="vocab">${origModels.llama3.vocabulary}</span>
                    <span class="cost" style="color: var(--amber-bright); font-size: 0.8rem; margin-top: 5px;">Cost: $${((origModels.llama3.token_count / 1000000) * pricesPerMillion.llama3).toFixed(6)}</span>
                </div>
                <div class="model-card gemini">
                    <span class="name">Gemini 1.5 Pro</span>
                    <span class="count">${origModels.gemini15.token_count} <span>tokens</span></span>
                    <span class="vocab">${origModels.gemini15.vocabulary}</span>
                    <span class="cost" style="color: var(--amber-bright); font-size: 0.8rem; margin-top: 5px;">Cost: $${((origModels.gemini15.token_count / 1000000) * pricesPerMillion.gemini15).toFixed(6)}</span>
                </div>
            </div>
        `;

        // Soft Recommendation Banner - Vintage Report Card
        const bestLangHtml = `
            <div class="best-lang-banner">
                <div class="best-lang-badge-icon">
                    <i class="fa-solid fa-certificate"></i>
                </div>
                <div class="best-lang-content">
                    <div class="best-lang-title">
                        <span>${bestLang.flag} ${bestLang.name.toUpperCase()} IS MOST TOKEN-EFFICIENT</span>
                        <span class="savings-tag">-${bestLang.savings_percentage}% SAVED</span>
                    </div>
                    <div class="best-lang-text">
                        USES <strong>${bestLang.best_tokens} TOKENS</strong> VS ${bestLang.worst_tokens} TOKENS IN ${bestLang.worst_lang_name.toUpperCase()} (SAVINGS: ${bestLang.tokens_saved} TOKENS / EXECUTION).
                    </div>
                    <div class="best-lang-insight">
                        <i class="fa-solid fa-lightbulb"></i> &gt; ${escapeHtml(bestLang.insight)}
                    </div>
                </div>
            </div>
        `;

        // Interactive Token Inspector (GPT-4o chunks)
        const gpt4oChunks = origModels.gpt4o.chunks;
        
        // Group chunks by word for better visualization
        const wordGroups = [];
        let currentTokens = [];
        gpt4oChunks.forEach(chunk => {
            if (chunk.text.match(/^[\s\n]/)) { 
                if (currentTokens.length > 0) {
                    wordGroups.push(currentTokens);
                    currentTokens = [];
                }
            }
            currentTokens.push(chunk);
        });
        if (currentTokens.length > 0) wordGroups.push(currentTokens);

        let tokenChipsHtml = wordGroups.map((group, idx) => {
            const combinedText = group.map(c => c.text).join('');
            const tokenCount = group.length;
            let displayText = combinedText;
            let spaceClass = '';
            if (displayText === ' ') {
                displayText = '␣';
                spaceClass = 'token-chip-space';
            } else if (displayText === '\n') {
                displayText = '↵';
                spaceClass = 'token-chip-space';
            }
            const colorClass = group[0] ? `color-${group[0].color_index}` : 'color-0';
            
            return `<span class="token-chip ${colorClass} ${spaceClass}" 
                          style="display:inline-flex; align-items:center; gap:4px; padding-right:8px;"
                          data-text="${escapeHtml(combinedText)}"
                          data-tokens="${tokenCount}">
                ${escapeHtml(displayText)}
                <span style="font-size: 0.7em; opacity: 0.8; font-weight: bold; background: rgba(0,0,0,0.3); padding: 0 4px; border-radius: 2px;">
                    ${tokenCount} tok
                </span>
            </span>`;
        }).join('');

        const inspectorHtml = `
            <div class="token-inspector-section">
                <div class="inspector-header">
                    <span class="inspector-title">
                        <i class="fa-solid fa-microchip"></i> TOKEN INSPECTOR MATRIX (GPT-4o)
                    </span>
                    <span class="inspector-title" style="font-size: 1rem; color: var(--amber-bright);">
                        ${gpt4oChunks.length} TOTAL TOKENS
                    </span>
                </div>
                <div class="token-chunks-wrap">
                    ${tokenChipsHtml}
                </div>
                <div class="token-details-popover" id="popover-${data.id}">
                    <span>&gt; HOVER OR CLICK ANY PHOSPHOR TOKEN CHIP FOR BINARY/CHARACTER DETAILS</span>
                </div>
            </div>
        `;

        // Cross-Language Comparative Grid
        const maxTokensInGrid = Math.max(...Object.values(comparatives).map(c => c.models.gpt4o));

        let langCardsHtml = Object.values(comparatives).map(lang => {
            const isBest = lang.code === bestLang.code;
            const percentage = Math.round((lang.models.gpt4o / maxTokensInGrid) * 100);

            return `
                <div class="lang-card ${isBest ? 'is-best' : ''}">
                    <div class="lang-card-header">
                        <div class="lang-name-flag">
                            <span>${lang.flag}</span>
                            <span>${lang.name.toUpperCase()}</span>
                        </div>
                        <div class="lang-tokens-summary">
                            ${lang.models.gpt4o} <span style="font-size: 0.8rem;">TOKENS</span>
                        </div>
                    </div>
                    <div class="lang-preview-text" title="${escapeHtml(lang.text)}">
                        "${escapeHtml(lang.text)}"
                    </div>
                    <div class="lang-stats-bar">
                        <span>CTR: ${lang.ctr} CHAR/TOK</span>
                        <span>${lang.char_count} CHARS</span>
                    </div>
                    <button class="use-lang-btn retro-btn" data-text="${escapeHtml(lang.text)}" style="margin-top: 10px; width: 100%; font-size: 0.8rem; padding: 4px;">USAR ESTE PROMPT</button>
                    <div class="progress-bar-bg" style="margin-top: 10px;">
                        <div class="progress-bar-fill" style="width: ${percentage}%;"></div>
                    </div>
                </div>
            `;
        }).join('');

        const comparativeHtml = `
            <div class="comparative-section">
                <div class="comparative-title">
                    <i class="fa-solid fa-globe"></i> MULTILINGUAL PROMPT EFFICIENCY MATRIX
                </div>
                <div class="comparative-grid">
                    ${langCardsHtml}
                </div>
            </div>
        `;

        // Assemble Response Card
        msgDiv.innerHTML = `
            <div class="ai-analysis-card">
                <div class="analysis-header">
                    <div class="analysis-title">
                        <i class="fa-solid fa-chart-line"></i> &gt; COMPUTATION REPORT [ID: ${data.id}]
                    </div>
                </div>

                ${modelsHtml}
                ${bestLangHtml}
                ${inspectorHtml}
                ${comparativeHtml}
            </div>
        `;

        chatFeed.appendChild(msgDiv);

        // Bind hover & click events on Token Inspector Chips
        const cardElem = msgDiv.querySelector('.ai-analysis-card');
        const popoverElem = cardElem.querySelector(`#popover-${data.id}`);
        const tokenChips = cardElem.querySelectorAll('.token-chip');

        tokenChips.forEach(chip => {
            chip.addEventListener('mouseenter', () => {
                const text = chip.getAttribute('data-text');
                const tokens = chip.getAttribute('data-tokens');

                popoverElem.innerHTML = `
                    <span>WORD: <strong>"${escapeHtml(text)}"</strong></span>
                    <span>TOKENS USED: <strong>${tokens}</strong></span>
                `;
            });
        });

        // Bind click events on Multilingual Prompts
        cardElem.querySelectorAll('.use-lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                promptInput.value = btn.getAttribute('data-text');
                updateCharCount();
                promptInput.focus();
                playSfx('success');
            });
        });
    }

    function appendErrorMessage(msg) {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message-group';
        msgDiv.innerHTML = `
            <div class="ai-analysis-card" style="border-color: var(--red-vintage);">
                <div style="color: var(--red-vintage); font-family: var(--font-crt); font-size: 1.3rem; display: flex; align-items: center; gap: 0.5rem;">
                    <i class="fa-solid fa-triangle-exclamation"></i>
                    <span>ERROR: ${escapeHtml(msg)}</span>
                </div>
            </div>
        `;
        chatFeed.appendChild(msgDiv);
    }

    function setLoadingState(isLoading) {
        sendBtn.disabled = isLoading;
        if (isLoading) {
            sendBtn.innerHTML = `<span>COMPUTING...</span> <i class="fa-solid fa-spinner fa-spin"></i>`;
        } else {
            sendBtn.innerHTML = `<span>EXECUTE</span> <i class="fa-solid fa-play"></i>`;
        }
    }

    function scrollToBottom() {
        chatFeed.scrollTop = chatFeed.scrollHeight;
    }

    // History Operations
    async function fetchHistory() {
        try {
            const res = await fetch('/api/history');
            if (res.ok) {
                queryHistory = await res.json();
                renderHistoryList();
            }
        } catch (e) {
            console.error('Error fetching history:', e);
        }
    }

    function renderHistoryList() {
        historyBadge.textContent = queryHistory.length;

        if (queryHistory.length === 0) {
            historyList.innerHTML = `<div style="text-align: center; color: var(--amber-dim); padding: 2rem 0; font-family: var(--font-crt); font-size: 1.2rem;">*** ARCHIVE EMPTY ***</div>`;
            return;
        }

        historyList.innerHTML = queryHistory.map(item => {
            const best = item.best_language;
            return `
                <div class="history-item" data-id="${item.id}">
                    <div class="history-time">${item.timestamp}</div>
                    <div class="history-prompt">"${escapeHtml(item.original_prompt)}"</div>
                    <div class="history-meta">
                        <span>BEST: <strong>${best.flag} ${best.name.toUpperCase()}</strong></span>
                        <span>(-${best.savings_percentage}%)</span>
                    </div>
                </div>
            `;
        }).join('');

        // Bind click on history item to re-load analysis into view
        historyList.querySelectorAll('.history-item').forEach(el => {
            el.addEventListener('click', () => {
                const id = el.getAttribute('data-id');
                const found = queryHistory.find(q => q.id === id);
                if (found) {
                    closeHistoryDrawer();
                    if (welcomeCard) welcomeCard.style.display = 'none';
                    appendUserMessage(found.original_prompt);
                    appendAIAnalysisResponse(found);
                    scrollToBottom();
                }
            });
        });
    }

    async function handleClearHistory() {
        if (!confirm("CONFIRM PURGE: Clear all mainframe archive query logs?")) return;

        try {
            const res = await fetch('/api/history/clear', { method: 'POST' });
            if (res.ok) {
                queryHistory = [];
                renderHistoryList();
            }
        } catch (e) {
            console.error('Error clearing history:', e);
        }
    }

    function openHistoryDrawer() {
        historyDrawer.classList.add('open');
        drawerOverlay.classList.add('open');
    }

    function closeHistoryDrawer() {
        historyDrawer.classList.remove('open');
        drawerOverlay.classList.remove('open');
    }

    // Mejorar Prompt / Local AI Operations
    function openMejorarModal() {
        const currentText = promptInput.value.trim();
        if (!currentText) {
            playSfx('error');
            appendErrorMessage('TYPE A PROMPT FIRST, THEN USE MEJORAR PROMPT.');
            return;
        }

        playSfx('open');

        mejorarState = {
            originalPrompt: currentText,
            improvedPrompt: '',
            chatHistory: []
        };
        mejorarOriginal.textContent = currentText;
        mejorarImproved.innerHTML = '<span class="mejorar-placeholder">— Aún no ejecutado. Pulsa EJECUTAR MEJORA LOCAL —</span>';
        mejorarExplanation.textContent = '—';
        mejorarModelStatus.textContent = '';
        mejorarChatSend.disabled = true;
        mejorarUse.disabled = true;
        mejorarChatInput.value = '';
        if (mejorarChatLog) {
            mejorarChatLog.innerHTML = '';
        }
        mejorarOverlay.classList.add('open');
        mejorarOverlay.setAttribute('aria-hidden', 'false');
        updateTemperatureGraphic();
    }

    function closeMejorarModal() {
        playSfx('close');
        mejorarOverlay.classList.remove('open');
        mejorarOverlay.setAttribute('aria-hidden', 'true');
    }

    async function runMejorarPrompt() {
        if (!mejorarState.originalPrompt) return;

        playSfx('execute');
        showVaultboyLoading('Booting llama3.2 optimization core...');
        setMejorarLoading(true, 'LLAMA3.2 LOCAL THINKING...');
        mejorarImproved.textContent = 'Procesando con Ollama llama3.2 local...';
        mejorarExplanation.textContent = 'TOKEN-77 está reescribiendo y calculando claridad/token-efficiency...';

        try {
            const res = await fetch('/api/mejorar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: mejorarState.originalPrompt,
                    temperature: Number(mejorarTemp.value)
                })
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || data.explanation || 'Local prompt improvement failed');

            mejorarState.improvedPrompt = data.improved_prompt || '';
            mejorarImproved.textContent = mejorarState.improvedPrompt || '(No improved prompt returned.)';
            mejorarExplanation.textContent = data.explanation || '(No explanation returned.)';
            mejorarModelStatus.textContent = `OK :: ${data.model} @ temp ${Number(data.temperature).toFixed(2)}`;
            mejorarChatSend.disabled = !mejorarState.improvedPrompt;
            mejorarUse.disabled = !mejorarState.improvedPrompt;

            playSfx('success');
        } catch (err) {
            mejorarImproved.textContent = 'ERROR';
            mejorarExplanation.textContent = err.message;
            mejorarModelStatus.textContent = 'ERROR :: local model unavailable or failed';
            playSfx('error');
        } finally {
            hideVaultboyLoading();
            setMejorarLoading(false);
        }
    }

    async function sendMejorarChat() {
        const msg = mejorarChatInput.value.trim();
        if (!msg || !mejorarState.improvedPrompt) return;

        playSfx('execute');
        showVaultboyLoading('Vault-Boy is folding the new feature into the prompt...');
        mejorarChatInput.value = '';
        mejorarChatSend.disabled = true;
        mejorarImproved.innerHTML = '<span class="mejorar-placeholder">Recalculando e implementando features...</span>';
        mejorarModelStatus.textContent = 'LLAMA3.2 UPDATING PROMPT...';

        try {
            const res = await fetch('/api/mejorar/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    original_prompt: mejorarState.originalPrompt,
                    current_improved_prompt: mejorarState.improvedPrompt,
                    message: msg,
                    history: mejorarState.chatHistory,
                    temperature: Number(mejorarTemp.value)
                })
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || data.explanation || 'Local follow-up failed');

            mejorarState.chatHistory.push({ role: 'user', content: msg });
            mejorarState.chatHistory.push({ role: 'assistant', content: data.raw || data.explanation || data.improved_prompt });
            mejorarState.improvedPrompt = data.improved_prompt || mejorarState.improvedPrompt;

            mejorarImproved.textContent = mejorarState.improvedPrompt;
            mejorarExplanation.textContent = data.explanation || '(No explanation returned.)';
            mejorarUse.disabled = !mejorarState.improvedPrompt;
            mejorarModelStatus.textContent = `OK :: ${data.model} @ temp ${Number(data.temperature).toFixed(2)}`;
            playSfx('success');
        } catch (err) {
            mejorarImproved.textContent = 'ERROR';
            mejorarModelStatus.textContent = 'ERROR :: follow-up failed';
            playSfx('error');
        } finally {
            hideVaultboyLoading();
            mejorarChatSend.disabled = !mejorarState.improvedPrompt;
        }
    }

    function appendMejorarChatBubble(role, text) {
        const div = document.createElement('div');
        div.className = role === 'user' ? 'mejorar-chat-user' : 'mejorar-chat-ai';
        div.textContent = text;
        mejorarChatLog.appendChild(div);
        mejorarChatLog.scrollTop = mejorarChatLog.scrollHeight;
    }

    function setMejorarLoading(isLoading, statusText = '') {
        mejorarRun.disabled = isLoading;
        mejorarChatSend.disabled = isLoading || !mejorarState.improvedPrompt;
        mejorarUse.disabled = isLoading || !mejorarState.improvedPrompt;
        mejorarModelStatus.textContent = statusText;
        if (isLoading) {
            mejorarRun.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i><span>PROCESANDO...</span>`;
        } else {
            mejorarRun.innerHTML = `<i class="fa-solid fa-bolt"></i><span>EJECUTAR MEJORA LOCAL</span>`;
        }
    }

    function useImprovedPrompt() {
        if (!mejorarState.improvedPrompt) return;
        playSfx('success');
        promptInput.value = mejorarState.improvedPrompt;
        updateCharCount();
        closeMejorarModal();
        promptInput.focus();
    }

    function updateTemperatureGraphic() {
        if (!tempBars) return;
        const temp = Number(mejorarTemp.value || 0.7);
        const pct = Math.max(0, Math.min(1, temp / 2));
        const activeCount = Math.max(1, Math.round(pct * 10));

        let label = 'STABLE';
        let note = 'controlled rewrite';
        let color = 'var(--green-vintage)';
        if (temp < 0.35) {
            label = 'PRECISE';
            note = 'minimal variation';
            color = 'var(--green-vintage)';
        } else if (temp < 0.95) {
            label = 'STABLE';
            note = 'best for same result';
            color = 'var(--green-vintage)';
        } else if (temp < 1.45) {
            label = 'WILD';
            note = 'more creative wording';
            color = 'var(--amber-bright)';
        } else {
            label = 'CHAOTIC';
            note = 'may drift from intent';
            color = 'var(--red-vintage)';
        }

        tempReadoutLabel.textContent = label;
        tempReadoutLabel.style.color = color;
        tempReadoutNote.textContent = note;

        [...tempBars.querySelectorAll('span')].forEach((bar, idx) => {
            bar.classList.toggle('active', idx < activeCount && temp < 0.95);
            bar.classList.toggle('warn', idx < activeCount && temp >= 0.95 && temp < 1.45);
            bar.classList.toggle('hot', idx < activeCount && temp >= 1.45);
            bar.style.height = `${14 + Math.min(idx + 1, activeCount) * 5}px`;
        });
    }

    function showVaultboyLoading(initialText) {
        if (!vaultboyLoading) return;
        const statuses = [
            initialText || 'Booting local model...',
            'Vault-Boy is removing filler words...',
            'Compressing constraints into fewer tokens...',
            'Checking intent preservation...',
            'Tuning prompt for token efficiency...'
        ];
        let idx = 0;
        loadingStatusText.textContent = statuses[idx];
        vaultboyLoading.classList.add('open');
        vaultboyLoading.setAttribute('aria-hidden', 'false');
        clearInterval(loadingTimer);
        loadingTimer = setInterval(() => {
            idx = (idx + 1) % statuses.length;
            loadingStatusText.textContent = statuses[idx];
            playSfx('tick', 0.35);
        }, 1400);
    }

    function hideVaultboyLoading() {
        clearInterval(loadingTimer);
        loadingTimer = null;
        if (!vaultboyLoading) return;
        vaultboyLoading.classList.remove('open');
        vaultboyLoading.setAttribute('aria-hidden', 'true');
    }

    function toggleSoundEffects() {
        sfxEnabled = !sfxEnabled;
        soundToggleBtn.innerHTML = sfxEnabled
            ? `<i class="fa-solid fa-volume-high"></i><span>SFX ON</span>`
            : `<i class="fa-solid fa-volume-xmark"></i><span>SFX OFF</span>`;
        playSfx(sfxEnabled ? 'success' : 'close');
    }

    function getAudioContext() {
        if (!audioCtx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return null;
            audioCtx = new AudioContext();
        }
        if (audioCtx.state === 'suspended') audioCtx.resume();
        return audioCtx;
    }

    function playSfx(type, volumeScale = 1) {
        if (!sfxEnabled) return;
        const ctx = getAudioContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const osc = ctx.createOscillator();
        const noiseGain = ctx.createGain();
        const noise = ctx.createBufferSource();

        const settings = {
            click: { f1: 680, f2: 420, dur: 0.055, vol: 0.045, wave: 'square' },
            open: { f1: 220, f2: 540, dur: 0.13, vol: 0.06, wave: 'sawtooth' },
            close: { f1: 480, f2: 180, dur: 0.10, vol: 0.05, wave: 'triangle' },
            execute: { f1: 120, f2: 760, dur: 0.18, vol: 0.075, wave: 'sawtooth' },
            success: { f1: 540, f2: 900, dur: 0.16, vol: 0.07, wave: 'square' },
            error: { f1: 120, f2: 80, dur: 0.22, vol: 0.09, wave: 'sawtooth' },
            slider: { f1: 300 + Number(mejorarTemp.value) * 240, f2: 360 + Number(mejorarTemp.value) * 260, dur: 0.04, vol: 0.03, wave: 'triangle' },
            tick: { f1: 620, f2: 610, dur: 0.035, vol: 0.025, wave: 'square' }
        }[type] || { f1: 440, f2: 440, dur: 0.05, vol: 0.04, wave: 'square' };

        osc.type = settings.wave;
        osc.frequency.setValueAtTime(settings.f1, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, settings.f2), now + settings.dur);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1800, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(settings.vol * volumeScale, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + settings.dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + settings.dur + 0.02);

        const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.04, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.22;
        noise.buffer = buffer;
        noiseGain.gain.setValueAtTime((settings.vol * 0.32) * volumeScale, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(0.08, settings.dur));
        noise.connect(noiseGain);
        noiseGain.connect(ctx.destination);
        noise.start(now);
        noise.stop(now + 0.08);

        if (soundToggleBtn) {
            soundToggleBtn.classList.remove('sound-pulse');
            void soundToggleBtn.offsetWidth;
            soundToggleBtn.classList.add('sound-pulse');
        }
    }

    function escapeHtml(str) {
        return (str || '').replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
    }
    // ============================================
    // Excel Batch Ingestion (HU-012)
    // ============================================
    const optentTokensToggle = document.getElementById('optent-tokens-toggle');
    const excelProcessBtn = document.getElementById('excel-process-btn');
    const excelFileInput = document.getElementById('excel-file-input');
    const excelProgressContainer = document.getElementById('excel-progress-container');
    const excelProgressFill = document.getElementById('excel-progress-fill');
    const excelStatusText = document.getElementById('excel-status-text');
    const excelResultsContainer = document.getElementById('excel-results-container');

    if (excelProcessBtn && excelFileInput) {
        excelProcessBtn.addEventListener('click', () => {
            excelFileInput.click();
        });

        excelFileInput.addEventListener('change', async () => {
            const file = excelFileInput.files[0];
            if (!file) return;

            const welcomeCardElem = document.getElementById('welcome-card');
            if (welcomeCardElem) welcomeCardElem.style.display = 'block';

            playSfx('execute');
            excelProcessBtn.disabled = true;
            excelProgressContainer.style.display = 'block';
            excelResultsContainer.style.display = 'none';
            excelProgressFill.style.width = '0%';
            excelStatusText.textContent = 'Uploading file...';
            excelStatusText.style.color = 'var(--amber-dim)';

            try {
                const formData = new FormData();
                formData.append('file', file);
                formData.append('optent_tokens', optentTokensToggle ? optentTokensToggle.checked : true);

                const res = await fetch('/api/excel/process', {
                    method: 'POST',
                    body: formData
                });

                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to start excel processing');

                const jobId = data.job_id;
                pollExcelStatus(jobId);
            } catch (err) {
                excelStatusText.textContent = `Error: ${err.message}`;
                excelStatusText.style.color = 'var(--red-vintage)';
                excelProcessBtn.disabled = false;
                playSfx('error');
            }
            
            excelFileInput.value = ''; // reset
        });
    }

    async function pollExcelStatus(jobId, retryCount = 0) {
        try {
            const res = await fetch(`/api/excel/status/${jobId}`);
            if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
            const data = await res.json();

            if (data.error) throw new Error(data.error);

            excelProgressFill.style.width = `${data.progress || 0}%`;
            excelStatusText.textContent = `Status: ${(data.status || 'PROCESSING').toUpperCase()} (${data.progress || 0}%)`;

            if (data.status === 'completed') {
                playSfx('success');
                excelProcessBtn.disabled = false;
                showExcelResults(data.results);
            } else if (data.status === 'error') {
                throw new Error(data.error || 'Unknown error during processing');
            } else {
                setTimeout(() => pollExcelStatus(jobId, 0), 800);
            }
        } catch (err) {
            if (retryCount < 5) {
                setTimeout(() => pollExcelStatus(jobId, retryCount + 1), 1500);
            } else {
                excelStatusText.textContent = `Error: ${err.message}`;
                excelStatusText.style.color = 'var(--red-vintage)';
                excelProcessBtn.disabled = false;
                playSfx('error');
            }
        }
    }

    function showExcelResults(results) {
        excelResultsContainer.style.display = 'block';
        
        let html = `
            <div style="font-size: 1.2rem; margin-bottom: 1rem;"><i class="fa-solid fa-chart-pie"></i> EXCEL INGESTION COMPLETE</div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-bottom: 1rem;">
                <div><strong>Total Reviews:</strong> ${results.total_reviews}</div>
                <div><strong>Unique Processed:</strong> ${results.unique_reviews}</div>
                <div><strong>Original Tokens:</strong> ${results.original_tokens.toLocaleString()}</div>
                <div><strong>Optimized Tokens:</strong> ${results.optimized_tokens.toLocaleString()}</div>
                <div><strong>Daily Cost (Orig):</strong> $${results.daily_cost_original.toFixed(2)}</div>
                <div><strong>Daily Cost (Opt):</strong> $${results.daily_cost_optimized.toFixed(2)}</div>
            </div>
            <div style="background: rgba(0,0,0,0.3); padding: 0.5rem; border-left: 3px solid var(--amber-bright); margin-bottom: 1rem;">
                <strong>ESTIMATED SAVINGS:</strong> $${results.daily_savings.toFixed(2)} per 10k reviews/day
            </div>
            <a href="${results.download_url}" target="_blank" class="retro-btn btn-archive" style="display: inline-block; text-align: center; text-decoration: none; font-size: 0.9rem; margin-top: 0.5rem;">
                <i class="fa-solid fa-download"></i> DOWNLOAD STRUCTURED EXCEL
            </a>
        `;

        if (results.dashboard) {
            html += `
                <hr style="border-color: var(--green-vintage); margin: 2rem 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                    <div style="font-size: 1.2rem;"><i class="fa-solid fa-chart-bar"></i> DASHBOARD ANALYTICS</div>
                    <button id="export-pdf-btn" class="retro-btn btn-archive" style="font-size: 0.9rem; padding: 0.5rem 1rem;">
                        <i class="fa-solid fa-file-pdf"></i> EXPORT PDF
                    </button>
                </div>
                
                <div id="dashboard-graphics-container" style="padding: 1rem; border: 1px solid var(--green-vintage);">
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1.5rem; margin-bottom: 1rem;">
                        
                        <div style="background: rgba(0,0,0,0.4); padding: 1rem; border: 1px solid var(--green-vintage); display: flex; flex-direction: column; align-items: center;">
                            <h4 style="color: var(--amber-bright); text-align: center; margin-bottom: 1rem; width: 100%;">Most Sold Products</h4>
                            <div style="position: relative; width: 100%; max-width: 400px; aspect-ratio: 4/3;"><canvas id="mostSoldChart"></canvas></div>
                        </div>

                        <div style="background: rgba(0,0,0,0.4); padding: 1rem; border: 1px solid var(--green-vintage); display: flex; flex-direction: column; align-items: center;">
                            <h4 style="color: var(--amber-bright); text-align: center; margin-bottom: 1rem; width: 100%;">Sentiment by Product</h4>
                            <div style="position: relative; width: 100%; max-width: 400px; aspect-ratio: 4/3;"><canvas id="sentimentByProductChart"></canvas></div>
                        </div>
                        
                        <div style="background: rgba(0,0,0,0.4); padding: 1rem; border: 1px solid var(--green-vintage); display: flex; flex-direction: column; align-items: center;">
                            <h4 style="color: var(--amber-bright); text-align: center; margin-bottom: 1rem; width: 100%;">Sentiment Distribution</h4>
                            <div style="position: relative; width: 100%; max-width: 400px; aspect-ratio: 4/3;"><canvas id="sentimentChart"></canvas></div>
                        </div>

                        <div style="background: rgba(0,0,0,0.4); padding: 1rem; border: 1px solid var(--green-vintage); display: flex; flex-direction: column; align-items: center;">
                            <h4 style="color: var(--amber-bright); text-align: center; margin-bottom: 1rem; width: 100%;">Top Keywords</h4>
                            <div style="position: relative; width: 100%; max-width: 400px; aspect-ratio: 4/3;"><canvas id="keywordsChart"></canvas></div>
                        </div>
                        
                        <div style="background: rgba(0,0,0,0.4); padding: 1rem; border: 1px solid var(--green-vintage); display: flex; flex-direction: column; align-items: center;">
                            <h4 style="color: var(--amber-bright); text-align: center; margin-bottom: 1rem; width: 100%;">Tokens (Orig vs Opt)</h4>
                            <div style="position: relative; width: 100%; max-width: 400px; aspect-ratio: 4/3;"><canvas id="tokensChart"></canvas></div>
                        </div>
                        
                    </div>
                    
                    <div style="text-align: center; margin-top: 1.5rem; padding: 1rem; background: rgba(0,255,0,0.1); border: 2px dashed var(--green-vintage);">
                        <h3 style="color: var(--green-vintage); font-size: 2rem; margin: 0;">TOTAL REVIEWS: ${results.dashboard.total_reviews}</h3>
                    </div>
                </div>
            `;
        }

        excelResultsContainer.innerHTML = html;

        if (results.dashboard && window.Chart) {
            Chart.defaults.color = '#14fd14'; 
            Chart.defaults.font.family = "'VT323', monospace";

            const sentimentColors = {
                "VERY GOOD": '#14fd14', 
                "GOOD": '#5dfd5d', 
                "MID": '#ffb000', 
                "BAD": '#d03030', 
                "VERY BAD": '#800000' 
            };

            const mostSoldCanvas = document.getElementById('mostSoldChart');
            if (mostSoldCanvas) {
                new Chart(mostSoldCanvas, {
                    type: 'bar',
                    data: {
                        labels: Object.keys(results.dashboard.most_sold),
                        datasets: [{
                            label: 'Sales / Mentions',
                            data: Object.values(results.dashboard.most_sold),
                            backgroundColor: 'rgba(255, 176, 0, 0.7)',
                            borderColor: '#ffb000',
                            borderWidth: 1
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
                });
            }

            const sentimentByProductCanvas = document.getElementById('sentimentByProductChart');
            if (sentimentByProductCanvas && results.dashboard.sentiment_by_product) {
                const products = Object.keys(results.dashboard.sentiment_by_product);
                const datasets = [];
                Object.keys(sentimentColors).forEach(sent => {
                    const data = products.map(p => results.dashboard.sentiment_by_product[p][sent] || 0);
                    if (data.some(v => v > 0)) {
                        datasets.push({
                            label: sent,
                            data: data,
                            backgroundColor: sentimentColors[sent],
                            borderColor: '#0e0a06',
                            borderWidth: 1
                        });
                    }
                });
                
                new Chart(sentimentByProductCanvas, {
                    type: 'bar',
                    data: { labels: products, datasets: datasets },
                    options: { 
                        responsive: true, maintainAspectRatio: false,
                        scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }
                    }
                });
            }

            const sentimentCanvas = document.getElementById('sentimentChart');
            if (sentimentCanvas) {
                const labels = Object.keys(results.dashboard.sentiment_dist);
                const colors = labels.map(label => sentimentColors[label] || '#c2c2c2');

                new Chart(sentimentCanvas, {
                    type: 'doughnut',
                    data: {
                        labels: labels,
                        datasets: [{
                            data: Object.values(results.dashboard.sentiment_dist),
                            backgroundColor: colors,
                            borderColor: '#0e0a06',
                            borderWidth: 2
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false }
                });
            }

            const keywordsCanvas = document.getElementById('keywordsChart');
            if (keywordsCanvas && results.dashboard.top_keywords) {
                new Chart(keywordsCanvas, {
                    type: 'bar',
                    data: {
                        labels: Object.keys(results.dashboard.top_keywords),
                        datasets: [{
                            label: 'Mentions',
                            data: Object.values(results.dashboard.top_keywords),
                            backgroundColor: 'rgba(20, 253, 20, 0.7)',
                            borderColor: '#14fd14',
                            borderWidth: 1
                        }]
                    },
                    options: { 
                        indexAxis: 'y', 
                        responsive: true, 
                        maintainAspectRatio: false, 
                        scales: { x: { beginAtZero: true } } 
                    }
                });
            }
            
            const tokensCanvas = document.getElementById('tokensChart');
            if (tokensCanvas) {
                new Chart(tokensCanvas, {
                    type: 'bar',
                    data: {
                        labels: ['Original Tokens', 'Optimized Tokens'],
                        datasets: [{
                            label: 'Tokens Count',
                            data: [results.original_tokens, results.optimized_tokens],
                            backgroundColor: ['rgba(208, 48, 48, 0.7)', 'rgba(20, 253, 20, 0.7)'],
                            borderColor: ['#d03030', '#14fd14'],
                            borderWidth: 1
                        }]
                    },
                    options: { 
                        responsive: true, 
                        maintainAspectRatio: false, 
                        plugins: { legend: { display: false } },
                        scales: { y: { beginAtZero: true } } 
                    }
                });
            }
        }

        const exportBtn = document.getElementById('export-pdf-btn');
        if (exportBtn) {
            exportBtn.addEventListener('click', async () => {
                exportBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> GENERATING...';
                exportBtn.disabled = true;
                const target = document.getElementById('dashboard-graphics-container');
                try {
                    const canvas = await window.html2canvas(target, { scale: 1.5, backgroundColor: '#0e0a06' });
                    const imgData = canvas.toDataURL('image/jpeg', 0.9);
                    const pdf = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'px', format: [canvas.width, canvas.height] });
                    pdf.addImage(imgData, 'JPEG', 0, 0, canvas.width, canvas.height);
                    pdf.save('Token77_Dashboard_Report.pdf');
                } catch(e) {
                    console.error("PDF Export failed", e);
                } finally {
                    exportBtn.innerHTML = '<i class="fa-solid fa-file-pdf"></i> EXPORT PDF';
                    exportBtn.disabled = false;
                }
            });
        }
    }
});
