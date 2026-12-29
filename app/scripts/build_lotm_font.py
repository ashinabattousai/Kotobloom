"""Build the optional LOTM display face from the same OFL family as the study fonts.

Python 3.12, fonttools 4.68, brotli 1.2. Re-run when changing fixed labels.
Never collect readings, user content or a whole dictionary for this subset.
"""
from argparse import ArgumentParser
from pathlib import Path
from build_study_fonts import OUTPUT, convert


LABELS = """
放課後テープきょう学习阅读饮食影音游戏资料库练习对话今天查词设置全部
日英中文语法词汇听力与跟读日常会话小说书架书源记录工作日语
首页发现成就同步账号总览语言资料复习到期内容个词拆解一组长句听读说
学习记录今日学习时长估算打卡今日已打卡今日委托句子翻译整句输入
继续上组练习继续上次阅读继续跟读继续听力开始练习继续练习继续播放继续阅读
长句精读随机选书开始阅读私人藏书室个人查词饮食记录皇家歌剧院
最近阅读更多学习入口听力库练句子翻译个人设置更改练习设置拼写与翻译
词典本地小说书库轻小说网文书籍发现记录身体档案添加营养目标能量与训练
游戏库成就账号与同步设置查词记录我的收藏保存退出返回关闭学习概览打字
"""
if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--font-dir", type=Path, default=Path("C:/Windows/Fonts"))
    args = parser.parse_args()
    labels = LABELS + "".join(
        (OUTPUT.parent / filename).read_text(encoding="utf-8")
        for filename in ("mysteries.js", "mysteries-ui.js")
    )
    chars = {ord(c) for c in labels if 0x3000 <= ord(c) <= 0x9FFF or 0xFF01 <= ord(c) <= 0xFF60}
    convert(args.font_dir / "NotoSerifSC-VF.ttf", OUTPUT / "lotm-title.woff2", chars)
