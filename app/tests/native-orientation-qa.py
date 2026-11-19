"""Portrait library/reader smoke check; restores original system rotation settings."""
import importlib.util,struct,time
from pathlib import Path
spec=importlib.util.spec_from_file_location('qa',Path(__file__).with_name('native-library-qa.py'))
qa=importlib.util.module_from_spec(spec);spec.loader.exec_module(qa)
old={key:qa.run('shell','settings','get','system',key).decode().strip() for key in ['accelerometer_rotation','user_rotation']}
try:
 qa.run('shell','settings','put','system','accelerometer_rotation','0');qa.run('shell','settings','put','system','user_rotation','0');time.sleep(2)
 width,height=struct.unpack('>II',qa.run('exec-out','screencap','-p')[16:24]);assert height>width,'Device must rotate to portrait'
 qa.tap('资料库');qa.tap('词库');qa.capture('竖屏资料库')
 qa.tap('长句 / 例句');qa.tap('让步与真正的主句',True);qa.tap('结构讲解',True);qa.capture('竖屏精读');assert qa.find('返回列表',True)
 qa.back();qa.tap('词库')
finally:
 for key,value in old.items():
  if value=='null':qa.run('shell','settings','delete','system',key)
  else:qa.run('shell','settings','put','system',key,value)
 qa.run('shell','rm','/sdcard/kotobloom-current.xml')
print('PASS native portrait library and reader; original system rotation settings restored.')
