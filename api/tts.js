// Vercel Serverless Function: 客語 TTS 語音合成
// 帳密安全保存在 Vercel 環境變數，不會暴露給前端

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const TTS_BASE = 'https://140.113.30.204:8461';
  const username = process.env.TTS_USERNAME;
  const password = process.env.TTS_PASSWORD;

  if (!username || !password) {
    return res.status(500).json({ error: 'TTS credentials not configured' });
  }

  try {
    const { text, lang } = req.body;
    if (!text) return res.status(400).json({ error: 'Missing text' });

    // Step 1: Login
    const loginRes = await fetch(`${TTS_BASE}/api/v1/tts/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, rememberMe: true }),
    });
    const loginData = await loginRes.json();
    if (loginData.code !== 200) {
      return res.status(401).json({ error: 'TTS login failed', detail: loginData.error });
    }
    const token = loginData.token || loginData.access_token;

    // Step 2: Synthesize
    const isHakka = lang === 'hakka';
    const synthRes = await fetch(`${TTS_BASE}/api/v1/tts/synthesize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: {
          text,
          textType: isHakka ? 'characters' : 'common',
        },
        voice: {
          model: 'broncitts',
          languageCode: isHakka ? 'hak-xi-TW' : 'cmn-TW',
          name: isHakka ? 'hak-xi-TW-vs2-F01' : 'cmn-TW-vs2-F01',
        },
        audioConfig: { speakingRate: isHakka ? 0.85 : 1.0 },
        outputConfig: { streamMode: 0 },
      }),
    });

    if (!synthRes.ok) {
      const errText = await synthRes.text();
      return res.status(synthRes.status).json({ error: 'TTS synthesize failed', detail: errText });
    }

    // Return WAV audio
    const audioBuffer = await synthRes.arrayBuffer();
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(Buffer.from(audioBuffer));

  } catch (err) {
    console.error('TTS error:', err);
    return res.status(500).json({ error: err.message });
  }
}
