/**
 * 织谱: the weaver's draft for the cloth, written as she would say it over the loom. Mostly short
 * orders (which shafts, which thread, how hard to beat), and now and then what she notices while
 * her hands are busy. Orders are short and their words are numbers, colours and fibres, so a line
 * says a great deal in few characters: the first half of the patterns are little but their words.
 */

import type { Grammar } from '../fileart/text/codec.ts';
import { zhWords } from '../fileart/text/words.ts';

export const draftZh: Grammar = {
  lang: 'zh',
  block: 32,
  // Leaner than this and the shorthand takes over: she would stop looking up from the loom.
  lean: 0.2,
  titles: ['{color}地{weave}织谱', '{weave}织谱', '织{color}{weave}记', '{time}织谱', '一匹{color}{weave}'],
  intro: '上机。经已穿好，照谱而织。',
  outros: ['落机。剪线，留穗三寸。', '织毕。把布从机上取下，对着光看一看。', '到这里为止。余下的经线，留给下一匹。'],
  sentences: [
    // Orders in the draft's own shorthand.
    '综{n}{n}{n}，{color}{yarn}{c}梭。',
    '地{color}，花{color}。',
    '添{color}{c}梭。',
    '用{color}{yarn}。',
    '改{color}。',
    '配{color}{color}。',
    '夹{color}{yarn}{c}梭。',
    '加{color}{yarn}{c}根。',
    '减{color}{c}根。',
    '转{weave}，踏{n}{n}{n}{n}。',
    '顺踏{n}{n}{n}{n}。',
    '逆踏{n}{n}{n}{n}。',
    '上{n}下{n}，{color}{c}梭。',
    '间{color}{c}梭、{color}{c}梭。',
    '镶{color}边{c}分。',
    '仍{color}{yarn}，{c}梭。',
    '左{color}，右{color}。',
    '跳{n}{n}，浮{c}梭。',
    '去{color}，留{color}。',
    '色{color}，纹{weave}。',
    '花{weave}，{c}寸。',
    '边{color}{yarn}，{c}根。',
    '纬{color}，经{color}。',
    '合{color}{color}{color}三色。',
    '密{c}梭，疏{c}梭。',
    '正{n}反{n}，{force}。',
    '补{color}{c}梭。',
    '下接{weave}，用{color}{yarn}。',
    '照旧，{color}{c}梭。',
    '断{color}，续{color}。',
    '只{color}一色，{c}寸。',
    '第{n}综{color}，第{n}综{color}。',
    // Orders said in full.
    '提{n}{n}综，投{color}{yarn}，{force}{c}下。',
    '踏{n}，引{color}{yarn}{c}梭。',
    '换{color}纬，织{weave}{c}寸。',
    '起{weave}，{color}作地，{color}作花。',
    '投{color}{yarn}{c}梭，{force}。',
    '引{color}，过{n}综，回{n}综。',
    '打{c}下，再{force}{c}下。',
    '织{weave}，用{color}{yarn}。',
    '接{color}{yarn}，线头藏进第{n}综。',
    '续{color}，织到{c}寸处停。',
    '收{color}，换{color}{yarn}。',
    '放{c}寸经，卷布{c}转。',
    '松{n}综，紧{n}综，{force}。',
    '理经，第{n}综有{c}根并线，拨开。',
    '数{c}梭{color}，{c}梭{color}。',
    '留{c}梭不打，下一梭{force}。',
    '压{n}综，挑{n}综，穿{color}{yarn}。',
    '挑{color}花{c}朵，间以{color}。',
    '绕{color}{yarn}{c}管，备用。',
    '卷{c}转，露出{weave}。',
    '捻{color}与{color}成一股。',
    '浸{color}{yarn}，晾到{time}。',
    '染{color}{yarn}{c}两。',
    '晾{color}{yarn}，待{time}再织。',
    '量布，已得{c}尺{c}寸。',
    '剪{color}线，留头{c}分。',
    '结{c}个扣，藏在{weave}里。',
    '回梭，补{color}{c}梭。',
    '落{n}综，{color}压{color}。',
    '停梭，看{weave}对不对。',
    '拆{c}梭，重投{color}。',
    '对花，{weave}的尖落在第{n}综。',
    '穿{n}入{n}出，起{weave}。',
    '过筘，每齿{c}根{color}。',
    '分{color}{c}股，合{color}{c}股。',
    '抬{n}综，梭走{color}{yarn}。',
    '并{color}{color}两色，投{c}梭。',
    '空{c}梭，露经{c}分。',
    '锁边，用{color}{yarn}{c}针。',
    '慢些，{weave}处{force}。',
    // What she notices meanwhile.
    '窗外{thing}{calm}，正是{time}。',
    '这一段像{scene}。',
    '布面上，{color}挨着{color}。',
    '经线{ts}，纬线{ts}。',
    '梭子{ts}，手{calm}。',
    '机声里有{thing}。',
    '手边一杯茶，{calm}。',
    '天色{sky}，改用{color}。',
    '雨来了，线{ts}。',
    '远处{thing}，不必理会。',
    '猫睡在{yarn}堆上，{calm}。',
    '今日织得{c}寸，够了。',
    '昨夜梦见{scene}，就织{color}。',
    '母亲说，{weave}要配{color}。',
    '灯下看，{color}近于{color}。',
    '远看是{scene}，近看是{weave}。',
    '错了一梭，{color}当作{color}，留着。',
    '此处不改，{scene}本来如此。',
    '有人问价，答以{c}日工。',
    '线是{time}纺的，{ts}。',
    '布要{c}尺，心要{calm}。',
    '歇{c}刻，听{thing}。',
    '若{thing}起，便{force}。',
    '再{c}梭，{weave}就合上了。',
  ],
  words: {
    n: zhWords('一 二 三 四 五 六 七 八'),
    c: zhWords('两 三 四 五 六 七 八 九 十 廿 数 几'),
    yarn: zhWords('丝 麻 棉 毛 葛 绒 绢 纱 线 苎 绵 缕 絮 纶 绦 绳'),
    force: zhWords('轻打 重打 缓打 急打 连打 虚打 实打 匀打 紧打 松打 快打 慢打 细打 稳打 斜打 平打'),
    color: zhWords(`
      靛青 茜红 栀黄 槐黄 苏木 皂黑 月白 藕荷 秋香 松绿 柳绿 石青 藏蓝 胭脂 绛紫 赭石
      驼色 米白 本白 牙白 鸦青 黛蓝 竹青 艾绿 豆绿 杏黄 橘红 朱砂 檀色 栗色 茶褐 烟灰
      银灰 雪青 丁香 妃色 桃红 海棠 石榴 绯红 姜黄 鹅黄 缃色 葱绿 翠蓝 宝蓝 天青 霁蓝
      群青 湖蓝 水绿 墨绿 苍绿 秋葵 琥珀 蜜色 沙色 褐色 玄色 素白 缥色 黎色 蟹青 荼白
      黛绿 青碧 松花 柏绿 草绿 油绿 葱青 豆青 梅子 玉色 蛋青 月蓝 品蓝 毛蓝 绀青 靛蓝
      蔚蓝 黛紫 青莲 茄紫 酱紫 紫檀 玫红 枣红 银红 殷红 酡红 嫣红 品红 粉红 洋红 朱红
      丹色 彤色 茜色 橙红 橘黄 柿红 藤黄 雌黄 雄黄 土黄 金黄 麦黄 柳黄 牙黄 乳白 霜色
      象牙 铅白 鱼肚 苍白 银白 灰白 鼠灰 苍灰 青灰 蓝灰 墨灰 黛黑 漆黑 乌黑 墨色 棕色`),
    weave: zhWords(`
      平纹 斜纹 缎纹 回纹 菱纹 雷纹 云纹 水纹 龟背 方胜 万字 柿蒂 卷草 缠枝 冰裂 鱼子
      人字 山形 席纹 罗纹 绞纹 蜂巢 鸟眼 联珠 八达 如意 海波 连钱 锁子 球路 盘绦 瑞花`),
    time: zhWords(`
      清晨 午后 黄昏 入夜 雨天 晴日 雪后 月下 日斜 霜晨 梅雨 立秋 冬至 春分 谷雨 小满
      立春 惊蛰 清明 芒种 夏至 小暑 大暑 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 小寒`),
    thing: zhWords(`
      雨声 风声 蝉声 鸟声 钟声 水声 人声 犬吠 鸡鸣 雷声 笛声 车声 捣衣声 叫卖声 读书声 更鼓
      蛙声 虫声 橹声 桨声 箫声 琴声 鼓声 磬声 马蹄 松涛 潮声 雁声 鸦声 蛩声 砧声 铃声`),
    scene: zhWords(`
      春水 远山 屋瓦 麦田 鱼鳞 雁阵 石阶 竹影 霜叶 晚霞 河灯 雪径 苔痕 星斗 潮痕 炊烟
      稻浪 柳岸 梯田 荷塘 松针 芦花 渔网 窗棂 篱笆 残雪 朝雾 沙洲 波光 蛛网 树皮 落花`),
    sky: zhWords('暗了 亮了 阴了 晴了 黄了 青了 白了 沉了 红了 灰了 高了 低了 淡了 浓了 开了 变了'),
    ts: zhWords('匀 紧 松 软 韧 滑 涩 细 粗 密 疏 直 平 亮 润 干'),
    calm: zhWords('静 慢 轻 稳 暖 凉 空 满 闲 定 安 缓 淡 清 远 松'),
  },
};
