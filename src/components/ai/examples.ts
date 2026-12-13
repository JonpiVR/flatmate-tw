// Invented example texts for the demo (no real people or listings).

const SCAM_ZH = `【超便宜】大安區 近台大 全新套房分租 每月只要 NT$6,500!!
房東人在國外工作,目前無法看房,確認後會把鑰匙寄給你。
很多人在問,先搶先贏!今天內先匯訂金 NT$10,000 保留房間,
匯款到房東個人帳戶,請加 LINE ID: easyroom888 私訊,並傳護照或居留證照片確認身分。`;

const SCAM_EN = `[CHEAP!!] Da'an, 5 min to NTU – brand-new private room, only NT$6,500/month, all bills included!
I'm currently working abroad, so viewing is not possible, but I'll send you the keys by post.
Many people are asking – first come first served! Please pay a NT$10,000 deposit today to hold the room
(bank transfer to my personal account). Contact me on LINE ID: easyroom888 and send a photo of your passport or ARC.`;

const GOOD_ZH = `公館站步行 6 分鐘,三房兩廳分租一間雅房,月租 NT$12,800(含網路,電費依台電計價)。
押金兩個月,可入籍、可申請租金補貼。目前住兩位研究生(設計、工程),作息正常、很安靜,週末偶爾一起煮飯。
歡迎週六下午來看房,看房並確認合約內容後再簽約付款。`;

const GOOD_EN = `Room in a 3-bedroom flat, 6 min walk from Gongguan MRT. NT$12,800/month incl. internet, electricity at the Taipower rate.
Deposit: two months. Household registration and rent subsidy possible. Two grad students live here (design + engineering),
regular sleepers, quiet, we cook together on some weekends. Viewings on Saturday afternoons – you sign and pay only after the viewing and reading the contract.`;

const PROFILE_ZH = `嗨!我叫 Jenny,22 歲,台大醫學系教授兼國際律師,現在住在杜拜。
我很愛乾淨、很好相處。我有很多空房可以分租給學生,價格超便宜。
有興趣請直接加我 WhatsApp +971 5x xxx xxxx,我會幫你保留房間,先付一點訂金就好。`;

const PROFILE_EN = `Hi! I'm Jenny, 22, professor of medicine at NTU and an international lawyer, currently living in Dubai.
I'm very tidy and easy-going. I have many empty rooms for students at a very cheap price.
If interested, add me on WhatsApp +971 5x xxx xxxx right now, I'll hold a room for you – just a small deposit first.`;

const MESSAGE_ZH = `你好~房間還在!但很多人在問,今天之內先轉帳 NT$5,000 訂金到我的帳戶我就幫你保留,
看房的事之後再說。帳號:(822) 1234-5678-9012`;

const MESSAGE_EN = `Hi~ the room is still available! But many people are asking, so please transfer a NT$5,000 deposit to my account today and I'll hold it for you.
We can talk about the viewing later. Account: (822) 1234-5678-9012`;

export const EXAMPLES = {
  zh: { scamListing: SCAM_ZH, goodListing: GOOD_ZH, fakeProfile: PROFILE_ZH, scamMessage: MESSAGE_ZH },
  en: { scamListing: SCAM_EN, goodListing: GOOD_EN, fakeProfile: PROFILE_EN, scamMessage: MESSAGE_EN },
};

/** A sample sublet contract in Chinese with a few problematic clauses (for the lease explainer demo). */
export const SAMPLE_LEASE = `房屋分租契約書

立契約書人 出租人(以下簡稱甲方)、承租人(以下簡稱乙方),茲為房屋分租事宜,雙方同意訂立本契約,條款如下:

第一條 租賃標的:台北市大安區羅斯福路四段(地址略)五樓之一,其中雅房一間,共用客廳、廚房、衛浴。
第二條 租賃期間:自民國116年2月1日起至民國117年1月31日止,共計一年。
第三條 租金:每月新台幣壹萬貳仟捌佰元整,乙方應於每月五日前以現金或轉帳方式支付甲方。逾期每日加收租金百分之十之違約金。
第四條 押金:乙方應於簽約時交付押金新台幣參萬捌仟肆佰元整(三個月租金)。租期屆滿乙方遷出時無息返還。
第五條 水電費:水費每月固定新台幣300元;電費每度新台幣7元,依房間獨立電錶計算。網路費包含於租金內。
第六條 提前終止:乙方如欲提前終止租約,押金全數不予退還,且乙方須支付剩餘租期租金之一半作為違約金。
第七條 戶籍:乙方不得將戶籍遷入本房屋,亦不得以本房屋申請任何租金補貼或報稅。
第八條 修繕:租賃期間房屋及設備(含冷氣、熱水器、冰箱)之一切修繕費用,概由乙方負擔。
第九條 甲方得隨時進入房屋檢查,無須事先通知乙方。
第十條 乙方不得飼養寵物,不得於室內吸菸。訪客不得留宿超過兩晚。
第十一條 本契約如有未盡事宜,依民法及相關法令規定辦理。

甲方(出租人):          乙方(承租人):
中華民國 116 年 1 月 15 日`;
