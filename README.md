# 🏔️ 客語學習平台 HakkaLearn

串接 BRONCI 客語四縣腔 TTS / ASR API 的幼教客語學習應用。

## 🚀 本機開發

```bash
npm install
copy .env.example .env     # Windows
# cp .env.example .env     # Mac/Linux
notepad .env               # 填入你的 BRONCI 帳密
npm run dev
```

瀏覽器會自動打開 `http://localhost:3000`

## ☁️ 部署到 Vercel（分享給朋友）

### 步驟 1：上傳到 GitHub
1. 到 [github.com](https://github.com) 建立新的 repository
2. 把這個資料夾的檔案推上去（不要推 .env！）

### 步驟 2：連接 Vercel
1. 到 [vercel.com](https://vercel.com) 用 GitHub 帳號登入
2. 點「Add New Project」→ 選你剛建的 repo
3. 在「Environment Variables」設定以下變數：

| 名稱 | 值 | 說明 |
|------|----|----|
| `TTS_USERNAME` | 你的 TTS 帳號 | Serverless 專用 |
| `TTS_PASSWORD` | 你的 TTS 密碼 | Serverless 專用 |
| `ASR_USERNAME` | 你的 ASR 帳號 | Serverless 專用 |
| `ASR_PASSWORD` | 你的 ASR 密碼 | Serverless 專用 |
| `VITE_DEPLOY_MODE` | `vercel` | 告知前端用雲端模式 |

4. 點「Deploy」！

部署完成後你會得到一個像 `https://hakka-learn.vercel.app` 的網址，分享給朋友就能用了！

## 🔒 安全
- 本機開發：帳密存在 `.env`（已被 `.gitignore` 排除）
- Vercel 部署：帳密存在 Vercel 環境變數（只有 serverless function 能讀取，前端看不到）

## 🛠 技術
- React 18 + Vite 6 + Tailwind CSS 3
- BRONCI TTS：`broncitts` 模型，客語四縣腔女聲 `hak-xi-TW-vs2-F01`
- BRONCI ASR：`hakka-bun-1023` 客語漢字通用模型
- Vercel Serverless Functions 做 API Proxy
