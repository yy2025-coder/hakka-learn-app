/**
 * 客語學習平台 HakkaLearn — 本機版
 * 串接 BRONCI 客語四縣腔 TTS / ASR API
 *
 * 帳密用 .env 環境變數保護，毋會寫在程式碼裡背。
 * 請 cp .env.example .env 再填入你个 BRONCI 帳號資料。
 */

import { useState, useRef, useCallback, useEffect } from "react";

/* ═══════════════════════════════════════════════════════
   從 .env 讀取 BRONCI API 設定
   透過 Vite proxy 轉發，不會有 CORS 問題
   ═══════════════════════════════════════════════════════ */
const API_CONFIG = {
  tts: {
    // 走 Vite proxy（vite.config.js 會轉發到 https://140.113.30.204:8461）
    proxyPath: "/tts-api",
    username: import.meta.env.VITE_TTS_USERNAME   || "",
    password: import.meta.env.VITE_TTS_PASSWORD   || "",
  },
  asr: {
    // 走 Vite proxy（vite.config.js 會轉發到 https://140.113.30.204:8451）
    proxyPath: "/asr-api",
    wsProxyPath: "/asr-ws",
    username: import.meta.env.VITE_ASR_USERNAME   || "",
    password: import.meta.env.VITE_ASR_PASSWORD   || "",
  },
  hakkaVoice: {
    languageCode: "hak-xi-TW",
    name:         "hak-xi-TW-vs2-F01",
    textType:     "characters",
    speakingRate: 0.85,
  },
  mandarinVoice: {
    languageCode: "cmn-TW",
    name:         "cmn-TW-vs2-F01",
    textType:     "common",
    speakingRate: 1.0,
  },
};

// 本機有帳號 = 本機模式啟用；Vercel 部署 = 透過 VITE_DEPLOY_MODE 標記啟用
const IS_DEPLOYED = import.meta.env.VITE_DEPLOY_MODE === "vercel";
const IS_API_READY = !!API_CONFIG.tts.username || IS_DEPLOYED;
const IS_ASR_READY = !!API_CONFIG.asr.username || IS_DEPLOYED;
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ═══════════════════════════════════════════════════════
   語料資料
   ═══════════════════════════════════════════════════════ */
const CORPUS = {
  daily: {
    label: "日常生活用語", icon: "☀️", color: "amber",
    phrases: [
      { id:"d1", hakka:"你好",       hakkaRoman:"Ngi2 ho3",             mandarin:"你好",         note:"打招呼" },
      { id:"d2", hakka:"早晨好",     hakkaRoman:"Zo2 shin2 ho3",       mandarin:"早上好",       note:"朝晨問候" },
      { id:"d3", hakka:"謝謝你",     hakkaRoman:"Cia3 cia3 ngi2",      mandarin:"謝謝你",       note:"多謝" },
      { id:"d4", hakka:"對不起",     hakkaRoman:"Tui4 m4 hi2",         mandarin:"對不起",       note:"失禮" },
      { id:"d5", hakka:"再見",       hakkaRoman:"Cai4 kien4",          mandarin:"再見",         note:"辭別" },
      { id:"d6", hakka:"有無問題？", hakkaRoman:"Yiu2 mo2 mun2 ti2？", mandarin:"有沒有問題？", note:"確認理解" },
    ],
  },
  meal: {
    label: "食事用語", icon: "🍱", color: "orange",
    phrases: [
      { id:"m1", hakka:"食飯",   hakkaRoman:"Shit8 fan3",        mandarin:"吃飯",   note:"食飯" },
      { id:"m2", hakka:"食點心", hakkaRoman:"Shit8 tiam3 xim1",  mandarin:"吃點心", note:"食點心時間" },
      { id:"m3", hakka:"喝水",   hakkaRoman:"Hot5 shui2",        mandarin:"喝水",   note:"喝水" },
      { id:"m4", hakka:"好食",   hakkaRoman:"Ho3 shit8",         mandarin:"好吃",   note:"好食" },
      { id:"m5", hakka:"食飽了", hakkaRoman:"Shit8 bau3 le3",    mandarin:"吃飽了", note:"食飽了" },
      { id:"m6", hakka:"洗手",   hakkaRoman:"Se2 shiu2",         mandarin:"洗手",   note:"食飯前衛生" },
    ],
  },
  classroom: {
    label: "班級經營用語", icon: "🏫", color: "teal",
    phrases: [
      { id:"c1", hakka:"請坐",   hakkaRoman:"Ciang2 co3",    mandarin:"請坐",   note:"請坐下" },
      { id:"c2", hakka:"起立",   hakkaRoman:"Hi2 lip8",      mandarin:"起立",   note:"請企起來" },
      { id:"c3", hakka:"安靜",   hakkaRoman:"On1 cin4",      mandarin:"安靜",   note:"維持秩序" },
      { id:"c4", hakka:"排好隊", hakkaRoman:"Pai2 ho3 tui4", mandarin:"排好隊", note:"排隊" },
      { id:"c5", hakka:"來這下", hakkaRoman:"Loi2 nga2 ha4", mandarin:"來這裡", note:"集合" },
      { id:"c6", hakka:"注意看", hakkaRoman:"Zu4 yi4 kon3",  mandarin:"注意看", note:"引導注意" },
    ],
  },
  instruction: {
    label: "教學指示用語", icon: "📢", color: "blue",
    phrases: [
      { id:"i1", hakka:"跟我講",   hakkaRoman:"Kin1 ngai2 gong3",   mandarin:"跟我說",   note:"跈講" },
      { id:"i2", hakka:"看這下",   hakkaRoman:"Kon3 nga2 ha4",      mandarin:"看這裡",   note:"引導目珠" },
      { id:"i3", hakka:"用手指",   hakkaRoman:"Yung4 shiu2 ji2",    mandarin:"用手指",   note:"指認活動" },
      { id:"i4", hakka:"做伙講",   hakkaRoman:"Co4 fo2 gong3",      mandarin:"一起說",   note:"做伙講" },
      { id:"i5", hakka:"很好",     hakkaRoman:"Hen2 ho3",           mandarin:"很好",     note:"獎勵" },
      { id:"i6", hakka:"再來一擺", hakkaRoman:"Cai4 loi2 id4 bai3", mandarin:"再來一次", note:"重複練習" },
    ],
  },
  outdoor: {
    label: "外背大肌肉用語", icon: "🌿", color: "green",
    phrases: [
      { id:"o1", hakka:"走走",   hakkaRoman:"Zeu2 zeu2",       mandarin:"走一走", note:"行路" },
      { id:"o2", hakka:"跑步",   hakkaRoman:"Pau2 pu4",        mandarin:"跑步",   note:"走緊" },
      { id:"o3", hakka:"跳跳",   hakkaRoman:"Tiau3 tiau3",     mandarin:"跳一跳", note:"跳跳" },
      { id:"o4", hakka:"爬上去", hakkaRoman:"Pa2 shong4 hi4",  mandarin:"爬上去", note:"爬上去" },
      { id:"o5", hakka:"滾圓圓", hakkaRoman:"Gung2 yen2 yen2", mandarin:"滾一滾", note:"滾動" },
      { id:"o6", hakka:"停！",   hakkaRoman:"Tang2！",         mandarin:"停！",   note:"停止信號" },
    ],
  },
  theme: {
    label: "教學主題用語", icon: "🎨", color: "purple",
    phrases: [
      { id:"t1", hakka:"紅色",       hakkaRoman:"Fung2 set8",      mandarin:"紅色",       note:"色彩主題" },
      { id:"t2", hakka:"黃色",       hakkaRoman:"Wong2 set8",      mandarin:"黃色",       note:"色彩主題" },
      { id:"t3", hakka:"狗牯",       hakkaRoman:"Gieu2 gu2",       mandarin:"狗",         note:"動物主題" },
      { id:"t4", hakka:"貓狸",       hakkaRoman:"Meu1 li2",        mandarin:"貓",         note:"動物主題" },
      { id:"t5", hakka:"一、二、三", hakkaRoman:"Id4、ngi4、sam1", mandarin:"一、二、三", note:"數目主題" },
      { id:"t6", hakka:"大細",       hakkaRoman:"Tai4 se4",        mandarin:"大小",       note:"概念主題" },
    ],
  },
};

const SONGS = [
  {
    id: "s1", title: "月光光", tempo: "中板 ♩=80",
    lines: [
      { hakka: "月光光，秀才郎", hakkaRoman: "Ngied gong1 gong1, xiu4 coi2 long2", mandarin: "月光光，秀才郎" },
      { hakka: "騎馬上南塘",     hakkaRoman: "Ki2 ma2 shong4 nam2 tong2",           mandarin: "騎馬上南塘" },
      { hakka: "南塘水滴滴",     hakkaRoman: "Nam2 tong2 shui2 det5 det5",          mandarin: "南塘水滴滴" },
      { hakka: "阿姆叫做飯食",   hakkaRoman: "A1 me2 gieu4 zo4 fan3 shit8",         mandarin: "媽媽叫吃飯" },
    ],
  },
  {
    id: "s2", title: "天烏烏", tempo: "活潑 ♩=100",
    lines: [
      { hakka: "天烏烏，欲落雨",   hakkaRoman: "Tien1 vu1 vu1, yug4 log4 ri4",           mandarin: "天陰陰，要下雨" },
      { hakka: "阿公拿鋤頭欲耕田", hakkaRoman: "A1 gung1 na2 cu2 teu2 yug4 gang1 tien2", mandarin: "阿公拿鋤頭要耕田" },
      { hakka: "抔乎我，不抔汝",   hakkaRoman: "Pug4 fu2 ngai2, m4 pug4 ngi2",           mandarin: "給我，不給你" },
      { hakka: "哈哈哈，嘻嘻嘻",   hakkaRoman: "Ha1 ha1 ha1, hi1 hi1 hi1",               mandarin: "哈哈哈，嘻嘻嘻" },
    ],
  },
  {
    id: "s3", title: "一二三四五", tempo: "歡快 ♩=110",
    lines: [
      { hakka: "一二三四五", hakkaRoman: "Id4 ngi4 sam1 si4 ng2",   mandarin: "一二三四五" },
      { hakka: "上山打老虎", hakkaRoman: "Shong4 san1 da2 lo2 fu2", mandarin: "上山打老虎" },
      { hakka: "老虎無在家", hakkaRoman: "Lo2 fu2 mo2 cai4 ga1",    mandarin: "老虎不在家" },
      { hakka: "打到小松鼠", hakkaRoman: "Da2 do3 xiau2 sung1 su2", mandarin: "打到小松鼠" },
    ],
  },
];

const COLOR_MAP = {
  amber:  { bg:"bg-amber-50",  border:"border-amber-200",  badge:"bg-amber-100 text-amber-700",   ring:"ring-amber-400",  btn:"bg-amber-500 hover:bg-amber-600",   tag:"text-amber-600" },
  orange: { bg:"bg-orange-50", border:"border-orange-200", badge:"bg-orange-100 text-orange-700", ring:"ring-orange-400", btn:"bg-orange-500 hover:bg-orange-600", tag:"text-orange-600" },
  teal:   { bg:"bg-teal-50",   border:"border-teal-200",   badge:"bg-teal-100 text-teal-700",     ring:"ring-teal-400",   btn:"bg-teal-500 hover:bg-teal-600",     tag:"text-teal-600" },
  blue:   { bg:"bg-blue-50",   border:"border-blue-200",   badge:"bg-blue-100 text-blue-700",     ring:"ring-blue-400",   btn:"bg-blue-500 hover:bg-blue-600",     tag:"text-blue-600" },
  green:  { bg:"bg-green-50",  border:"border-green-200",  badge:"bg-green-100 text-green-700",   ring:"ring-green-400",  btn:"bg-green-500 hover:bg-green-600",   tag:"text-green-600" },
  purple: { bg:"bg-purple-50", border:"border-purple-200", badge:"bg-purple-100 text-purple-700", ring:"ring-purple-400", btn:"bg-purple-500 hover:bg-purple-600", tag:"text-purple-600" },
};

/* ═══════════════════════════════════════════════════════
   BRONCI Token 管理（本機開發用）
   ═══════════════════════════════════════════════════════ */
const tokenCache = { tts: null, ttsExp: 0, asr: null, asrExp: 0 };
// 偵測模式：有 VITE_ 帳號 = 本機開發（走 Vite proxy）；沒有 = Vercel 部署（走 serverless API）
const IS_LOCAL_DEV = !!API_CONFIG.tts.username;

async function bronciLogin(proxyPath, endpoint, username, password) {
  const res = await fetch(`${proxyPath}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, rememberMe: true }),
  });
  if (!res.ok) throw new Error(`登入失敗 (${res.status})`);
  const data = await res.json();
  if (data.code !== 200) throw new Error(data.error || `登入失敗 code:${data.code}`);
  return data.token || data.access_token;
}

async function getTtsToken() {
  if (tokenCache.tts && Date.now() < tokenCache.ttsExp) return tokenCache.tts;
  const token = await bronciLogin(API_CONFIG.tts.proxyPath, "/api/v1/tts/login", API_CONFIG.tts.username, API_CONFIG.tts.password);
  tokenCache.tts = token;
  tokenCache.ttsExp = Date.now() + 25 * 60 * 1000;
  return token;
}

async function getAsrToken() {
  if (tokenCache.asr && Date.now() < tokenCache.asrExp) return tokenCache.asr;
  const token = await bronciLogin(API_CONFIG.asr.proxyPath, "/api/v1/login", API_CONFIG.asr.username, API_CONFIG.asr.password);
  tokenCache.asr = token;
  tokenCache.asrExp = Date.now() + 25 * 60 * 1000;
  return token;
}

/* ═══════════════════════════════════════════════════════
   API 物件 — 自動切換本機 / Vercel 模式
   ═══════════════════════════════════════════════════════ */
const API = {
  async tts(text, lang = "hakka") {
    if (!IS_API_READY) return null;

    if (!IS_LOCAL_DEV) {
      // === Vercel 模式：呼叫 /api/tts serverless function ===
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang }),
      });
      if (!res.ok) throw new Error(`TTS 失敗 (${res.status})`);
      return await res.blob();
    }

    // === 本機模式：走 Vite proxy ===
    const token = await getTtsToken();
    const voice = lang === "hakka" ? API_CONFIG.hakkaVoice : API_CONFIG.mandarinVoice;
    const res = await fetch(`${API_CONFIG.tts.proxyPath}/api/v1/tts/synthesize`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        input: { text, textType: voice.textType },
        voice: { model: "broncitts", languageCode: voice.languageCode, name: voice.name },
        audioConfig: { speakingRate: voice.speakingRate },
        outputConfig: { streamMode: 0 },
      }),
    });
    if (!res.ok) throw new Error(`TTS 失敗 (${res.status})`);
    return await res.blob();
  },

  async asr(audioBlob) {
    if (!IS_ASR_READY) { await sleep(1200); return "（模擬辨識結果）"; }

    let wsUrl, ticket;

    if (!IS_LOCAL_DEV) {
      // === Vercel 模式：透過 serverless function 取得 ticket ===
      const res = await fetch("/api/asr-token", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "ASR token 取得失敗");
      wsUrl = `${data.url}?ticket=${encodeURIComponent(data.ticket)}&type=raw&rate=16000&enableTransient=0&noSpeechTimeout=10&modelName=hakka-bun-1023`;
    } else {
      // === 本機模式：走 Vite proxy ===
      const token = await getAsrToken();
      const infoRes = await fetch(`${API_CONFIG.asr.proxyPath}/api/v1/streaming/transcript/access-info`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const infoData = await infoRes.json();
      ticket = infoData.data[0].ticket;
      const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      wsUrl = `${wsProtocol}//${window.location.host}/asr-ws/ws/v1/transcript?ticket=${encodeURIComponent(ticket)}&type=raw&rate=16000&enableTransient=0&noSpeechTimeout=10&modelName=hakka-bun-1023`;
    }

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      let transcript = "";
      ws.onopen = () => {
        audioBlob.arrayBuffer().then(buf => { ws.send(buf); ws.send("EOS"); });
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.code === 200 && msg.result) msg.result.forEach(r => { if (r.transcript) transcript = r.transcript; });
          if (msg.code === 204) { ws.close(); resolve(transcript); }
        } catch {}
      };
      ws.onerror = () => reject(new Error("ASR WebSocket 連線失敗"));
      ws.onclose = () => resolve(transcript);
      setTimeout(() => { ws.close(); resolve(transcript); }, 15000);
    });
  },

  async score(audioBlob, refText) {
    if (!IS_ASR_READY) {
      await sleep(1400);
      const s = 68 + Math.floor(Math.random() * 25);
      return { score: s, details: { fluency: Math.min(100, s + Math.floor(Math.random()*8)-4), accuracy: Math.min(100, s + Math.floor(Math.random()*6)), completeness: Math.min(100, s + Math.floor(Math.random()*5)-2) },
        feedback: s >= 85 ? "發音盡好，節奏掌握到位！繼續保持！👏" : s >= 70 ? "盡毋賴喔，再注意聲調个高低變化！💪" : "繼續練習，聲調做得再清楚兜！加油！🌟" };
    }
    const transcript = await this.asr(audioBlob);
    const refChars = [...refText.replace(/[，。！？、\s]/g, "")];
    const transChars = [...transcript.replace(/[，。！？、\s]/g, "")];
    let matchCount = 0;
    transChars.forEach((ch, i) => { if (refChars[i] === ch) matchCount++; });
    const accuracy = refChars.length > 0 ? Math.round((matchCount / refChars.length) * 100) : 0;
    const completeness = refChars.length > 0 ? Math.round((Math.min(transChars.length, refChars.length) / refChars.length) * 100) : 0;
    const fluency = Math.min(100, Math.round((accuracy + completeness) / 2 + Math.random() * 10));
    const score = Math.round(accuracy * 0.5 + completeness * 0.3 + fluency * 0.2);
    return { score, transcript, details: { fluency, accuracy, completeness },
      feedback: score >= 85 ? "發音盡好，節奏掌握到位！繼續保持！👏" : score >= 70 ? "盡毋賴喔，再注意聲調个高低變化！💪" : "繼續練習，聲調做得再清楚兜！加油！🌟" };
  },

  async translateToHakka(mandarinText) {
    await sleep(1100);
    const mockMap = {
      "小朋友請坐下": { hakka: "細人仔請坐下", hakkaRoman: "Se4 ngin2 ze2 ciang2 co3 ha4" },
      "大家一起唱歌": { hakka: "大家做伙唱歌", hakkaRoman: "Tai4 ga1 co4 fo2 cong4 go1" },
      "今天天氣很好": { hakka: "今日天氣真好", hakkaRoman: "Gin1 ngit8 tien1 hi4 zin1 ho3" },
      "老師好":       { hakka: "先生好",       hakkaRoman: "Xien1 sang1 ho3" },
      "我要喝水":     { hakka: "涯愛喝水",     hakkaRoman: "Ngai2 oi4 hot5 shui2" },
    };
    return mockMap[mandarinText.trim()] ?? { hakka: `【${mandarinText}】客語翻譯`, hakkaRoman: "（愛接上客語翻譯 API 正取得拼音）" };
  },
};

/* ═══════════════════════════════════════════════════════
   播放客語音訊
   ═══════════════════════════════════════════════════════ */
async function playHakkaAudio(text, lang = "hakka") {
  const blob = await API.tts(text, lang);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  await new Promise((resolve, reject) => {
    audio.onended = () => { URL.revokeObjectURL(url); resolve(); };
    audio.onerror = reject;
    audio.play().catch(reject);
  });
  return true;
}

/* ═══════════════════════════════════════════════════════
   Hooks
   ═══════════════════════════════════════════════════════ */
function useRecorder() {
  const [recording, setRecording] = useState(false);
  const [blob, setBlob] = useState(null);
  const [duration, setDuration] = useState(0);
  const mr = useRef(null); const ch = useRef([]); const timer = useRef(null);

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount:1, sampleRate:16000, echoCancellation:true, noiseSuppression:true } });
      const rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm" });
      mr.current = rec; ch.current = []; setDuration(0);
      rec.ondataavailable = e => e.data.size > 0 && ch.current.push(e.data);
      rec.onstop = () => { setBlob(new Blob(ch.current, { type: rec.mimeType })); stream.getTracks().forEach(t => t.stop()); clearInterval(timer.current); };
      rec.start(); setRecording(true); setBlob(null);
      timer.current = setInterval(() => setDuration(d => d + 1), 1000);
      setTimeout(() => { if (mr.current?.state === "recording") { mr.current.stop(); setRecording(false); clearInterval(timer.current); } }, 30000);
    } catch { alert("請准麥克風个權限 🎙️"); }
  }, []);

  const stop = useCallback(() => { mr.current?.stop(); setRecording(false); clearInterval(timer.current); }, []);
  const reset = useCallback(() => { setBlob(null); setDuration(0); }, []);
  return { recording, blob, duration, start, stop, reset };
}

/* ═══════════════════════════════════════════════════════
   共用元件
   ═══════════════════════════════════════════════════════ */
function ScoreRing({ score, label, size = 76 }) {
  const r = (size/2)*0.74, circ = 2*Math.PI*r, dash = (score/100)*circ;
  const color = score >= 80 ? "#16a34a" : score >= 65 ? "#d97706" : "#dc2626";
  return (
    <div className="flex flex-col items-center gap-0.5">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#e5e7eb" strokeWidth={size*0.1}/>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={size*0.1}
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" transform={`rotate(-90 ${size/2} ${size/2})`}
          style={{transition:"stroke-dasharray 0.9s ease"}}/>
        <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" fontSize={size*0.22} fontWeight="700" fill={color}>{score}</text>
      </svg>
      {label && <span className="text-[10px] text-stone-400">{label}</span>}
    </div>
  );
}

function Spinner({ text = "處理中…" }) {
  return <span className="flex items-center gap-1.5 text-xs text-stone-400"><span className="w-3.5 h-3.5 border-2 border-stone-300 border-t-transparent rounded-full animate-spin inline-block"/>{text}</span>;
}

function RecordIndicator({ duration }) {
  return <span className="inline-flex items-center gap-1.5 text-xs text-red-500 font-mono"><span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"/>{String(Math.floor(duration/60)).padStart(2,"0")}:{String(duration%60).padStart(2,"0")}</span>;
}

function ApiStatus() {
  if (IS_API_READY) return <div className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-xs text-green-700"><p className="font-bold">✅ BRONCI 客語 API 已連接</p><p>伺服器：140.113.30.204（陽明交大）{IS_LOCAL_DEV ? ` · 帳號：${API_CONFIG.tts.username}` : " · Vercel 雲端模式"}</p><p>語者：客語四縣腔女聲（{API_CONFIG.hakkaVoice.name}）· ASR 模型：hakka-bun-1023</p></div>;
  return (
    <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-700 space-y-1">
      <p className="font-bold">⚠️ BRONCI 客語 API 還無設定</p>
      <p>請複製 <code className="bg-amber-100 px-1 rounded">.env.example</code> 做 <code className="bg-amber-100 px-1 rounded">.env</code>，填入你个 BRONCI 帳號資料，重新 <code className="bg-amber-100 px-1 rounded">npm run dev</code> 就好。</p>
    </div>
  );
}

/** 聽客語發音鈕仔 */
function HakkaPlayBtn({ text, roman, lang = "hakka", small = false }) {
  const [state, setState] = useState("idle");
  const handlePlay = async () => {
    if (!IS_API_READY) { setState("showRoman"); setTimeout(() => setState("idle"), 3000); return; }
    setState("loading");
    try { await playHakkaAudio(text, lang); } catch (e) { console.error(e); }
    finally { setState("idle"); }
  };
  return (
    <div className="inline-flex flex-col items-start gap-0.5">
      <button onClick={handlePlay} aria-label="放客語語音"
        className={`flex items-center gap-1 rounded-full active:scale-95 transition-all
          ${small ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm"}
          ${state === "loading" ? "bg-teal-100 text-teal-600 animate-pulse" : "bg-stone-100 hover:bg-stone-200 text-stone-600"}`}>
        {state === "loading" ? "⏳" : "🔊"} <span>{lang === "hakka" ? "聽客語" : "聽華語"}</span>
      </button>
      {state === "showRoman" && <span className="text-xs font-mono text-teal-600 bg-teal-50 px-2 py-1 rounded-lg animate-fade-in">🗣️ {roman}</span>}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   跈講練習模組
   ═══════════════════════════════════════════════════════ */
function PracticeMode({ phrase, color }) {
  const c = COLOR_MAP[color] ?? COLOR_MAP.teal;
  const recorder = useRecorder();
  const [step, setStep] = useState("listen");
  const [playing, setPlaying] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleListen = async () => { setPlaying(true); if(IS_API_READY) try { await playHakkaAudio(phrase.hakka,"hakka"); } catch{} setPlaying(false); setStep("record"); };
  const handleRecord = () => { if(recorder.recording){recorder.stop();setStep("result")} else{recorder.start();setResult(null);} };
  const handleScore = async () => { if(!recorder.blob)return; setLoading(true); try{setResult(await API.score(recorder.blob,phrase.hakka))}catch(e){alert(e.message)} finally{setLoading(false)} };
  const handleRetry = () => { setStep("listen"); setResult(null); recorder.reset(); };
  const stars = result ? (result.score>=85?3:result.score>=70?2:1) : 0;

  return (
    <div className={`rounded-2xl border ${c.border} ${c.bg} p-5 space-y-4`}>
      <div className="flex items-center gap-2"><span className="text-lg">🎯</span><span className="text-sm font-bold text-stone-700">跈講練習</span><span className={`text-[10px] px-2 py-0.5 rounded-full ${c.badge}`}>{phrase.note}</span></div>
      <div className="flex items-center gap-2 text-xs text-stone-400">
        <span className={step==="listen"?"text-stone-700 font-bold":""}>① 先聽</span><span>→</span>
        <span className={step==="record"?"text-stone-700 font-bold":""}>② 跈講</span><span>→</span>
        <span className={step==="result"?"text-stone-700 font-bold":""}>③ 評分</span>
      </div>
      <div className="text-center py-2">
        <p className="text-3xl font-bold text-stone-800">{phrase.hakka}</p>
        <p className={`text-sm font-mono mt-1 ${c.tag}`}>{phrase.hakkaRoman}</p>
        <p className="text-sm text-stone-400 mt-0.5">{phrase.mandarin}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button onClick={handleListen} disabled={playing} className={`px-5 py-2.5 rounded-full text-sm font-medium transition-all active:scale-95 ${playing?"bg-stone-200 text-stone-500":`${c.btn} text-white`}`}>
          {playing ? "⏳ 放等…" : IS_API_READY ? "🔊 聽客語發音" : "👁 看拼音，開始練習"}
        </button>
        {step!=="listen" && <button onClick={handleRecord} className={`px-5 py-2.5 rounded-full text-sm font-medium transition-all active:scale-95 ${recorder.recording?"bg-red-500 text-white animate-pulse":"bg-rose-500 text-white hover:bg-rose-600"}`}>{recorder.recording?"⏹ 停":"🎙 跈講"}</button>}
      </div>
      {recorder.recording && <div className="flex justify-center"><RecordIndicator duration={recorder.duration}/></div>}
      {step==="result" && recorder.blob && (
        <div className="space-y-3">
          <audio src={URL.createObjectURL(recorder.blob)} controls className="h-9 w-full"/>
          <div className="flex gap-2 justify-center">
            <button onClick={handleScore} disabled={loading} className="px-5 py-2.5 rounded-full bg-stone-800 text-white text-sm font-medium hover:bg-stone-700 active:scale-95 transition-all disabled:opacity-40">{loading?"評分中…":"✨ 送出評分"}</button>
            <button onClick={handleRetry} className="px-5 py-2.5 rounded-full bg-white border border-stone-200 text-stone-600 text-sm hover:bg-stone-50 active:scale-95 transition-all">🔄 再來一擺</button>
          </div>
        </div>
      )}
      {loading && <div className="flex justify-center"><Spinner text="AI 評分中…"/></div>}
      {result && (
        <div className="rounded-xl bg-white border border-stone-200 p-4 space-y-3 animate-fade-in">
          <div className="text-center text-2xl">{"⭐".repeat(stars)}{"☆".repeat(3-stars)}</div>
          <div className="flex items-center justify-center gap-4 flex-wrap">
            <ScoreRing score={result.score} label="總分"/>
            <div className="flex gap-2"><ScoreRing score={result.details.fluency} label="流利" size={54}/><ScoreRing score={result.details.accuracy} label="準確" size={54}/><ScoreRing score={result.details.completeness} label="完整" size={54}/></div>
          </div>
          {result.transcript && <p className="text-xs text-center text-stone-400">辨識結果：{result.transcript}</p>}
          <p className="text-sm text-center text-stone-700 font-medium">💬 {result.feedback}</p>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   列表模式
   ═══════════════════════════════════════════════════════ */
function ListView({ phrases, color }) {
  const c = COLOR_MAP[color]; const [expandedId, setExpandedId] = useState(null);
  return (
    <div className="space-y-2">{phrases.map(p => (
      <div key={p.id} className={`rounded-xl border ${c.border} bg-white overflow-hidden transition-all`}>
        <div className="px-4 py-3 flex items-center gap-3">
          <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setExpandedId(expandedId===p.id?null:p.id)}>
            <div className="flex items-baseline gap-2 flex-wrap"><span className="text-lg font-bold text-stone-800">{p.hakka}</span><span className={`text-xs font-mono ${c.tag}`}>{p.hakkaRoman}</span></div>
            <p className="text-sm text-stone-500 truncate">{p.mandarin}</p>
          </div>
          <span className={`text-[10px] px-2 py-0.5 rounded-full ${c.badge} hidden sm:block`}>{p.note}</span>
          <div className="flex gap-1.5 flex-shrink-0">
            <HakkaPlayBtn text={p.hakka} roman={p.hakkaRoman} lang="hakka" small/>
            <button onClick={() => setExpandedId(expandedId===p.id?null:p.id)} className="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-500 text-xs active:scale-95 transition-all">🎙</button>
          </div>
        </div>
        {expandedId===p.id && <div className="animate-fade-in border-t border-stone-100"><PracticeMode phrase={p} color={color}/></div>}
      </div>
    ))}</div>
  );
}

/* ═══════════════════════════════════════════════════════
   詞牌模式
   ═══════════════════════════════════════════════════════ */
function CardView({ phrases, color }) {
  const [idx, setIdx] = useState(0); const [showPractice, setShowPractice] = useState(false);
  const p = phrases[idx]; const c = COLOR_MAP[color];
  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border ${c.border} ${c.bg} p-6 flex flex-col items-center gap-3 min-h-48 justify-center`}>
        <span className={`text-xs font-semibold uppercase tracking-widest ${c.tag}`}>{p.note}</span>
        <p className="text-4xl font-bold text-stone-800 tracking-wide">{p.hakka}</p>
        <p className={`text-sm font-mono ${c.tag}`}>{p.hakkaRoman}</p>
        <p className="text-lg text-stone-500">{p.mandarin}</p>
        <div className="flex gap-2 mt-2 flex-wrap justify-center">
          <HakkaPlayBtn text={p.hakka} roman={p.hakkaRoman} lang="hakka"/>
          <HakkaPlayBtn text={p.mandarin} roman={p.mandarin} lang="mandarin" small/>
          <button onClick={() => setShowPractice(!showPractice)} className={`flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm active:scale-95 transition-all ${showPractice?"bg-rose-100 text-rose-600":"bg-rose-50 text-rose-500 hover:bg-rose-100"}`}>🎙 <span>跈講</span></button>
        </div>
      </div>
      {showPractice && <PracticeMode phrase={p} color={color}/>}
      <div className="flex items-center justify-between">
        <button onClick={() => {setIdx(i=>Math.max(0,i-1));setShowPractice(false);}} disabled={idx===0} className="px-4 py-2 rounded-xl bg-white border border-stone-200 text-stone-600 disabled:opacity-30 hover:bg-stone-50 text-sm active:scale-95 transition-all">← 前一張</button>
        <span className="text-xs text-stone-400">{idx+1} / {phrases.length}</span>
        <button onClick={() => {setIdx(i=>Math.min(phrases.length-1,i+1));setShowPractice(false);}} disabled={idx===phrases.length-1} className="px-4 py-2 rounded-xl bg-white border border-stone-200 text-stone-600 disabled:opacity-30 hover:bg-stone-50 text-sm active:scale-95 transition-all">後一張 →</button>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   對話模式
   ═══════════════════════════════════════════════════════ */
function DialogueView({ phrases, color }) {
  const c = COLOR_MAP[color];
  return (
    <div className="space-y-3">
      <div className={`text-xs rounded-lg px-3 py-2 ${c.badge}`}>💡 情境對話模式：左邊先生示範，右邊細人仔回應（揤 🔊 聽客語發音）</div>
      {phrases.map((p, i) => {
        const isTeacher = i%2===0;
        return (
          <div key={p.id} className={`flex gap-2 ${isTeacher?"":"flex-row-reverse"}`}>
            <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-sm ${isTeacher?"bg-amber-100":c.bg}`}>{isTeacher?"👩‍🏫":"👦"}</div>
            <div className={`max-w-[75%] rounded-2xl px-4 py-2.5 space-y-0.5 ${isTeacher?"bg-white border border-stone-200":`${c.bg} border ${c.border}`}`}>
              <p className="text-base font-semibold text-stone-800">{p.hakka}</p>
              <p className={`text-xs font-mono ${c.tag}`}>{p.hakkaRoman}</p>
              <p className="text-xs text-stone-400">{p.mandarin}</p>
              <HakkaPlayBtn text={p.hakka} roman={p.hakkaRoman} lang="hakka" small/>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   翻譯工作區
   ═══════════════════════════════════════════════════════ */
function TranslationPanel({ color }) {
  const c = COLOR_MAP[color] ?? COLOR_MAP.teal;
  const [inputText, setInputText] = useState(""); const [sentResult, setSentResult] = useState(null); const [sentLoading, setSentLoading] = useState(false);
  const EXAMPLES = ["小朋友請坐下","大家一起唱歌","今天天氣很好","老師好","我要喝水"];
  const handleTranslate = async () => { if(!inputText.trim())return; setSentLoading(true); setSentResult(null); try{setSentResult(await API.translateToHakka(inputText))}catch(e){alert(e.message)} finally{setSentLoading(false)} };

  return (
    <div className="mt-6 border-t border-stone-100 pt-5 space-y-4">
      <p className="text-xs font-semibold text-stone-400 uppercase tracking-widest flex items-center gap-2"><span className="flex-1 h-px bg-stone-100"/>翻 譯 工 作 區<span className="flex-1 h-px bg-stone-100"/></p>
      <div className="flex items-baseline gap-2"><span className="text-sm font-semibold text-stone-700">✍️ 輸入華語句仔</span><span className="text-xs text-stone-400">→ 客語文字 · 拼音 · 發音</span></div>
      <div className="flex flex-wrap gap-1.5">{EXAMPLES.map(ex => <button key={ex} onClick={() => setInputText(ex)} className="px-2.5 py-1 rounded-full bg-stone-100 text-stone-500 text-xs hover:bg-stone-200 transition-all">{ex}</button>)}</div>
      <div className="flex gap-2">
        <input value={inputText} onChange={e=>setInputText(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleTranslate()} placeholder="例：細人仔請坐下" className={`flex-1 rounded-xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-sm text-stone-800 focus:outline-none focus:ring-2 ${c.ring} focus:border-transparent`}/>
        <button onClick={handleTranslate} disabled={!inputText.trim()||sentLoading} className={`flex-shrink-0 px-4 py-2.5 rounded-xl text-white text-sm font-medium transition-all active:scale-95 disabled:opacity-40 ${c.btn}`}>翻譯</button>
      </div>
      {sentLoading && <Spinner text="翻譯中…"/>}
      {sentResult && (
        <div className={`rounded-2xl border ${c.border} ${c.bg} p-4 space-y-3 animate-fade-in`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><p className={`text-[10px] font-bold uppercase tracking-widest ${c.tag}`}>客語</p><p className="text-xl font-bold text-stone-800">{sentResult.hakka}</p></div>
            <div><p className={`text-[10px] font-bold uppercase tracking-widest ${c.tag}`}>拼音</p><p className="text-sm font-mono text-stone-600">{sentResult.hakkaRoman}</p></div>
          </div>
          <HakkaPlayBtn text={sentResult.hakka} roman={sentResult.hakkaRoman} lang="hakka"/>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   用語模組
   ═══════════════════════════════════════════════════════ */
function PhraseModule({ corpusKey }) {
  const cat = CORPUS[corpusKey]; const [mode, setMode] = useState("list");
  const MODES = [{id:"list",icon:"☰",label:"列表"},{id:"card",icon:"🃏",label:"詞牌"},{id:"dialogue",icon:"💬",label:"對話"}];
  return (
    <div className="space-y-4">
      <ApiStatus/>
      <div className="flex items-center justify-between">
        <span className="text-xs text-stone-400">{cat.phrases.length} 條用語</span>
        <div className="flex rounded-xl bg-stone-100 p-1 gap-0.5">{MODES.map(m => <button key={m.id} onClick={()=>setMode(m.id)} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${mode===m.id?"bg-white shadow-sm text-stone-800":"text-stone-400 hover:text-stone-600"}`}>{m.icon} {m.label}</button>)}</div>
      </div>
      {mode==="card"&&<CardView phrases={cat.phrases} color={cat.color}/>}
      {mode==="list"&&<ListView phrases={cat.phrases} color={cat.color}/>}
      {mode==="dialogue"&&<DialogueView phrases={cat.phrases} color={cat.color}/>}
      <TranslationPanel color={cat.color}/>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   歌曲模組
   ═══════════════════════════════════════════════════════ */
function SongModule() {
  const [songId, setSongId] = useState("s1"); const [recMode, setRecMode] = useState(null); const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false); const [ttsPlaying, setTtsPlaying] = useState(false); const [playingLine, setPlayLine] = useState(null);
  const recorder = useRecorder(); const song = SONGS.find(s => s.id === songId);

  const handleTTS = async () => { if(!IS_API_READY)return; setTtsPlaying(true); try{for(const line of song.lines) await playHakkaAudio(line.hakka,"hakka")}catch{} finally{setTtsPlaying(false)} };
  const handlePlayLine = async (line, idx) => { if(!IS_API_READY)return; setPlayLine(idx); try{await playHakkaAudio(line.hakka,"hakka")}finally{setPlayLine(null)} };
  const handleRecord = () => { if(recMode==="recording"){recorder.stop();setRecMode("done")} else{recorder.start();setRecMode("recording");setResult(null)} };
  const handleScore = async () => { if(!recorder.blob)return; setLoading(true);setResult(null); try{setResult(await API.score(recorder.blob,song.lines.map(l=>l.hakka).join("，")))}catch(e){alert(e.message)} finally{setLoading(false)} };

  return (
    <div className="space-y-5">
      <ApiStatus/>
      <div className="grid grid-cols-3 gap-2">{SONGS.map(s => <button key={s.id} onClick={()=>{setSongId(s.id);setResult(null);setRecMode(null);recorder.reset()}} className={`rounded-xl border px-3 py-2.5 text-sm font-medium text-center transition-all ${songId===s.id?"border-teal-400 bg-teal-50 text-teal-800 shadow-sm":"border-stone-200 bg-white text-stone-500 hover:border-teal-200"}`}>🎵 {s.title}</button>)}</div>
      <div className="rounded-2xl border border-stone-200 bg-white overflow-hidden shadow-sm">
        <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100 bg-stone-50"><span className="font-semibold text-stone-700">{song.title}</span><span className="text-xs text-stone-400 font-mono">{song.tempo}</span></div>
        <div className="p-4 space-y-3">{song.lines.map((line,idx) => (
          <div key={idx} className={`grid grid-cols-1 sm:grid-cols-2 gap-1 pb-3 border-b border-stone-50 last:border-0 ${playingLine===idx?"bg-teal-50 -mx-4 px-4 rounded-lg":""} transition-colors`}>
            <div>
              <div className="flex items-center gap-2"><p className="text-base font-semibold text-stone-800">{line.hakka}</p>
                <button onClick={()=>handlePlayLine(line,idx)} disabled={!IS_API_READY} className={`text-xs transition-colors ${IS_API_READY?(playingLine===idx?"text-teal-600":"text-stone-400 hover:text-teal-600"):"text-stone-300 cursor-not-allowed"}`}>{playingLine===idx?"▶▶":"🔊"}</button>
              </div><p className="text-xs font-mono text-teal-600">{line.hakkaRoman}</p>
            </div><p className="text-sm text-stone-400 sm:text-right self-center">{line.mandarin}</p>
          </div>
        ))}</div>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <button onClick={handleTTS} disabled={ttsPlaying||!IS_API_READY} className="flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-teal-500 text-white text-sm font-medium hover:bg-teal-600 active:scale-95 transition-all disabled:opacity-60">{ttsPlaying?"⏳ 放等…":"🔊 全部朗讀"}</button>
        <button onClick={handleRecord} className={`flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-medium active:scale-95 transition-all ${recMode==="recording"?"bg-red-500 text-white animate-pulse":"bg-amber-500 text-white hover:bg-amber-600"}`}>{recMode==="recording"?"⏹ 停跈唱":"🎙 開始跈唱"}</button>
        {recMode==="recording"&&<RecordIndicator duration={recorder.duration}/>}
        {recMode==="done"&&recorder.blob&&<button onClick={handleScore} disabled={loading} className="flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-stone-800 text-white text-sm font-medium hover:bg-stone-700 active:scale-95 transition-all disabled:opacity-40">{loading?"⏳ 評分中…":"✨ 送出評分"}</button>}
      </div>
      {loading&&<Spinner text="AI 評分中…"/>}
      {recMode==="done"&&recorder.blob&&<audio src={URL.createObjectURL(recorder.blob)} controls className="h-9 w-full"/>}
      {result&&(
        <div className="rounded-2xl bg-teal-50 border border-teal-100 p-5 space-y-4 animate-fade-in">
          <div className="text-center text-2xl mb-2">{"⭐".repeat(result.score>=85?3:result.score>=70?2:1)}{"☆".repeat(3-(result.score>=85?3:result.score>=70?2:1))}</div>
          <div className="flex items-center gap-4 flex-wrap justify-center"><ScoreRing score={result.score} label="總分"/><div className="flex gap-3"><ScoreRing score={result.details.fluency} label="流利" size={58}/><ScoreRing score={result.details.accuracy} label="準確" size={58}/><ScoreRing score={result.details.completeness} label="完整" size={58}/></div></div>
          {result.transcript&&<p className="text-xs text-center text-stone-400">辨識結果：{result.transcript}</p>}
          <p className="text-sm text-teal-800 font-medium text-center">💬 {result.feedback}</p>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   主應用
   ═══════════════════════════════════════════════════════ */
const NAV = [
  {id:"daily",label:"日常",icon:"☀️"},{id:"meal",label:"食事",icon:"🍱"},{id:"classroom",label:"班級",icon:"🏫"},
  {id:"instruction",label:"教學",icon:"📢"},{id:"outdoor",label:"外背",icon:"🌿"},{id:"theme",label:"主題",icon:"🎨"},
  {id:"song",label:"歌曲",icon:"🎵"},
];

export default function App() {
  const [tab, setTab] = useState("daily");
  const currentNav = NAV.find(n=>n.id===tab);
  const currentCat = tab!=="song" ? CORPUS[tab] : null;

  return (
    <div className="flex flex-col md:flex-row min-h-screen">
      {/* 桌機側欄 */}
      <aside className="hidden md:flex flex-col w-56 bg-white border-r border-stone-100 min-h-screen sticky top-0">
        <div className="px-5 py-6 border-b border-stone-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-600 flex items-center justify-center text-white font-bold text-lg shadow-md">客</div>
            <div><p className="font-bold text-stone-800 text-base leading-tight">客語學習</p><p className="text-[10px] text-stone-400 leading-tight">HakkaLearn · 四縣腔</p></div>
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">{NAV.map(n => {
          const cat = n.id!=="song"?CORPUS[n.id]:null; const active = tab===n.id;
          return <button key={n.id} onClick={()=>setTab(n.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-left transition-all ${active?"bg-teal-50 text-teal-700 shadow-sm":"text-stone-500 hover:bg-stone-50 hover:text-stone-700"}`}><span className="text-base">{n.icon}</span><span>{cat?cat.label:"歌曲韻文"}</span></button>;
        })}</nav>
        <div className="px-5 py-4 border-t border-stone-100"><div className="text-[10px] text-stone-300 space-y-0.5"><p>BRONCI 客語 API</p><p className={IS_API_READY?"text-green-500":"text-amber-500"}>{IS_API_READY?"● 已連接 · 客語四縣腔":"● 未設定 · 請編輯 .env"}</p></div></div>
      </aside>

      {/* 主內容 */}
      <div className="flex-1 flex flex-col">
        <header className="md:hidden bg-white border-b border-stone-100 sticky top-0 z-10">
          <div className="px-4 py-3.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center text-white font-bold shadow">客</div>
            <span className="font-bold text-stone-800">客語學習 HakkaLearn</span>
            <span className={`ml-auto text-[10px] px-2 py-0.5 rounded-full ${IS_API_READY?"bg-green-100 text-green-600":"bg-amber-100 text-amber-600"}`}>{IS_API_READY?"✓ 已連接":"⚠ 未設定"}</span>
          </div>
          <div className="flex overflow-x-auto border-t border-stone-100 bg-white scrollbar-hide">{NAV.map(n => <button key={n.id} onClick={()=>setTab(n.id)} className={`flex-shrink-0 flex flex-col items-center px-3.5 py-2.5 gap-0.5 border-b-2 transition-all ${tab===n.id?"border-teal-500 text-teal-600":"border-transparent text-stone-400"}`}><span className="text-lg">{n.icon}</span><span className="text-[10px]">{n.label}</span></button>)}</div>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-2xl w-full mx-auto">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-stone-800 flex items-center gap-2"><span>{currentNav?.icon}</span><span>{currentCat?currentCat.label:"歌曲韻文"}</span></h2>
            <p className="text-xs text-stone-400 mt-0.5">{currentCat?"客語 · 華語對照 · 揤 🔊 聽客語發音 · 🎙 開始跈講練習":"聽唱客語歌謠 · 跈唱錄音 · AI 發音評分"}</p>
          </div>
          <div key={tab} className="animate-fade-in">{tab==="song"?<SongModule/>:<PhraseModule corpusKey={tab}/>}</div>
        </main>
      </div>
    </div>
  );
}
