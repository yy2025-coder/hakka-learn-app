// Vercel Serverless Function: 客語 ASR 取得串流連線資訊
// 前端拿到 ticket 後直接連 WebSocket

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ASR_BASE = 'https://140.113.30.204:8451';
  const username = process.env.ASR_USERNAME;
  const password = process.env.ASR_PASSWORD;

  if (!username || !password) {
    return res.status(500).json({ error: 'ASR credentials not configured' });
  }

  try {
    // Step 1: Login
    const loginRes = await fetch(`${ASR_BASE}/api/v1/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, rememberMe: true }),
    });
    const loginData = await loginRes.json();
    if (loginData.code !== 200) {
      return res.status(401).json({ error: 'ASR login failed', detail: loginData.error });
    }
    const token = loginData.token || loginData.access_token;

    // Step 2: Get streaming access info
    const infoRes = await fetch(`${ASR_BASE}/api/v1/streaming/transcript/access-info`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const infoData = await infoRes.json();

    if (infoData.code !== 200 || !infoData.data?.[0]) {
      return res.status(500).json({ error: 'Failed to get ASR access info', detail: infoData });
    }

    // Return WebSocket URL and ticket
    return res.status(200).json({
      url: infoData.data[0].url,
      ticket: infoData.data[0].ticket,
    });

  } catch (err) {
    console.error('ASR error:', err);
    return res.status(500).json({ error: err.message });
  }
}
