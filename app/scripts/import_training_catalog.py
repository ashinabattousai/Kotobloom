"""Prepare course metadata from the user's read-only workbook extraction.

Run from the project root. Originals stay under inputs/, outside APK and source ZIP.
Course contents are not inferred from titles. Links requiring access remain pending.
"""
from pathlib import Path
import json, re, hashlib

ROOT=Path(__file__).resolve().parents[1]
INPUT=ROOT.parent/'inputs/training'
titles=[
 '手续（原表待定）','商务礼仪基础','问候与敬语','整理敬语表达报告','名片交换','电话与客户接待','邮件与商务文书','文字沟通','提问与观察','演示与汇报','问候、名片与电话角色扮演','商务邮件写作',
 '报联商基础','报联商案例分析','报联商小组讨论','学生与职场：时间与用语','责任、人际关系与评价','新员工行动与 5W2H','职场行为判断','职场心态','组织责任','职场心态测试','团队沟通','理想团队讨论','团队开发问题解决',
 'PDCA 循环','PDCA 日报与周报','优先级、效率与防错','项目管理方法','按技术培训任务编写 WBS','内部资料与信息泄露','SNS 使用注意事项','信息安全十大威胁（2025 资料）','IPA 补充资料','信息安全与合规测试',
 'Java 入门','Java 应用','Java 基础测试','JavaWeb 基础','旅行网站项目','MyBatis','Spring','Spring MVC','Oracle','Maven 项目管理','企业权限管理项目','电商商城项目（IDEA）','Lucene','Elasticsearch','Spring Data JPA','Spring Boot','Git','Java 实务能力测试',
 '测试用例编写','详细设计书编写','基本设计书编写','Vue.js','网络爬虫','Docker 容器','持续集成与容器管理','微服务教育网站','ServiceComb 微服务框架','Kubernetes 应用','云 PaaS 服务治理','框架架构进阶','传统行业 SaaS','租房系统项目','Java 进阶能力测试']
def module_for(row):
 if row<=7:return 'manners'
 if row<=14:return 'mail' if row in [9,10,14] else 'manners'
 if row<=17:return 'report'
 if row<=27:return 'pdca'
 if row<=32:return 'pdca'
 if row<=37:return 'security'
 if row<=40:return 'java'
 if row in [43,46,50,51,52]:return 'data'
 if row in [56,57,58]:return 'design'
 if row==54:return 'team'
 return 'web'

def build():
 sheets=json.loads((INPUT/'workbook-extracted.json').read_text(encoding='utf-8'))
 sheet=sheets[0];cells={c['cell']:c['text'] for c in sheet['cells']};links={h['cell']:h['url'] for h in sheet['links']}
 courses=[]
 for row in range(3,71):
  get=lambda col:cells.get(f'{col}{row}','')
  raw=get('J');url=links.get(f'J{row}','');code=re.search(r'抽出コード:\s*(\w+)',raw)
  if not url:
   match=re.search(r'https://[^\s]+',raw);url=match.group(0) if match else ''
  internal=url and not url.startswith('http')
  if internal: status='workbook';status_text='表内练习已读取'
  elif '/docx/' in url or 'fw-robot.feishu.cn/file/' in url:status='api-unavailable';status_text='接口返回已删除，正文未读取'
  elif '/wiki/' in url:status='read';status_text='详细设计书正文已读取'
  elif '/sheets/' in url or '/folder/' in url:status='permission';status_text='需要补充只读权限'
  elif 'pan.baidu.com' in url:status='external';status_text='网盘原课；视频正文未读取'
  elif '/share/base/form/' in url:status='form';status_text='原测试表单；未提交'
  elif 'mastergo.com' in url:status='external';status_text='在线设计原件；正文未读取'
  else:status='none';status_text='原表未提供外部链接'
  kind='exercise' if get('H') in ['レポート作成','ロールプレイ','文章作成','ケーススタディ','グループディスカッション','テスト','ドキュメント作成'] else 'course'
  courses.append(dict(id=f'training-r{row}',sourceRow=row,sourceCell=f'総覧!A{row}:J{row}',originalNumber=get('A'),title=titles[row-3],jaTitle=get('D'),category='business' if row<38 else 'technical',group=get('C'),kind=kind,format=get('H'),requirement=get('I'),levels=[level for level,col in [('beginner','E'),('intermediate','F'),('advanced','G')] if '⭕' in get(col)],url=url if url.startswith('https://') else '',internalSheet=url if internal else '',code=code.group(1) if code else '',status=status,statusText=status_text,module=module_for(row)))
 assert len(titles)==len(courses)==68
 guides=json.loads((ROOT/'resources/training-guides.json').read_text(encoding='utf-8'))
 assert all(any(c['id']==key for c in courses) for key in guides)
 for c in courses:
  if c['id'] in guides:c['guide']=guides[c['id']]
  if c['sourceRow']==36:c['statusText']='文件夹读取权限待管理员审核'
 coverage_path=INPUT/'test-read-coverage.json'
 test_coverage=json.loads(coverage_path.read_text(encoding='utf-8')) if coverage_path.exists() else None
 if test_coverage:
  course=next(c for c in courses if c['sourceRow']==56)
  course['status']='read';course['statusText']='测试参考表已读取（11 个工作表）'
 audit_path=INPUT/'baidu-course-audit.json'
 if audit_path.exists():
  audit={a['id']:a for a in json.loads(audit_path.read_text(encoding='utf-8'))}
  for c in courses:
   a=audit.get(c['id'])
   if not a:continue
   c['linkCheck']=a['status']
   c['statusText']='网盘目录可见；视频正文未读取' if a['status']=='file-list-visible' else '网盘访问待核实；视频正文未读取'
   c['directoryEntries']=[e['name'] for e in a.get('entries',[]) if re.match(r'^\d{2}[-A-Za-z\u4e00-\u9fff]',e['name'])][:30]
 source=dict(title='内定タスク総覧',url='https://fw-robot.feishu.cn/file/YvCLbQIbBopD3hxAh9Gc5RYBnUd',sha256=hashlib.sha256((INPUT/'offer-training-tasks.xlsx').read_bytes()).hexdigest(),sheetCount=len(sheets),readScope='10 workbook sheets; detailed design XLS text in 6 sheets. Embedded design drawings not visually reviewed.',notRead='14 linked file previews and 8 cloud documents returned deletion errors; Baidu video bodies, MasterGo design, forms not read; linked sheet and IPA folder need additional scopes.',designSha256=hashlib.sha256((INPUT/'detail-design.xls').read_bytes()).hexdigest())
 source['courseLinkAudit']={'date':'2026-11-06','checked':sum('linkCheck' in c for c in courses),'directoriesVisible':sum(c.get('linkCheck')=='file-list-visible' for c in courses),'videoBodiesRead':0}
 if test_coverage:
  source['testReference']={'title':test_coverage['title'],'revision':test_coverage['revision'],'sheetCount':len(test_coverage['sheets']),'caseRows':test_coverage['caseRows'],'sheets':test_coverage['sheets']}
  source['readScope']+=' Test reference workbook: 11 sheets fully read as text, 125 numbered case rows; source inconsistencies retained in private evidence, not treated as specifications.'
  source['notRead']=source['notRead'].replace('linked sheet and IPA folder need additional scopes.','IPA folder scope space:document:retrieve awaits administrator approval; no further user action currently required.')
 (ROOT/'resources/training-catalog.json').write_text(json.dumps(dict(source=source,courses=courses),ensure_ascii=False,indent=2),encoding='utf-8')
 (ROOT/'assets/training-data.js').write_text('"use strict";\nconst TRAINING='+json.dumps(dict(source=source,courses=courses),ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8')
 print(json.dumps(dict(tasks=len(courses),baiduCourses=sum('pan.baidu.com' in c['url'] for c in courses),workbookExercises=sum(c['status']=='workbook' for c in courses),source=source),ensure_ascii=False,indent=2))

if __name__=='__main__':build()
