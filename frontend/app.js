const config = window.INTERVIEW_CONFIG || {};
const apiBaseUrl = (config.apiBaseUrl || 'http://localhost:8000').replace(/\/$/, '');
const state = { sessionId: null, autoSpeak: true, recognition: null, listening: false };
const FEMALE_VOICE_HINTS = ['ava', 'aria', 'zira', 'jenny', 'samantha', 'victoria', 'karen', 'moira', 'serena', 'sonia', 'libby', 'natasha', 'hazel', 'heera', 'veena', 'swara', 'female'];

const elements = {
    setup: document.querySelector('#setup'), interview: document.querySelector('#interview'), report: document.querySelector('#report'),
    setupForm: document.querySelector('#setupForm'), resume: document.querySelector('#resumeFile'), resumeLabel: document.querySelector('#resumeLabel'), resumeZone: document.querySelector('#resumeDropZone'),
    jdFile: document.querySelector('#jdFile'), jdLabel: document.querySelector('#jdLabel'), begin: document.querySelector('#beginButton'), setupError: document.querySelector('#setupError'),
    messages: document.querySelector('#messages'), answerForm: document.querySelector('#answerForm'), answer: document.querySelector('#answerInput'), send: document.querySelector('#sendButton'),
    questionProgress: document.querySelector('#questionProgress'), progressTotal: document.querySelector('#progressTotal'), feedback: document.querySelector('#feedbackCard'), interviewError: document.querySelector('#interviewError'),
    avatar: document.querySelector('#avatar'), voice: document.querySelector('#voiceToggle'), mic: document.querySelector('#micButton'), end: document.querySelector('#endButton')
};

function setLoading(button, loading, label) { button.disabled = loading; if (label) button.dataset.label = label; button.textContent = loading ? 'Working…' : button.dataset.label; }
function showError(target, message = '') { target.textContent = message; }
function addMessage(role, text) { const message = document.createElement('div'); message.className = `message ${role}`; message.innerHTML = `<div class="message-avatar">${role === 'assistant' ? 'A' : 'You'}</div><div class="bubble"></div>`; message.querySelector('.bubble').textContent = text; elements.messages.append(message); elements.messages.scrollTop = elements.messages.scrollHeight; }
function setProgress(number, total) { elements.questionProgress.textContent = `Question ${number}`; elements.progressTotal.textContent = `of ${total}`; }
function setAvatarSpeaking(value) { elements.avatar.classList.toggle('speaking', value); }

function interviewerVoice() {
    const voices = window.speechSynthesis.getVoices();
    const isPreferred = voice => FEMALE_VOICE_HINTS.some(hint => voice.name.toLowerCase().includes(hint));
    return voices.find(voice => isPreferred(voice) && voice.lang.toLowerCase().startsWith('en'))
        || voices.find(isPreferred)
        || voices.find(voice => voice.lang.toLowerCase().startsWith('en'))
        || voices[0];
}

function speak(text) {
    if (!state.autoSpeak || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = interviewerVoice();
    utterance.rate = .95; utterance.pitch = 1.1;
    utterance.onstart = () => setAvatarSpeaking(true);
    utterance.onend = utterance.onerror = () => setAvatarSpeaking(false);
    window.speechSynthesis.speak(utterance);
}

async function readResponse(response) { const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.detail || 'Something went wrong. Please try again.'); return body; }

elements.resume.addEventListener('change', () => { const file = elements.resume.files[0]; elements.resumeLabel.textContent = file ? file.name : 'Drop your résumé here'; elements.resumeZone.classList.toggle('has-file', Boolean(file)); });
elements.jdFile.addEventListener('change', () => { elements.jdLabel.textContent = elements.jdFile.files[0]?.name || ''; });

elements.setupForm.addEventListener('submit', async event => {
    event.preventDefault(); showError(elements.setupError);
    const form = new FormData(elements.setupForm);
    const jd = form.get('job_description').trim(); const jdFile = elements.jdFile.files[0];
    if (!jd && !jdFile) return showError(elements.setupError, 'Add a job description or upload its document.');
    setLoading(elements.begin, true, 'Start practice →');
    try {
        const result = await readResponse(await fetch(`${apiBaseUrl}/api/interviews`, { method: 'POST', body: form }));
        state.sessionId = result.session_id; elements.setup.classList.add('hidden'); elements.interview.classList.remove('hidden');
        setProgress(result.question_number, result.max_questions); addMessage('assistant', result.question); speak(result.question);
    } catch (error) { showError(elements.setupError, error.message); }
    finally { setLoading(elements.begin, false); }
});

function showFeedback(feedback) { if (!feedback) return; elements.feedback.innerHTML = `<strong>${feedback.score}/10 for that answer</strong><p>${feedback.feedback}</p><p><b>Try next:</b> ${feedback.improvement}</p>`; elements.feedback.classList.remove('hidden'); }

elements.answerForm.addEventListener('submit', async event => {
    event.preventDefault(); const answer = elements.answer.value.trim(); if (!answer || !state.sessionId) return;
    showError(elements.interviewError); addMessage('user', answer); elements.answer.value = ''; elements.answer.disabled = true; setLoading(elements.send, true, 'Send answer →');
    try {
        const result = await readResponse(await fetch(`${apiBaseUrl}/api/interviews/${state.sessionId}/answers`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ answer }) }));
        showFeedback(result.feedback);
        if (result.finished) return showReport(result.final_report);
        setProgress(result.question_number, result.max_questions); addMessage('assistant', result.question); speak(result.question);
    } catch (error) { showError(elements.interviewError, error.message); }
    finally { elements.answer.disabled = false; setLoading(elements.send, false); elements.answer.focus(); }
});

function listItems(id, values) { const list = document.querySelector(id); list.replaceChildren(...values.map(value => { const item = document.createElement('li'); item.textContent = value; return item; })); }
function showReport(report) { window.speechSynthesis?.cancel(); setAvatarSpeaking(false); elements.interview.classList.add('hidden'); elements.report.classList.remove('hidden'); document.querySelector('#scoreValue').textContent = report.overall_score; document.querySelector('#reportSummary').textContent = report.summary; listItems('#strengths', report.strengths); listItems('#opportunities', report.opportunities); listItems('#nextSteps', report.next_steps); window.scrollTo({top:0,behavior:'smooth'}); }

elements.voice.addEventListener('click', () => { state.autoSpeak = !state.autoSpeak; elements.voice.setAttribute('aria-pressed', String(state.autoSpeak)); elements.voice.textContent = state.autoSpeak ? '🔊 Voice on' : '🔇 Voice off'; if (!state.autoSpeak) window.speechSynthesis?.cancel(); });
elements.answer.addEventListener('keydown', event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) elements.answerForm.requestSubmit(); });
elements.end.addEventListener('click', async () => { if (state.sessionId) await fetch(`${apiBaseUrl}/api/interviews/${state.sessionId}`, {method:'DELETE'}).catch(() => {}); window.location.reload(); });
document.querySelector('#restartButton').addEventListener('click', () => window.location.reload());

if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();

if ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition; state.recognition = new Recognition(); state.recognition.lang = 'en-US'; state.recognition.interimResults = false;
    state.recognition.onstart = () => { state.listening = true; elements.mic.classList.add('listening'); };
    state.recognition.onresult = event => { elements.answer.value = event.results[0][0].transcript; };
    state.recognition.onend = () => { state.listening = false; elements.mic.classList.remove('listening'); };
    elements.mic.addEventListener('click', () => state.listening ? state.recognition.stop() : state.recognition.start());
} else { elements.mic.disabled = true; elements.mic.title = 'Voice input is not supported in this browser'; }
