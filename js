(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const el = {
    status: $('status'), statusDot: $('statusDot'), networkValue: $('networkValue'), networkDetail: $('networkDetail'),
    latency: $('latencyValue'), clock: $('clock'), localStatus: $('localStatus'),
    chatBox: $('chatBox'), chatForm: $('chatForm'), msgInput: $('msgInput'), btnSend: $('btnSend'),
    btnVoice: $('btnVoice'), btnCam: $('btnCam'), btnStop: $('btnStop'), video: $('videoPreview'), deviceInfo: $('deviceInfo'),
    codeInput: $('codeInput'), btnRun: $('btnRun'), codeOut: $('codeOut'), core: $('videoSmokeContainer'),
    coreState: $('coreState'), coreDescription: $('coreDescription'), settings: $('settingsDialog'),
    apiUrl: $('apiUrl'), btnSettings: $('btnSettings'), btnSaveApi: $('btnSaveApi'), btnTest: $('btnTest'),
    settingsFeedback: $('settingsFeedback'), btnInstall: $('btnInstall')
  };
  const CONFIG = { language: 'pt-BR', historyLimit: 24, provider: 'default' };
  let apiBase = localStorage.getItem('fenix_api_base') || '';
  let history = [], stream = null, recognition = null, recognizing = false, sending = false, running = false;
  let installPrompt = null;
  const smoke = window.SmokeAudioFX;

  function endpoint(path) { return `${apiBase.replace(/\/+$/, '')}${path}`; }
  async function request(path, options = {}) {
    if (!apiBase) throw new Error('Configure a URL pública do backend no botão de configurações.');
    const response = await fetch(endpoint(path), { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) } });
    const type = response.headers.get('content-type') || '';
    const data = type.includes('application/json') ? await response.json() : { detail: await response.text() };
    if (!response.ok) throw new Error(data.detail || data.error || data.message || `HTTP ${response.status}`);
    return data;
  }
  function message(text, who = 'bot') {
    const node = document.createElement('div'); node.className = `message ${who}-message`;
    const label = document.createElement('span'); label.className = 'message-label';
    label.textContent = who === 'user' ? 'OPERADOR' : who === 'system' ? 'SISTEMA' : 'PROJECT FENIX';
    const body = document.createElement('div'); body.textContent = String(text);
    node.append(label, body); el.chatBox.appendChild(node); el.chatBox.scrollTop = el.chatBox.scrollHeight;
  }
  function setCore(state, description) {
    el.core.dataset.processing = state === 'processing' ? 'true' : 'false';
    el.core.dataset.speaking = state === 'speaking' ? 'true' : 'false';
    el.coreState.textContent = state === 'processing' ? 'PROCESSANDO' : state === 'speaking' ? 'RESPONDENDO' : 'EM ESPERA';
    el.coreDescription.textContent = description || (state === 'processing' ? 'Processando solicitação no servidor.' : state === 'speaking' ? 'O núcleo está transmitindo a resposta.' : 'Núcleo pronto. Aguardando comunicação com o modelo.');
    if (smoke) smoke.setSpeaking(state === 'speaking' || state === 'processing');
  }
  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(String(text));
    utterance.lang = CONFIG.language; utterance.rate = 1; utterance.pitch = 1;
    utterance.onstart = () => setCore('speaking', 'Transmitindo resposta por voz.');
    utterance.onboundary = () => { if (smoke) smoke.pulse(.85); };
    utterance.onend = () => setCore('idle'); utterance.onerror = () => setCore('idle');
    window.speechSynthesis.speak(utterance);
  }
  function updateHistory(role, content) { history.push({ role, content }); if (history.length > CONFIG.historyLimit) history = history.slice(-CONFIG.historyLimit); }
  async function sendMessage(text) {
    const content = String(text || '').trim(); if (!content || sending) return;
    sending = true; el.btnSend.disabled = true; message(content, 'user'); updateHistory('user', content); el.msgInput.value = ''; setCore('processing');
    try {
      const result = await request('/chat', { method: 'POST', body: JSON.stringify({ message: content, history, provider: CONFIG.provider }) });
      const reply = result.reply ?? result.response ?? result.message ?? result.output;
      if (reply === undefined || reply === null || reply === '') throw new Error('A API respondeu, mas não retornou reply/response/message/output.');
      const answer = typeof reply === 'string' ? reply : JSON.stringify(reply);
      message(answer, 'bot'); updateHistory('assistant', answer); speak(answer);
    } catch (error) { message(`Falha na comunicação: ${error.message}`, 'system'); setCore('idle'); }
    finally { sending = false; el.btnSend.disabled = false; el.msgInput.focus(); }
  }
  function setConnection(online, latency = null, detail = '') {
    el.status.textContent = online ? 'API CONECTADA' : 'API OFFLINE'; el.statusDot.classList.toggle('online', online);
    el.networkValue.textContent = online ? 'ONLINE' : 'OFFLINE'; el.networkDetail.textContent = detail || (online ? 'Backend respondeu' : 'Aguardando conexão');
    el.latency.textContent = latency === null ? '—' : `${latency} ms`;
  }
  async function checkHealth() {
    if (!apiBase) { setConnection(false, null, 'Configure a URL do Render'); return; }
    const start = performance.now();
    try { const data = await request('/health'); const ms = Math.round(performance.now() - start); const ok = data.status === 'ok' || data.ok === true || data.status === 'healthy' || responseLooksHealthy(data); setConnection(ok, ms, ok ? 'Render respondeu normalmente' : 'Resposta recebida; estado não confirmado'); }
    catch (error) { setConnection(false, null, error.message.includes('Failed to fetch') ? 'Verifique URL, CORS e serviço' : error.message); }
  }
  function responseLooksHealthy(data) { return !!data && typeof data === 'object' && !data.error && !data.detail; }
  function updateClock() { el.clock.textContent = new Date().toLocaleTimeString('pt-BR'); }
  function initSpeech() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { el.btnVoice.disabled = true; el.btnVoice.title = 'Reconhecimento de voz não suportado neste navegador'; return; }
    recognition = new SpeechRecognition(); recognition.lang = CONFIG.language; recognition.continuous = false; recognition.interimResults = true;
    recognition.onstart = () => { recognizing = true; el.btnVoice.classList.add('active'); el.btnVoice.innerHTML = '◉ <span>OUVINDO...</span>'; };
    recognition.onresult = event => { let finalText = '', interim = ''; for (let i = event.resultIndex; i < event.results.length; i++) { const part = event.results[i][0].transcript; if (event.results[i].isFinal) finalText += part; else interim += part; } if (interim) el.msgInput.value = interim; if (finalText.trim()) sendMessage(finalText.trim()); };
    recognition.onerror = event => { if (!['no-speech', 'aborted'].includes(event.error)) message(`Reconhecimento de voz: ${event.error}`, 'system'); };
    recognition.onend = () => { recognizing = false; el.btnVoice.classList.remove('active'); el.btnVoice.innerHTML = '◉ <span>FALAR</span>'; };
  }
  function toggleVoice() { if (!recognition) return; if (recognizing) recognition.stop(); else { try { recognition.start(); } catch (error) { message(error.message, 'system'); } } }
  async function toggleCamera() {
    if (stream) { stream.getTracks().forEach(track => track.stop()); stream = null; el.video.srcObject = null; el.deviceInfo.textContent = 'DISPOSITIVOS DESCONECTADOS'; el.btnCam.innerHTML = '◎ <span>CÂMERA / MIC</span>'; if (smoke) smoke.setSpeaking(false); return; }
    if (!navigator.mediaDevices?.getUserMedia) { message('Câmera e microfone exigem HTTPS e suporte do navegador.', 'system'); return; }
    el.btnCam.disabled = true;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); el.video.srcObject = stream; await el.video.play(); if (smoke) { try { await smoke.attachMicStream(stream); } catch (e) { console.warn(e); } } el.deviceInfo.textContent = 'CÂMERA E MICROFONE ATIVOS'; el.btnCam.innerHTML = '◎ <span>DESATIVAR</span>'; }
    catch (error) { if (stream) stream.getTracks().forEach(track => track.stop()); stream = null; message(`Não foi possível acessar os dispositivos: ${error.message}`, 'system'); }
    finally { el.btnCam.disabled = false; }
  }
  async function executeCode() {
    const code = el.codeInput.value.trim(); if (!code || running) { if (!code) el.codeOut.textContent = 'Insira um código Python.'; return; }
    running = true; el.btnRun.disabled = true; el.btnRun.textContent = 'EXECUTANDO...'; el.codeOut.textContent = 'Enviando para o backend...'; setCore('processing', 'Executando tarefa remota.');
    try { const result = await request('/run-code', { method: 'POST', body: JSON.stringify({ code, language: 'python' }) }); el.codeOut.textContent = `STDOUT:\n${result.stdout ?? ''}\n\nSTDERR:\n${result.stderr ?? ''}\n\nEXIT CODE: ${result.exit_code ?? 'não informado'}`; message('Execução remota concluída. Consulte a saída no executor.', 'system'); }
    catch (error) { el.codeOut.textContent = `ERRO\n${error.message}`; }
    finally { running = false; el.btnRun.disabled = false; el.btnRun.textContent = 'EXECUTAR NO SERVIDOR ↗'; setCore('idle'); }
  }
  el.chatForm.addEventListener('submit', event => { event.preventDefault(); sendMessage(el.msgInput.value); });
  el.btnVoice.addEventListener('click', toggleVoice); el.btnCam.addEventListener('click', toggleCamera); el.btnStop.addEventListener('click', () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); setCore('idle', 'Transmissão de voz interrompida.'); });
  el.btnRun.addEventListener('click', executeCode);
  el.btnSettings.addEventListener('click', () => { el.apiUrl.value = apiBase; el.settingsFeedback.textContent = ''; el.settings.showModal(); });
  el.btnSaveApi.addEventListener('click', () => { const value = el.apiUrl.value.trim().replace(/\/+$/, ''); if (value && !/^https?:\/\//i.test(value)) { el.settingsFeedback.textContent = 'Informe uma URL começando com https://'; return; } apiBase = value; localStorage.setItem('fenix_api_base', apiBase); el.settingsFeedback.textContent = apiBase ? 'URL salva neste dispositivo.' : 'URL removida.'; checkHealth(); });
  el.btnTest.addEventListener('click', async () => { const original = apiBase; apiBase = el.apiUrl.value.trim().replace(/\/+$/, ''); el.settingsFeedback.textContent = 'Testando /health...'; await checkHealth(); el.settingsFeedback.textContent = el.status.textContent === 'API CONECTADA' ? `Conexão confirmada · ${el.latency.textContent}` : 'Não foi possível confirmar. Confira URL, rota /health e CORS.'; apiBase = original; });
  window.addEventListener('online', () => { el.localStatus.textContent = 'CONECTADO'; checkHealth(); });
  window.addEventListener('offline', () => { el.localStatus.textContent = 'OFFLINE'; setConnection(false, null, 'Dispositivo sem internet'); });
  window.addEventListener('beforeunload', () => { if (stream) stream.getTracks().forEach(track => track.stop()); if (recognition && recognizing) recognition.stop(); if ('speechSynthesis' in window) window.speechSynthesis.cancel(); });
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; el.btnInstall.hidden = false; el.btnInstall.textContent = '＋ INSTALAR APP'; });
  el.btnInstall.addEventListener('click', async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; el.btnInstall.hidden = true; });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(error => console.warn('Service worker:', error)));
  if (apiBase) el.apiUrl.value = apiBase;
  initSpeech(); updateClock(); setInterval(updateClock, 1000); checkHealth(); setInterval(checkHealth, 30000);
  el.localStatus.textContent = navigator.onLine ? 'CONECTADO' : 'OFFLINE';
  console.info('PROJECT FENIX PWA inicializado.');
})();



(() => {
    "use strict";
    const canvas = document.getElementById("matrixRain");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const characters = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ<>/{}[]";
    const fontSize = 17;
    let columns = 0, drops = [], speeds = [], animationFrame;
    let width = 0, height = 0, dpr = 1;

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + "px";
        canvas.style.height = height + "px";
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        columns = Math.ceil(width / fontSize);
        drops = [];
        speeds = [];
        for (let i = 0; i < columns; i++) {
            drops[i] = Math.random() * -80;
            speeds[i] = 0.35 + Math.random() * 1.1;
        }
    }

    function draw() {
        ctx.fillStyle = "rgba(5, 0, 0, 0.085)";
        ctx.fillRect(0, 0, width, height);
        ctx.font = fontSize + "px monospace";
        for (let i = 0; i < columns; i++) {
            const character = characters.charAt(Math.floor(Math.random() * characters.length));
            const x = i * fontSize;
            const y = drops[i] * fontSize;
            const randomColor = Math.random();
            if (randomColor > 0.97) {
                ctx.fillStyle = "#ffb3b3";
                ctx.shadowColor = "#ff3333";
                ctx.shadowBlur = 14;
            } else if (randomColor > 0.65) {
                ctx.fillStyle = "#ff1e1e";
                ctx.shadowColor = "#ff0000";
                ctx.shadowBlur = 8;
            } else {
                ctx.fillStyle = "rgba(190, 0, 0, 0.85)";
                ctx.shadowBlur = 2;
            }
            ctx.fillText(character, x, y);
            ctx.shadowBlur = 0;
            if (y > height && Math.random() > 0.975) {
                drops[i] = Math.random() * -30;
                speeds[i] = 0.35 + Math.random() * 1.1;
            }
            drops[i] += speeds[i];
        }
        animationFrame = requestAnimationFrame(draw);
    }

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) cancelAnimationFrame(animationFrame);
        else {
            cancelAnimationFrame(animationFrame);
            animationFrame = requestAnimationFrame(draw);
        }
    });
    resize();
    draw();
})();




(() => {
    "use strict";
    const container = document.getElementById("videoSmokeContainer");
    const label = document.getElementById("smokeStatus");
    if (!container || !label) return;

    let audioContext = null, analyser = null, microphoneSource = null, microphoneData = null;
    let speaking = false, ttsPulse = 0, microphoneLevel = 0, currentIntensity = 0.28;
    const baseIntensity = 0.28;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

    function setSpeaking(value) {
        speaking = Boolean(value);
        container.dataset.speaking = String(speaking);
        label.textContent = speaking ? "AGENTE FALANDO" : "AGENTE EM ESPERA";
    }

    function pulse(level = 1) {
        ttsPulse = Math.max(ttsPulse, clamp(Number(level) || 0, 0, 1));
    }

    async function attachMicStream(stream) {
        if (!stream || !stream.getAudioTracks().length) throw new Error("O stream não possui áudio.");
        try {
            if (!audioContext) {
                const AudioContextClass = window.AudioContext || window.webkitAudioContext;
                if (!AudioContextClass) throw new Error("AudioContext não suportado.");
                audioContext = new AudioContextClass();
            }
            if (audioContext.state === "suspended") await audioContext.resume();
            if (microphoneSource) {
                try { microphoneSource.disconnect(); } catch (_) {}
            }
            analyser = audioContext.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.75;
            microphoneData = new Uint8Array(analyser.frequencyBinCount);
            microphoneSource = audioContext.createMediaStreamSource(stream);
            microphoneSource.connect(analyser);
            return true;
        } catch (error) {
            console.error("SmokeAudioFX:", error);
            throw error;
        }
    }

    function getMicrophoneLevel() {
        if (!analyser || !microphoneData) return 0;
        analyser.getByteFrequencyData(microphoneData);
        let total = 0;
        for (let i = 0; i < microphoneData.length; i++) total += microphoneData[i];
        return clamp((total / microphoneData.length / 255) * 2.8, 0, 1);
    }

    function animate() {
        const micLevel = getMicrophoneLevel();
        microphoneLevel += (micLevel - microphoneLevel) * 0.18;
        const speechActive = Boolean(window.speechSynthesis && window.speechSynthesis.speaking);
        const audioActive = speaking || speechActive || microphoneLevel > 0.06;
        const combinedLevel = Math.max(microphoneLevel, ttsPulse, speechActive ? 0.25 : 0);
        const targetIntensity = audioActive ? 0.42 + combinedLevel * 0.55 : baseIntensity;
        currentIntensity += (targetIntensity - currentIntensity) * 0.12;
        currentIntensity = clamp(currentIntensity, baseIntensity, 0.95);
        const speed = audioActive ? 8 - combinedLevel * 4 : 12;
        const scale = audioActive ? 1.15 + combinedLevel * 0.45 : 1;
        container.style.setProperty("--smoke-intensity", currentIntensity.toFixed(3));
        container.style.setProperty("--smoke-speed", speed.toFixed(2) + "s");
        container.style.setProperty("--smoke-scale", scale.toFixed(2));
        ttsPulse *= 0.91;
        if (ttsPulse < 0.01) ttsPulse = 0;
        requestAnimationFrame(animate);
    }

    window.SmokeAudioFX = { setSpeaking, pulse, attachMicStream };
    setSpeaking(false);
    animate();
})();