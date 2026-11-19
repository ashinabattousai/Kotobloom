"""Connected-device UI smoke checks for the 0.8.5 library, without scoring answers.
Uses ADB and Python stdlib; ADB and ANDROID_SERIAL may be supplied in the environment.
Run after installing the release APK, with the tablet unlocked in landscape.
"""
import os,re,struct,subprocess,time,xml.etree.ElementTree as ET
from pathlib import Path
adb=[os.environ.get('ADB','E:/android-sdk-ascii/platform-tools/adb.exe'),'-s',os.environ.get('ANDROID_SERIAL','SW9TZTJR8TGQCIEM')]
out=Path(__file__).resolve().parents[2]/'outputs'
def run(*args):return subprocess.check_output(adb+list(args))
def tree():
 run('shell','uiautomator','dump','/sdcard/kotobloom-current.xml')
 return ET.fromstring(run('shell','cat','/sdcard/kotobloom-current.xml').decode())
def find(text,part=False):
 for n in tree().iter('node'):
  if n.get('package')!='com.kotobloom.app':continue
  value=n.get('text','') or n.get('content-desc','')
  if (text in value if part else text==value):
   x,y,x2,y2=map(int,re.findall(r'\d+',n.get('bounds')))
   if x2>x and y2>y:return n,(x,y,x2,y2)
def tap(text,part=False):
 for _ in range(3):
  result=find(text,part)
  if result:
   _,(x,y,x2,y2)=result;run('shell','input','tap',str((x+x2)//2),str((y+y2)//2));time.sleep(.5);return
  time.sleep(.5)
 visible=[n.get('text') or n.get('content-desc') for n in tree().iter('node') if n.get('text') or n.get('content-desc')]
 raise RuntimeError(f'Control not found: {text}; visible={visible[:35]}')
def capture(name):
 time.sleep(.6);(out/f'言芽-0.8.5-原生{name}.png').write_bytes(run('exec-out','screencap','-p'))
def back():run('shell','input','keyevent','4');time.sleep(.5)
def swipe(up=True):
 run('shell','input','swipe',str(int(width*.85)),str(int(height*(.8 if up else .25))),str(int(width*.85)),str(int(height*(.25 if up else .8))),'450');time.sleep(.4)
def main():
 global width,height
 run('shell','am','force-stop','com.kotobloom.app');run('shell','am','start','-n','com.kotobloom.app/.MainActivity');time.sleep(5)
 width,height=struct.unpack('>II',run('exec-out','screencap','-p')[16:24])
 for _ in range(12):
  if find('设置'):break
  time.sleep(1)
 assert find('设置'),'Wait for the app navigation before issuing any taps'
 tap('设置');tap('显示主题：',True);tap('深色');tap('资料库');tap('词库');capture('深色资料库')
 tap('选择词库：',True);assert find('英语');capture('分组词库菜单');back()
 tap('abandon',True);assert find('听表达',True);capture('词条详情');back()
 tap('语法');tap('marks the topic',True);capture('语法详情');back()
 tap('长句 / 例句');tap('让步与真正的主句',True);assert find('结构讲解',True);tap('结构讲解',True);tap('跟读',True);capture('深色精读')
 # Reach the editable panel and use the real Android IME.
 for _ in range(5):
  edits=[n for n in tree().iter('node') if n.get('class')=='android.widget.EditText' and n.get('bounds')!='[0,0][0,0]']
  if edits:break
  swipe()
 assert edits,'Shadowing input must be reachable'
 x,y,x2,y2=map(int,re.findall(r'\d+',edits[0].get('bounds')))
 run('shell','input','tap',str((x+x2)//2),str((y+y2)//2));run('shell','input','text','Reading');time.sleep(.6);capture('跟读键盘')
 edits=[n for n in tree().iter('node') if n.get('class')=='android.widget.EditText']
 assert any(n.get('text')=='Reading' for n in edits),'Typed shadow draft must remain visible'
 assert not find('英 → 日连听',True),'Player must collapse while the real keyboard is open'
 back();back();assert find('长句 / 例句')
 tap('设置');tap('显示主题：',True);tap('浅色');tap('资料库');tap('词库');capture('浅色资料库')
 tap('设置');tap('显示主题：',True);tap('深色');tap('资料库')
 run('shell','rm','/sdcard/kotobloom-current.xml')
 print('PASS native: library dark/light, grouped book menu/back, word and grammar detail/back, reader expanded, real keyboard/draft and back to library. No answer rated or completion toggled.')

if __name__=='__main__':main()
