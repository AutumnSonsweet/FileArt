/**
 * 文言: a solemn essay on some humble thing, in the manner of the old masters.
 * Most slots are single characters set in four-character pairs (山高水长, 国昌民安), which is
 * how the old prose packs so much into so little.
 */

import type { Grammar } from '../codec.ts';
import { zhWords } from '../words.ts';

/** A noun and how it is: 山 + 高. */
const NA = '{n}{adj}';
/** A noun and how it fares: 国 + 昌. */
const NF = '{n}{fate}';
/** A verb and its object: 观 + 月. */
const VN = '{v}{n}';

export const wenyan: Grammar = {
  lang: 'zh',
  block: 31,
  titles: [
    '{thing}赋',
    '{thing}论',
    '{thing}记',
    '说{thing}',
    '{thing}铭',
    '{season}观{thing}记',
    '与友人论{thing}书',
    '{thing}序',
  ],
  outros: ['是为记。', '后之览者，亦将有感于斯文。', '噫！微斯文，吾谁与归？'],
  sentences: [
    '夫{thing}者，{n}之{n}，{n}之{n}也。',
    `昔者{sage}${VN}于{place}，${NA}而${NF}。`,
    `是故${NA}则${NF}，${NA}则${NF}。`,
    '或曰：{thing}{adj}则{n}{fate}，{thing}{adj}则{n}{fate}。',
    `吾尝${VN}于{place}，{mood}而{sv}。`,
    `嗟乎！${NA}${NA}，${NF}${NF}。`,
    '盖{n}之{n}，{n}之{n}也。',
    `时值{season}，${NA}${NA}。`,
    '故曰：{n}不{v}则{n}不{fate}。',
    '然则{thing}其{adj}乎？其{fate}乎？',
    `吾闻之：${NA}者${NF}，${NA}者${NF}。`,
    `于是${VN}${VN}，{mood}而{sv}。`,
    `若夫${NA}${NA}，则{mood}而{sv}矣。`,
    `尝闻{sage}有言：「${VN}者{fate}，${VN}者{fate}。」`,
    '其为{thing}也，{adj}而不{adj}，{adj}而不{adj}。',
    `至若{season}之{place}，${NA}${NA}。`,
    '噫！{thing}之{n}，{adj}矣；{thing}之{n}，{fate}矣。',
    `今夫{thing}，${VN}以${VN}，${VN}以${VN}。`,
    `是以{sage}${VN}，而${NF}。`,
    `呜呼！${NF}${NF}，${NA}${NA}，悲夫！`,
    `吾观{thing}，${VN}以${VN}。`,
    `非{n}无以${VN}，非{n}无以${VN}。`,
    `且夫${NA}则${NA}，${NA}则${NA}。`,
    `虽${NF}，而${NF}。`,
    `客有${VN}于{place}者，{mood}而{sv}。`,
    `每${VN}，未尝不{mood}而{sv}。`,
    `乃知${NA}者{n}必{fate}。`,
    `向之所{v}，今之所{v}，${NF}${NF}。`,
    `譬如${NA}，则${NF}。`,
    `仆闻${NA}则${NF}，诚哉斯言。`,
    `既而${VN}于{place}，${VN}于{place}。`,
    '由是观之，{thing}之{n}，{n}之{n}也。',
    `古之${VN}者，必先${VN}。`,
    `今之${VN}者，不${VN}而${VN}。`,
    '是知{thing}{adj}则{n}{adj}，{thing}{fate}则{n}{fate}。',
    '所谓{thing}者，非{n}之{n}，乃{n}之{n}也。',
    `何则？${NA}而${NA}也。`,
    `何哉？${NF}则${NF}也。`,
    `然而${NA}${NA}，{thing}{fate}矣。`,
    `及至{season}，${NA}${NA}，${NF}${NF}。`,
    `方其${VN}于{place}也，${NA}${NA}。`,
    `嗟夫！${NA}${NA}，${VN}${VN}，何其{adj}也！`,
    '悲夫！{thing}{fate}而{n}{fate}，{thing}{adj}而{n}{adj}。',
    `善哉！${VN}以${VN}，${VN}以${VN}。`,
    `信乎，${NA}者{fate}，${NA}者{fate}。`,
    '诚哉，{thing}之{adj}，{n}之{adj}也。',
    '窃以为{thing}{adj}于{n}，{thing}{adj}于{n}。',
    `子曰：「${VN}而${VN}，不亦{adj}乎？」`,
    `传曰：「${NA}${NA}，${NF}${NF}。」`,
    `诗云：「${NA}${NA}，在{n}之{place}。」`,
    `语云：${NA}则${NF}。`,
    '谚曰：{n}不{adj}，{n}不{fate}。',
    `苟${VN}${VN}，则${NF}${NF}矣。`,
    `以{thing}${VN}，则${NF}；以{thing}${VN}，则${NF}。`,
    `余{mood}而{sv}曰：${NA}矣，${NF}矣！`,
    `大哉{thing}乎！${VN}${VN}，${NA}${NA}。`,
    `惟{thing}{adj}而{n}{adj}，故${NF}${NF}。`,
    `今吾${VN}于{place}，${NA}${NA}，{mood}而{sv}。`,
    `昔吾${VN}于{season}，今吾${VN}于{season}。`,
    `人皆知${VN}之{n}，而莫知${VN}之{n}也。`,
    `天下${NF}，${NF}，${NF}，而{thing}独{adj}。`,
    `后之${VN}者，亦将有感于{thing}。`,
    `岂${NA}而${NF}哉？`,
    `向使{n}不{fate}，则{thing}不{adj}矣。`,
  ],
  words: {
    thing: zhWords(`
      茶 酒 琴 棋 书 画 竹 梅 兰 菊 舟 灯 砚 墨 剑 镜
      扇 伞 杯 壶 碗 箸 笔 纸 印 履 帽 裘 被 枕 席 几
      窗 帘 烛 炉 鼎 钟 鼓 箫 笛 瑟 弓 车 马 牛 犬 猫
      鸡 鹤 雁 鱼 蝉 蝶 萤 蛙 松 柳 桥 井 瓮 筐 锄 帚
    `),
    // Each reads as a subject (山高), an object (观山) and in 山之道.
    n: zhWords(`
      天 地 人 道 德 心 物 文 名 实 器 数 象 理 气 神
      山 水 风 月 云 雨 花 木 石 金 玉 火 土 日 星 霜
      雪 露 泉 江 河 海 林 草 叶 根 枝 果 谷 田 野 原
      古 今 身 家 国 民 君 臣 师 友 礼 乐 诗 言 行 志
      情 性 命 时 势 利 义 学 智 勇 仁 信 法 术 才 功
      声 色 味 光 影 形 境 意 思 梦 魂 骨 血 力 威 权
      春 秋 夏 冬 朝 夕 昼 夜 岁 年 世 代 事 业 路 门
      城 乡 宫 庙 市 楼 尘 烟 波 浪 帆 弦 歌 舞 舌 眉
    `),
    // Each reads after a noun (山高), in 清而不浊 and in 何其清也.
    adj: zhWords(`
      高 远 清 浊 深 浅 长 短 静 寒 暖 白 青 苍 幽 疏
      密 淡 浓 轻 重 厚 薄 大 小 新 旧 老 空 虚 实 刚
      柔 直 曲 圆 方 正 坚 和 平 险 秀 奇 古 朴 拙 巧
      美 善 真 素 洁 寂 明 暗 迟 疾 广 狭 危 微 雅 贞
    `),
    // How a noun fares: 国昌, 道废.
    fate: zhWords(`
      昌 亡 存 废 安 危 寿 夭 兴 衰 荣 辱 久 速 全 缺
      盛 生 死 成 败 得 失 进 退 起 伏 治 乱 通 塞 显
      隐 聚 散 合 离 升 沉 盈 亏 贵 贱 尊 卑 强 弱 富
      贫 吉 凶 宁 劳 达 穷 胜 负 长 消 动 止 变 归 定
    `),
    // Each takes a noun as its object: 观月, 修身.
    v: zhWords(`
      存 藏 守 舍 开 合 读 写 聚 散 增 损 知 养 修 观
      听 思 学 治 用 取 予 得 失 求 弃 积 化 争 让 载
      覆 成 立 废 爱 惜 忘 记 问 量 察 辨 明 穷 尽 持
      执 抱 携 送 迎 留 举 任 教 劝 敬 畏 慕 怀 忧 乐
    `),
    sage: zhWords(`
      庄子 孔子 墨子 老子 孟子 荀子 韩非 列子 惠施 鲁班 伯牙 庖丁 愚公 夸父 精卫 子期
      颜回 子路 曾子 子贡 子夏 屈原 宋玉 贾谊 班固 扬雄 陶潜 谢安 李白 杜甫 韩愈 苏轼
      苏辙 陆游 朱熹 管仲 晏婴 孙武 吴起 商鞅 张良 萧何 韩信 孔明 周瑜 嵇康 阮籍 王维
      杜牧 李贺 范蠡 伯夷 叔齐 许由 刘伶 向秀 山涛 李斯 苏秦 张仪 柳永 秦观 墨翟 王戎
    `),
    place: zhWords(`
      庭 野 林 泉 溪 楼 台 亭 阁 江 湖 市 朝 堂 室 窗
      园 圃 池 渊 岩 峰 涧 洲 渚 津 渡 桥 寺 院 斋 轩
      榭 廊 阶 檐 篱 径 陌 郊 坡 岭 关 塞 郭 巷 驿 馆
      庐 舍 宅 邑 坊 滨 隅 侧 畔 岸 浦 汀 皋 丘 陵 麓
    `),
    season: zhWords(`
      立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分
      寒露 霜降 立冬 小雪 大雪 冬至 小寒 大寒 暮春 孟夏 仲秋 隆冬 初春 季夏 深秋 岁暮
      端午 重阳 上元 寒食 中秋 除夕 元日 七夕 孟春 仲春 仲夏 孟秋 季秋 孟冬 仲冬 季冬
      初夏 初秋 初冬 残冬 晚春 晚秋 早春 新秋 春暮 秋暮 春深 秋深 夏末 秋末 冬末 春末
    `),
    mood: zhWords(`
      怅然 欣然 喟然 默然 慨然 怆然 悠然 恍然 惘然 茫然 戚然 怡然 泰然 安然 坦然 寂然
      肃然 凛然 愀然 黯然 嗒然 爽然 粲然 莞尔 哑然 漠然 颓然 霍然 翻然 飘然 陶然 蘧然
    `),
    sv: zhWords(`
      叹 笑 泣 歌 吟 起 坐 卧 去 止 醉 醒 悟 返 归 拜
      舞 啸 哭 眠 饮 思 默 揖 退 立 行 游 忘 喜 悲 惊
    `),
  },
};
