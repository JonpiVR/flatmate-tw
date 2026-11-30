// DRAFT texts – must be reviewed by a lawyer before public launch (see project plan §5).
type Doc = { title: string; updated: string; draft: string; sections: { h: string; p: string[] }[] };

export const privacy: Record<"en" | "zh-TW", Doc> = {
  en: {
    title: "Privacy Policy",
    updated: "Draft – November 2026",
    draft: "This is a draft for the closed beta and has not yet been reviewed by a lawyer.",
    sections: [
      { h: "Who we are", p: ["Flatmate is a university project that connects people who share apartments in Taiwan. We are not a real-estate broker."] },
      { h: "What we collect", p: [
        "Account data: email address or LINE user ID, display name, profile photo.",
        "Profile data you choose to add: age range, occupation/school, languages, lifestyle answers, bio.",
        "Listings: room details, photos, and – optionally – the address. The exact address is never shown publicly; we only use it to place an approximate area on the map.",
        "Messages you send in the in-app chat, and reports you submit.",
        "Technical data: a session cookie to keep you logged in. We do not use advertising trackers.",
      ] },
      { h: "Why we use it", p: ["To run the service: show listings and profiles, calculate compatibility, deliver messages and notifications, keep the platform safe (moderation, fraud prevention)."] },
      { h: "Who can see what", p: ["Listings and public profiles are visible to everyone. Messages are only visible to the people in the conversation and – if a message is reported – to moderators."] },
      { h: "AI recommendations", p: ["If you use “AI picks”, your lifestyle answers, your wishes and the details of up to 8 matching listings (including the lifestyle answers of the people living there) are sent to the AI service of Chang Gung University (CGU) to write the recommendation. Names, email addresses, LINE IDs, exact addresses and gender are never sent. The ranking itself is calculated by Flatmate from the profile answers; the AI only explains and picks among the best matches. Results are stored for 24 hours."] },
      { h: "Service providers", p: ["We host on our own server. Emails are sent through an email provider; map tiles are loaded from OpenStreetMap; LINE Login is provided by LY Corporation."] },
      { h: "Your rights (Personal Data Protection Act)", p: ["You can view and correct your data at any time, download all of it as a file (Settings → Download my data) and delete your account (Settings → Delete account). Deleting your account removes your profile, listings, photos and messages."] },
      { h: "Retention", p: ["We keep your data while your account exists. Login links expire after 30 minutes. Reports are kept as long as needed for moderation."] },
      { h: "Contact", p: ["Questions about your data: use the contact information on the project's GitHub page or report via the app."] },
    ],
  },
  "zh-TW": {
    title: "隱私權政策",
    updated: "草稿 – 2026 年 11 月",
    draft: "本文件為封閉測試用草稿，尚未經律師審閱。",
    sections: [
      { h: "我們是誰", p: ["Flatmate 是一個大學專題，協助在台灣合租的人互相認識。我們不是房仲業者。"] },
      { h: "我們收集哪些資料", p: [
        "帳號資料：email 或 LINE 使用者 ID、顯示名稱、大頭貼。",
        "你自願填寫的個人檔案：年齡區間、職業／學校、語言、生活習慣、自我介紹。",
        "刊登資料：房間資訊、照片，以及（選填）地址。確切地址不會公開，只用來在地圖上顯示大約範圍。",
        "你在站內聊天傳送的訊息與你提出的檢舉。",
        "技術資料：用來保持登入狀態的 session cookie。我們不使用廣告追蹤。",
      ] },
      { h: "使用目的", p: ["提供服務：顯示刊登與個人檔案、計算契合度、傳送訊息與通知、維護平台安全（審核、防詐騙）。"] },
      { h: "誰看得到", p: ["刊登與公開個人檔案所有人都看得到。訊息只有對話雙方看得到；若訊息被檢舉，審核人員也會看到。"] },
      { h: "AI 推薦", p: ["使用「AI 推薦」時，你的生活習慣、需求說明，以及最多 8 則符合條件的刊登資料（包含住戶的生活習慣）會傳送給長庚大學（CGU）的 AI 服務以產生推薦。姓名、email、LINE ID、確切地址與性別不會傳送。排序由 Flatmate 依個人檔案計算，AI 只負責說明並從最適合的房間中挑選。結果保存 24 小時。"] },
      { h: "服務供應商", p: ["網站架設在我們自己的伺服器。Email 透過寄信服務寄送；地圖圖磚來自 OpenStreetMap；LINE 登入由 LY Corporation 提供。"] },
      { h: "你的權利（個人資料保護法）", p: ["你可以隨時查閱、更正自己的資料，下載全部資料（設定 → 下載我的資料），以及刪除帳號（設定 → 刪除帳號）。刪除帳號會移除你的個人檔案、刊登、照片與訊息。"] },
      { h: "保存期間", p: ["帳號存在期間我們會保存你的資料。登入連結 30 分鐘後失效。檢舉紀錄依審核需要保存。"] },
      { h: "聯絡", p: ["若對個人資料有疑問，請透過專案 GitHub 頁面上的聯絡方式或站內檢舉功能與我們聯繫。"] },
    ],
  },
};

export const terms: Record<"en" | "zh-TW", Doc> = {
  en: {
    title: "Terms of Use",
    updated: "Draft – November 2026",
    draft: "This is a draft for the closed beta and has not yet been reviewed by a lawyer.",
    sections: [
      { h: "What we do – and don't", p: ["Flatmate only helps people find each other. We are not a broker, landlord or party to any rental contract, and we do not handle payments or deposits."] },
      { h: "Your responsibility", p: [
        "Only post rooms you are allowed to rent out. Many residential leases in Taiwan do not allow subletting without the landlord's consent – state the contract type honestly.",
        "Information about household registration (入籍), tax declaration (報稅) and rent subsidy (租金補貼) must be correct.",
        "Check the room, the contract and the landlord before paying anything.",
      ] },
      { h: "Not allowed", p: ["Fake or misleading listings, scams, harassment, spam, and discrimination beyond reasonable household preferences (e.g. a female-only household is fine; excluding people because of nationality or ethnicity is not)."] },
      { h: "Moderation", p: ["We may remove content and suspend accounts that break these rules. Use the report button if something looks wrong."] },
      { h: "Liability", p: ["We do our best to keep the platform safe, but we cannot verify every listing or user. Agreements you make with other users are between you and them."] },
    ],
  },
  "zh-TW": {
    title: "使用條款",
    updated: "草稿 – 2026 年 11 月",
    draft: "本文件為封閉測試用草稿，尚未經律師審閱。",
    sections: [
      { h: "我們的角色", p: ["Flatmate 只協助使用者互相聯繫。我們不是房仲、房東，也不是任何租賃契約的當事人，不經手租金或押金。"] },
      { h: "你的責任", p: [
        "只刊登你有權出租的房間。台灣許多住宅租約未經房東同意不得轉租——請誠實標示契約類型。",
        "可入籍、可報稅、可申請租金補貼等資訊必須正確。",
        "付款前請先看房、看合約、確認房東身分。",
      ] },
      { h: "禁止事項", p: ["假刊登或誤導性刊登、詐騙、騷擾、廣告濫發，以及超出合理居住偏好的歧視（例如「限女生」可以；因國籍或族群排除他人則不行）。"] },
      { h: "審核", p: ["違反規定的內容可能被移除，帳號可能被停用。看到可疑內容請使用檢舉按鈕。"] },
      { h: "責任限制", p: ["我們盡力維護平台安全，但無法查證每一則刊登或每位使用者。你與其他使用者之間的約定由雙方自行負責。"] },
    ],
  },
};
